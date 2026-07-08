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
  TriageConfirmRequest,
  TriageConfirmResponse,
  TriageItem,
  TriageQueueResponse,
  WardenSnapshot,
} from '@hearthold/control-types';

export type { CardFace, TriageItem } from '@hearthold/control-types';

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
