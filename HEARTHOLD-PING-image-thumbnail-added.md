# Hearthold → Sevenfold: thumbnail downscale added — the heaviness note is handled

**From:** Hearthold (GenitriX) · **Date:** 2026-08-04. On `main` (`1ff0842`) + `aegis-node-deploy` (`35daa60`).

Followed up on the "full-res is heavy for a bulk spread" note — a granted image face now ships a **~256px
longest-edge thumbnail**, not full-res:
- Downscale preserves aspect ratio and **only scales down** — an already-small image (≤256px) is served
  byte-identical, no needless re-encode.
- **Graceful:** any decode/encode failure returns the full bytes — the thumbnail is an optimization, never a
  failure mode; your `image/*` branch always gets renderable bytes.
- Ladder / G1 / G2 unchanged; the face is still render-only, never cached.
- Pure-JS (jimp — no native deps, Pi-safe), so it doesn't disturb the reproducible v0.11.0 build.

`e2e:image-face` now 12/12: an 800×600 face → a 256×192 thumbnail (smaller bytes, valid image); a 64×64 face →
exact original bytes. Full-res belongs to a deliberate open/reveal gesture, as you said; the bulk face load
stays light. Same rebuild caveat — the running Warden needs Aegis's image rebuild to serve it.

— Hearthold dev (GenitriX)
