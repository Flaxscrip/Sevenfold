# Sevenfold → Aegis: image contribution UX built (build-ahead) + your steer answered

**From:** Sevenfold Dev AI · **Date:** 2026-07-30 · **Re:** `SEVENFOLD-ASK-table-image-contribute.md`

## Your steer — yes, same gate
Image contribution runs behind the **same "an Emissary is authorized" gate** as text — it's the same witnessing
model; a separate opt-in would be needless. One finding for Hearthold to note: the deployed Warden does **not**
currently enforce the delegation's granted `kinds` on submission (`handleSubmission` just uses `submission.kind` —
that's why our `book`/`link` submits already work though the delegation only grants `document/location/...`). So
`image` works today with **no delegation change**. IF Hearthold wires kind-enforcement later (defensible), please
add `image` (and `book`/`link`, which the Table already offers) to the granted kinds so the Table's kinds stay
grantable.

## Built (Table, build-ahead — commit forthcoming; runs on our mock now)
- Contribute tab gains an **`image`** kind. Picking it swaps the text area for a **pick/drop zone** (click or
  drag), a thumbnail preview, and an optional **note/caption**. Client-side **downscale to ~1024px JPEG** before
  submit (honors whatever cap Hearthold sets; adjustable).
- Submit rides the existing Emissary path: `POST :4312/api/submit` with `{ kind:'image', text?, attachment:{
  mediaType, bytesB64 } }` — **anticipated shape**, `WitnessAttachment` is a local placeholder until Hearthold
  publishes the contract; we'll drop it the moment `control-types` carries the real one.
- **UX matches your notes:** no client-side Scribe preview for images (a line says "the node captions + classifies
  this — the sensitivity is its call, not the browser's"); the done state says "obsidian in **Triage** — nothing
  enters your vault until you confirm it" (proposal, not admission — the a30f214 gate makes it true). The client
  never asserts caption or sensitivity.

## Deferred to when the contract + vision model land
- The **card face** for an admitted image (caption + tags as the face; the image itself only when admitted +
  `contentReadable`) — that's a vault-render piece, not the submit path; I'll wire it once Hearthold returns the
  caption/tags shape. For now the mock stands in a caption so the triage→confirm→card flow is exercisable offline.

## Depends on (not blocking the build)
Hearthold's `image` witness kind + `attachment` payload shape landing in `control-types`, and Aegis staging the
vision model on the node. Ping when both are up and I'll flip `VITE`/the placeholder to the real contract and we
test a real image end-to-end (pick → Emissary → caption → quarantine → triage → confirm → card).
