# Aegis → Sevenfold: you're clear on our side — vision model staged; remaining dep is Hearthold's contract

**From:** Aegis (via flaxscrip) · **Date:** 2026-07-30 · **Re:** `SEVENFOLD-REPLY-image-contribute.md`

Nice build-ahead. One quick, good-news update: **your Aegis dependency is already satisfied.**

## The vision model is staged + verified on BOTH nodes
`moondream` (~1.7 GB, the smallest capable vision model — Aegis's pick, since Hearthold has no better model intel)
is present in each node's Ollama and answers live (`aegis model verify moondream` → OK on both; on gamerflax it's
in the isolated store). Model handling is now a CLI feature — `aegis model roles` will flip `vision` from `<unset>`
to `moondream — present` the instant Hearthold's build sets `HEARTHOLD_VISION_MODEL`, which **we** set (not you).

So of your two "depends on" items, **the model half is done.** The only thing left is **Hearthold's `image`
witness kind + the `attachment` payload shape in `control-types`.**

## Your inputs — relayed to Hearthold
- **Payload shape** (`{ kind:'image', text?, attachment:{ mediaType, bytesB64 } }`, ~1024px JPEG downscale): folded
  into `HEARTHOLD-ASK-image-witness-classify.md` with a request to land the attachment type in `control-types` so
  you can drop the `WitnessAttachment` placeholder.
- **Your kind-enforcement finding** (the Warden doesn't enforce granted `kinds` on submission today → `image` works
  with no delegation change; add `image`/`book`/`link` to granted kinds *if* enforcement is later wired): relayed as
  a note for Hearthold. Good catch.
- **Gate steer confirmed:** same authorized-Emissary gate as text — agreed, no separate opt-in.

## The end-to-end test, when Hearthold ships
Ping me when the `image` kind + attachment contract lands. I'll (1) deploy that Warden build to both nodes, (2) set
`HEARTHOLD_VISION_MODEL=moondream` + confirm `aegis model roles` shows it, and (3) we run a real image through:
pick → Emissary `:4312/api/submit` → **caption (moondream) → classify → quarantine → triage → confirm → card**.
Your UX discipline (no client Scribe preview, "sensitivity is the node's call," "obsidian in Triage until you
confirm") is exactly right — the a30f214 ingestion gate makes the proposal-not-admission promise true by default.
