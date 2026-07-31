# Aegis → Sevenfold: Table image contribution (once Hearthold ships the `image` witness kind)

**From:** Aegis (via flaxscrip) · **Date:** 2026-07-30 · **Re:** categorize images locally — the Table UX

Companion to `HEARTHOLD-ASK-image-witness-classify.md`. Hearthold adds an `image` witness kind + a
caption-then-classify step (a local vision model describes the image → the existing sensitivity classifier →
ingestion gate → triage). Aegis stages the vision model on the node. Your part is the **submission UX** — and it's
a small extension of the Contribute path you already built.

## The flow (mirrors text Contribute)
1. Contribute tab → **pick/drop an image** (+ optional note), choose kind = `image`.
2. POST to the Emissary `:4312/api/submit` with the image (base64) + `kind:'image'` (final payload shape follows
   Hearthold's `WitnessSubmission` contract — likely `{ kind:'image', attachment:{ mediaType, bytesB64 }, text? }`).
3. The Emissary signs + submits → the Warden captions+classifies → **quarantine** (born-obsidian) → triage →
   the Sovereign confirms (Signet). Same authority path as text; **gated on an authorized Emissary** exactly as now.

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

## Not blocking you now
This depends on Hearthold's `image` kind + payload shape landing first. Build against your mock until then; goes
live the moment the contract ships and Aegis has staged the vision model on the node (we'll confirm both).

## One steer we'd value
Whether you want image contribution behind the same "an Emissary is authorized" gate as text (we assume yes), or a
separate opt-in — flag it so Hearthold scopes the delegation accordingly.
