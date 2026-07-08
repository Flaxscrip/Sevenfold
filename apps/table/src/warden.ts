/**
 * The Warden control-plane client — the Table's only I/O seam (Cardstock stays pure; all I/O lives
 * here). Frame metadata comes from `/api/snapshot` (`WardenSnapshot.vault`); card faces come from the
 * face-hydration endpoint `POST /api/card/face` (Hearthold commit 82f1745).
 *
 * The face contract is now the published `@hearthold/control-types` shape — three outcomes:
 *   - granted  → `CardFace & { granted: true }`  (render the face)
 *   - refused  → `CardFace & { granted: false }` (render obsidian — a first-class success, not an error)
 *   - failure  → `ApiError` (unknown artefact / unseal error) → `getCardFace` throws; the Table treats
 *                a thrown/absent face as obsidian too, so a single failure never breaks the spread.
 */
import type { ApiResult, CardFace, CardFaceRequest, CardFaceResponse, WardenSnapshot } from '@hearthold/control-types';

export type { CardFace } from '@hearthold/control-types';

export interface FaceClient {
  /** `tier` = the AuthzTier the session has satisfied (1=STANDING … 4=MULTIFACTOR); default STANDING. */
  getCardFace(artefactId: string, tier?: number): Promise<CardFace>;
}

export interface DataSource {
  snapshot(): Promise<WardenSnapshot>;
  faces: FaceClient;
}

const BASE = (import.meta.env.VITE_CONTROL_URL as string | undefined) ?? 'http://127.0.0.1:4310';

function unwrap<T>(r: ApiResult<T>): T {
  if (!r.ok) throw new Error(r.error);
  const { ok: _ok, ...rest } = r;
  return rest as unknown as T;
}

/** Live source: the real Warden control daemon. */
export const liveSource: DataSource = {
  async snapshot() {
    const res = await fetch(`${BASE}/api/snapshot`);
    return unwrap<WardenSnapshot>((await res.json()) as ApiResult<WardenSnapshot>);
  },
  faces: {
    async getCardFace(artefactId, tier) {
      const req: CardFaceRequest = tier === undefined ? { artefactId } : { artefactId, tier };
      const res = await fetch(`${BASE}/api/card/face`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      // A refusal is an ok:true envelope with card.granted === false; only a real failure is ok:false,
      // which unwrap throws on — the caller maps that to obsidian.
      return unwrap<CardFaceResponse>((await res.json()) as ApiResult<CardFaceResponse>).card;
    },
  },
};
