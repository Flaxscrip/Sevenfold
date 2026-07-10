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
  MarkCandidate,
  MarkClaimRequest,
  MarkClaimResponse,
  MarkClaimResult,
  MarkClaimableResponse,
  MarkStatus,
  PresentRequest,
  PresentResponse,
  ProofRecord,
  ProveRequest,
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

export type { CardFace, TriageItem, ProofRecord, PresentResponse, RecallResultView, MarkCandidate, MarkStatus, MarkClaimResult } from '@hearthold/control-types';
export type { Deck } from '@sevenfold/cardstock/deck';

/**
 * The Oracle — Divination → Forge → Burn — is LIVE (Hearthold commit 142ec65):
 *   POST /api/recall  → RecallResponse            (divination; already wired)
 *   POST /api/forge   ← ProveRequest → ProveResponse  (Signet-stepped mint; emits `scroll-forged`)
 *   POST /api/present ← PresentRequest → PresentResponse (single-use burn; emits `scroll-burned`)
 * The forge input is a `ProveRequest` subset the Table derives from a divination's citations.
 */
export type ForgeInput = Pick<ProveRequest, 'claim' | 'kind' | 'from' | 'to'>;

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
  present(scroll: ProofRecord): Promise<PresentResponse>;
  /** Mark progress — the Warden re-counts each candidate; `claimable` when count ≥ threshold. */
  claimableMarks(candidates: MarkCandidate[]): Promise<MarkStatus[]>;
  /** Claim a Mark — the Warden re-counts (never trusts a client count) and issues to the Sovereign. */
  claimMark(candidate: MarkCandidate): Promise<MarkClaimResult>;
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
  forge: async (input) => (await post<ProveResponse>('/api/forge', input satisfies ForgeInput)).proof,
  present: async (scroll) => {
    if (!scroll.credentialDid) throw new Error('this scroll has no credential to present (it was not granted)');
    return post<PresentResponse>('/api/present', { credentialDid: scroll.credentialDid } satisfies PresentRequest);
  },
  claimableMarks: async (candidates) => (await post<MarkClaimableResponse>('/api/marks/claimable', { candidates })).marks,
  claimMark: async (candidate) => {
    // The Sovereign DID the Mark is issued to. Known at deploy time; the Warden re-counts regardless.
    const subjectDid = import.meta.env.VITE_SOVEREIGN_DID as string | undefined;
    if (!subjectDid) throw new Error('set VITE_SOVEREIGN_DID to claim a Mark to the Sovereign');
    return (await post<MarkClaimResponse>('/api/marks/claim', { candidate, subjectDid } satisfies MarkClaimRequest)).result;
  },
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
