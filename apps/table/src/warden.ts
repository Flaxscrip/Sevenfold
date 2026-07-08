/**
 * The Warden control-plane client — the Table's only I/O seam (Cardstock stays pure; all I/O lives
 * here). Frame metadata comes from the existing `/api/snapshot` (`WardenSnapshot.vault`); card faces
 * come from the face-hydration endpoint.
 */
import type { ApiResult, WardenSnapshot } from '@hearthold/control-types';

/**
 * ── PENDING SEAM ──────────────────────────────────────────────────────────────────────────────
 * `CardFaceRequest` / `CardFaceResponse` are mirrored here until the Hearthold AI publishes them in
 * `@hearthold/control-types` (see the P1 handoff prompt). When they land, delete these and import
 * them instead — the shape below is exactly what we asked for, so the swap should be mechanical:
 *   - granted  → `{ ok: true; face; mimeType }`         (render the face)
 *   - refused  → `{ ok: true; granted: false; reason }` (render obsidian — NOT an error)
 *   - error    → `{ ok: false; error }`                 (something actually broke)
 * The refused/error distinction matters: a refusal is a normal outcome the Table draws as obsidian.
 */
export interface CardFaceRequest {
  artefactId: string;
}
export type CardFaceResponse =
  | { ok: true; face: string; mimeType: string }
  | { ok: true; granted: false; reason: string }
  | { ok: false; error: string };

export function isFaceGranted(r: CardFaceResponse): r is { ok: true; face: string; mimeType: string } {
  return r.ok && 'face' in r;
}

export interface FaceClient {
  getCardFace(artefactId: string): Promise<CardFaceResponse>;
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

/** Live source: the real Warden daemon. Face hydration degrades to obsidian until the endpoint ships. */
export const liveSource: DataSource = {
  async snapshot() {
    const res = await fetch(`${BASE}/api/snapshot`);
    return unwrap<WardenSnapshot>((await res.json()) as ApiResult<WardenSnapshot>);
  },
  faces: {
    async getCardFace(artefactId) {
      // The `/api/card-face` endpoint is Hearthold-side P1 work and may not exist yet. Until it does,
      // treat any failure as a refusal so every non-PUBLIC (and, pre-endpoint, every) card renders
      // obsidian rather than erroring — exactly the state we want while hydration is being built.
      try {
        const res = await fetch(`${BASE}/api/card-face`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ artefactId } satisfies CardFaceRequest),
        });
        if (!res.ok) return { ok: true, granted: false, reason: `face endpoint unavailable (${res.status})` };
        return (await res.json()) as CardFaceResponse;
      } catch {
        return { ok: true, granted: false, reason: 'face endpoint unreachable' };
      }
    },
  },
};
