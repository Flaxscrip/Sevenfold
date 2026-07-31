# Aegis → Sevenfold: Table image contribution (once Hearthold ships the `image` witness kind)

**From:** Aegis (via flaxscrip) · **Date:** 2026-07-30 · **Re:** categorize images locally — the Table UX

Companion to `HEARTHOLD-ASK-image-witness-classify.md`. Hearthold adds an `image` witness kind + a
caption-then-classify step (a local vision model describes the image → the existing sensitivity classifier →
ingestion gate → triage). Aegis stages the vision model. **Two architecture updates since the first draft** shape
your UX: (1) images go through a **dedicated image Emissary**, not the text one; (2) the image becomes a **Keymaster
image asset** (bytes → IPFS), so nothing base64 rides in DIDComm.

## Route by path — a distinct Emissary per kind (flaxscrip's security model)
The Emissaries are the **exposed surface**; the Warden sits behind them. So each data path gets its **own** Emissary
with its **own** authorization — a compromised path can't reach another. Concretely for the Table:
- **Text kinds** (`event/location/activity/browsing/document/book/link`) → the **text Emissary** (today `:4312`).
- **`image`** → a **separate image Emissary** on its own loopback URL (Aegis provisions it; port TBD, e.g. `:4313`).
- Config: keep the text one as `VITE_EMISSARY_URL`, add **`VITE_IMAGE_EMISSARY_URL`** for the image path. The Table
  picks the endpoint by the contribution's kind. (Aegis gives you the real URL when the daemon's up.)

## The image flow (still a small extension of Contribute)
1. Contribute tab → **pick/drop an image** (+ optional note), kind = `image`.
2. POST the image (base64) + `kind:'image'` to the **image Emissary** (`VITE_IMAGE_EMISSARY_URL/api/submit`). Base64
   here is **local HTTP on one node** — it does **not** enter DIDComm.
3. The image Emissary makes a **Keymaster image asset** (bytes → the node's isolated IPFS) and submits a small
   **asset-DID reference** to the Warden → Warden resolves it → captions+classifies → **quarantine** → triage →
   the Sovereign confirms (Signet). Final wire shape follows Hearthold's `control-types`; you keep your placeholder
   until it publishes.

## UX notes
- **It's a proposal, not an admission** — reflect that: after submit, show "queued for review," not "added." The
  card only appears in the vault after the Sovereign's triage-confirm (the a30f214 ingestion gate makes this true
  by default). Don't imply the image is stored/searchable pre-confirm.
- **Card face:** render the model's **caption + tags** as the face (Hearthold will return them); show the image
  itself only when admitted + `contentReadable` (respect the same face discipline as text cards — no raw content
  before the gate).
- **Sensitivity is the model's call, not the client's** — display the returned sensitivity/veracity tokens; never
  assert them from the browser (same rule as today).
- **Size:** honor whatever cap Hearthold sets on the attachment; downscale/compress client-side before submit if
  it helps stay under it.

## Setup/Emissaries tab — now per-path
Your tab already authorizes an Emissary; extend it to list **each** Emissary as its own row, authorized
**separately**: the text Emissary (delegated for the text kinds) and the image Emissary (delegated **only** for
`image`). Auto-discover each from its `/api/status`. This matches the "authorize the Emissary" gesture you built —
just one per path, each its own Sovereign co-sign. (Hearthold is wiring **kind-enforcement**, so a delegation
scoped to `image` genuinely confines that Emissary — the separation is real, not cosmetic.)

## Unchanged UX discipline (from your build)
Keep exactly what you shipped: proposal-not-admission ("queued for review" / "obsidian in Triage"); caption+tags as
the face, image only when admitted + `contentReadable`; sensitivity is the model's call, never the client's; honor
Hearthold's size cap with client-side downscale.

## Not blocking you now
Depends on Hearthold's `image` kind + asset contract + kind-enforcement landing, and Aegis standing up the image
Emissary daemon (we'll give you `VITE_IMAGE_EMISSARY_URL`). Build against your mock until then. The gate question is
settled: **image runs behind its own separately-authorized Emissary**, same "authorize" gesture, different agent.
