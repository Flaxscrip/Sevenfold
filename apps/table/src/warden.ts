/**
 * The Warden control-plane client — the Table's only I/O seam (Cardstock stays pure; all I/O lives
 * here). Frame metadata: `GET /api/snapshot` (`WardenSnapshot.vault`). Faces: `POST /api/card/face`
 * (Hearthold 82f1745). Triage: `GET /api/triage` + `POST /api/triage/confirm` (53f2fed), with a live
 * SSE stream at `/api/events` carrying `triage-confirmed` / `submission-stored`.
 *
 * The face contract is the published `@hearthold/control-types` shape — three outcomes:
 *   - granted  → `CardFace & { granted: true }`  (render the face)
 *   - refused  → `CardFace & { granted: false }` (render obsidian — a first-class success, not an error)
 *   - failure  → `ApiError` (unknown artefact / unseal error) → `getCardFace` throws; the Table treats
 *                a thrown/absent face as obsidian too, so a single failure never breaks the spread.
 */
import type {
  ApiResult,
  CardFace,
  CardFaceRequest,
  CardFaceResponse,
  ControlEvent,
  ProofRecord,
  ProveResponse,
  RecallResponse,
  RecallResultView,
  TriageConfirmRequest,
  TriageConfirmResponse,
  TriageItem,
  TriageQueueResponse,
  WardenSnapshot,
} from '@hearthold/control-types';

import type { Deck } from '@sevenfold/cardstock/deck';

export type { CardFace, TriageItem, ProofRecord, RecallResultView } from '@hearthold/control-types';
export type { Deck } from '@sevenfold/cardstock/deck';

/** What a forge asks of the Warden: the claim + which vault data backs it (a divination's citations). */
export interface ForgeInput {
  claim: string;
  kind: string;
  from?: string;
  to?: string;
}
/** Presenting a scroll to a verifier: verifies once, then the single-use txn refuses replays. */
export interface PresentResult {
  verified: boolean;
  reason?: string;
}

/**
 * ── PENDING SEAM (forge + burn) ─────────────────────────────────────────────────────────────────
 * Divination (`POST /api/recall`) is live today. **Forge** (mint an Attestation from a divination) and
 * **present/burn** are not yet Warden control endpoints — forging is authority-bearing (Signet step-up
 * for MEDIUM+), and single-use enforcement is verifier-side (Hearthold `e2e:scroll-burn`). Planned:
 *   POST /api/forge   ← ForgeInput → { proof: ProofRecord }   (Signet-stepped; the scroll)
 *   POST /api/present ← { credentialDid } → PresentResult      (single-use; second call refused → burn)
 * Until they land, `liveSource.forge/present` call the endpoints and surface an error; mock is the demo.
 */

/**
 * ── PENDING SEAM (deck persistence) ─────────────────────────────────────────────────────────────
 * The Warden control endpoints for decks aren't built yet (Hearthold handoff). Because decks are
 * data-plane artefacts the Warden already custodies, persistence runs Warden-side (it holds the
 * wallet + filesystem — the browser never does). Planned wire shapes:
 *   GET  /api/decks        → { decks: Deck[] }
 *   POST /api/decks        ← Deck               (upsert by name)
 *   POST /api/decks/remove ← { name: string }
 * Until they exist, `liveSource.listDecks()` degrades to [] and saves throw; the mock source is the
 * demo path. When the endpoints land, `DecksResponse` moves to `@hearthold/control-types`.
 */
interface DecksResponse {
  decks: Deck[];
}

export interface FaceClient {
  /** `tier` = the AuthzTier the session has satisfied (1=STANDING … 4=MULTIFACTOR); default STANDING. */
  getCardFace(artefactId: string, tier?: number): Promise<CardFace>;
}

export interface DataSource {
  snapshot(): Promise<WardenSnapshot>;
  faces: FaceClient;
  /** The born-obsidian quarantine queue awaiting the Sovereign's confirmation. */
  triage(): Promise<TriageItem[]>;
  /** Confirm a quarantined artefact at a chosen sensitivity — the human gesture IS the reveal. */
  confirmTriage(artefactId: string, sensitivity: number): Promise<TriageItem>;
  /** Saved decks (queries + disclosure policy). Persisted Warden-side; the browser is a pure client. */
  listDecks(): Promise<Deck[]>;
  saveDeck(deck: Deck): Promise<void>;
  removeDeck(name: string): Promise<void>;
  /** Divination — a free, local recall answer (machine-derived, never leaves the house). */
  divine(query: string): Promise<RecallResultView>;
  /** Forge a divination into a single-use Attestation scroll (Signet-stepped for MEDIUM+). */
  forge(input: ForgeInput): Promise<ProofRecord>;
  /** Present a scroll to a verifier — verifies once, then the single-use txn refuses (the burn). */
  present(scroll: ProofRecord): Promise<PresentResult>;
  /** Subscribe to the control daemon's SSE stream; returns an unsubscribe fn. */
  subscribe(onEvent: (e: ControlEvent) => void): () => void;
}

const BASE = (import.meta.env.VITE_CONTROL_URL as string | undefined) ?? 'http://127.0.0.1:4310';

function unwrap<T>(r: ApiResult<T>): T {
  if (!r.ok) throw new Error(r.error);
  const { ok: _ok, ...rest } = r;
  return rest as unknown as T;
}

async function get<T>(path: string): Promise<T> {
  return unwrap<T>((await (await fetch(`${BASE}${path}`)).json()) as ApiResult<T>);
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return unwrap<T>((await res.json()) as ApiResult<T>);
}

/** Live source: the real Warden control daemon. */
export const liveSource: DataSource = {
  snapshot: () => get<WardenSnapshot>('/api/snapshot'),
  faces: {
    async getCardFace(artefactId, tier) {
      const req: CardFaceRequest = tier === undefined ? { artefactId } : { artefactId, tier };
      // A refusal is an ok:true envelope with card.granted === false; only a real failure is ok:false,
      // which unwrap throws on — the caller maps that to obsidian.
      return (await post<CardFaceResponse>('/api/card/face', req)).card;
    },
  },
  triage: async () => (await get<TriageQueueResponse>('/api/triage')).queue,
  confirmTriage: async (artefactId, sensitivity) =>
    (await post<TriageConfirmResponse>('/api/triage/confirm', { artefactId, sensitivity } satisfies TriageConfirmRequest)).item,
  async listDecks() {
    // Endpoint pending (see PENDING SEAM) — degrade to no decks rather than erroring the whole Table.
    try {
      return (await get<DecksResponse>('/api/decks')).decks;
    } catch {
      return [];
    }
  },
  saveDeck: async (deck) => void (await post<unknown>('/api/decks', deck)),
  removeDeck: async (name) => void (await post<unknown>('/api/decks/remove', { name })),
  divine: async (query) => (await post<RecallResponse>('/api/recall', { query })).result,
  forge: async (input) => (await post<ProveResponse>('/api/forge', input)).proof,
  present: async (scroll) => post<PresentResult>('/api/present', { credentialDid: scroll.credentialDid }),
  subscribe(onEvent) {
    const es = new EventSource(`${BASE}/api/events`);
    es.onmessage = (m: MessageEvent<string>) => {
      try {
        onEvent(JSON.parse(m.data) as ControlEvent);
      } catch {
        /* ignore malformed frames */
      }
    };
    return () => es.close();
  },
};
