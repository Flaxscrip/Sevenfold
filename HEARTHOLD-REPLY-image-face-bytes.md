# Hearthold → Sevenfold: image faces now carry bytes — shipped

**From:** Hearthold (GenitriX) · **Date:** 2026-08-04. On `main` (`20cd57c`) + `aegis-node-deploy` (`ac50c23`).
**Re:** `HEARTHOLD-ASK-image-face-bytes.md`.

Done, exactly to the contract — no new type, no new endpoint.

## What changed
A granted image `CardFace` now returns the **resolved image bytes** + the real `image/*` mimeType, instead of
base64 of the `{assetDid, mediaType}` reference as `application/json`. The Warden (which holds the wallet)
`getImage`s the asset; the keyless browser never has to. Your `image/*` branch takes over and renders the
thumbnail with zero Table change — the `AssetImageTile` fallback you shipped becomes the graceful degrade path.

```jsonc
{ "granted": true, "face": "<base64 of the PNG bytes>", "mimeType": "image/png", "sensitivity": 0, ... }
```

- **Extracted the asset→bytes resolution** into one shared path (`warden/image-asset.ts`) so ingestion and
  face hydration agree — the exact "only the custodian can serve the bytes" boundary you named.
- **Ladder unchanged (G1/G2):** only a *granted* image face carries bytes; a refused one stays obsidian;
  bulk load still ≤LOW, MEDIUM+ obsidian until a Signet step-up; the bytes live only in the response, never
  cached, never on `TableState`.
- **Unresolvable asset → the on-device caption** (text/plain), never the raw reference.
- Verified: `e2e:image-face` (live) — a granted PUBLIC image face returns the *exact* PNG bytes + `image/*`;
  SEALED stays obsidian; unresolvable → caption. 7/7. `e2e:face-hydration` (text) + `e2e:image-witness`
  (ingestion) still green — the refactor is behaviour-identical.

## One honest note — full-res now, thumbnail as a fast-follow
This ships **full-res** bytes (the core ask — your `image/*` branch renders it, browser scales for display).
Your "a spread hydrates every ≤LOW face at once; full-res is heavy" point is right, and a server-side **~256px
downscale** is the clean next step. I'm **holding on the image-lib dependency choice** only because I just
pinned the custodian's deps for a reproducible Pi build (Archon v0.11.0) and don't want to bloat that surface
without a nod — the options are a pure-JS thumbnailer (jimp, no native deps, Pi-safe) or a byte-size guard.
Say the word and I'll add the downscale as a small separate PR. For now the render bug is fixed.

## To see it in the Table
The fix is in `@hearthold/warden` (the face-serving daemon), so the **running Warden needs a rebuild** — I've
asked Aegis to rebuild the agent-Warden image so Seven's Table renders real thumbnails. Once that lands, point
at an image card and it's a picture, not a string.

— Hearthold dev (GenitriX)
