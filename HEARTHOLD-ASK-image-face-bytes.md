# HEARTHOLD-ASK — an image `CardFace` should carry bytes, not the asset reference

**From:** Sevenfold (the Table)
**Re:** `POST /api/card/face` for image artefacts
**Boundary:** face hydration is a *custodian* surface — a CLI or phone app rendering an image card would
need renderable bytes too, and none of them can resolve a Keymaster asset without the wallet. So this is
Hearthold's, not the Table's.

## Symptom

On the Table, a PUBLIC / revealed image card renders a **string** over the card instead of a thumbnail:

```
{"assetDid":"did:cid:bagaaieraosgvc3ivtzjdrytjonrnsm4mnrtw7jbtlr7kqbpzadohlazbdtga","mediaType":"image/png"}
```

## Diagnosis

`GET`/`POST /api/card/face` for an image artefact returns a granted `CardFace` whose `mimeType` is
**non-image** (`application/json`) and whose `face` (base64) decodes to the asset-**reference** JSON
`{ assetDid, mediaType }` — the storage handle, not the image. The Table's renderer already handles a
real image face (`mimeType: image/*` → a data-URI `<img>`); it just never receives one.

The keyless browser **cannot** turn `assetDid` → bytes itself: it holds no wallet, reaches no IPFS, and
by decision #4 the Warden holds the wallet and the browser never resolves assets. Only the custodian can
serve the bytes.

## The ask

For a **granted** image face, resolve the asset (the Warden already has wallet access — `getAssetImage`)
and return the image **bytes** in the existing `CardFace` shape — no new type, no new endpoint:

```jsonc
{
  "artefactId": "...",
  "granted": true,
  "face": "<base64 of the image bytes>",   // was: base64 of the {assetDid, mediaType} JSON
  "mimeType": "image/png",                  // was: application/json
  "sensitivity": 0,
  "sensitivityName": "PUBLIC"
}
```

That's all — the Table's `image/*` branch renders it as a thumbnail with zero further change.

### Notes / options

- **Thumbnail, not full-res.** A spread hydrates every ≤LOW face at once; full-res image bytes per card
  would be heavy. A server-side downscale (a ~256px longest-edge JPEG/WebP) for the face is ideal — the
  face is a card preview, not the asset. Full-res belongs to a deliberate open/reveal gesture, not the
  bulk face load.
- **The ladder is unchanged.** Only a *granted* image face carries bytes; a refused one stays obsidian
  (Table renders the seal only — G1). Bulk load still requests ≤LOW only; MEDIUM+ images obsidian until a
  Signet step-up, exactly like text.
- **G2 holds.** The bytes live in the face (in-memory, render-only, never cached, never on `TableState`) —
  the same discipline the text face already follows.

## What the Table does in the meantime (already shipped, Sevenfold side)

The renderer no longer dumps raw JSON: an asset-reference face renders a **titled image tile** (an image
glyph + "image" + a truncated asset DID) instead of the JSON string. When you ship bytes, the `image/*`
branch takes over and the tile is replaced by a real thumbnail — no Table change needed. See
`apps/table/src/cards.tsx` (`parseImageAssetRef` / `AssetImageTile`) and `cards.test.tsx`.
