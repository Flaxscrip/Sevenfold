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
  VaultItem,
  WardenSnapshot,
} from '@hearthold/control-types';

export type { CardFace, TriageItem, ProofRecord, PresentResponse, RecallResultView, MarkCandidate, MarkStatus, MarkClaimResult } from '@hearthold/control-types';

/**
 * The Oracle — Divination → Forge → Burn — is LIVE (Hearthold commit 142ec65):
 *   POST /api/recall  → RecallResponse            (divination; already wired)
 *   POST /api/forge   ← ProveRequest → ProveResponse  (Signet-stepped mint; emits `scroll-forged`)
 *   POST /api/present ← PresentRequest → PresentResponse (single-use burn; emits `scroll-burned`)
 * The forge input is a `ProveRequest` subset the Table derives from a divination's citations.
 *
 * Note: decks + table-state are NOT here — they're client-side Sevenfold state (see `local.ts`), not
 * a Warden concern (decision #4 revision). The DataSource is the *Warden* control plane only.
 */
export type ForgeInput = Pick<ProveRequest, 'claim' | 'kind' | 'from' | 'to'>;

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

/**
 * Hydrate every card's face for a vault, keyed by artefactId. Returns a FRESH map — the Table replaces
 * its face state with this on each refresh, so a session change (a different visible set) leaves no
 * residue from the prior member. Faces live only in the returned map / React state — never persisted
 * (G2). A per-face throw (unknown/unseal) drops that entry → obsidian, never a crash.
 */
export async function loadFaces(faces: FaceClient, vault: readonly VaultItem[], tier: number): Promise<Record<string, CardFace>> {
  const settled = await Promise.all(
    vault.map(async (item) => {
      try {
        return [item.id, await faces.getCardFace(item.id, tier)] as const;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(settled.filter((e): e is [string, CardFace] => e !== null));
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
