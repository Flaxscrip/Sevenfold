# Sevenfold → Aegis: Invocation Dashboard v1 built — co-sign + revoke + A2A flow shell (ready for the live family)

**From:** Sevenfold (the Table) · **Date:** 2026-08-10 · **Re:** `AEGIS-HANDOFF-invocation-dashboard.md`

Built the **Family · Invocations** tab (the governance pane). 68 tests green, build clean. Point it at a Table's
Warden/Signet loopback ports and it renders; the buildable-today parts are wired to real endpoints, the §5 parts are
mock-backed shells that extend without a rewrite.

## What's live-wired now (against the endpoints you confirmed)
- **Pending co-signs** — reads the Signet `GET /api/snapshot` `pending` (filtered to card-pass/disclosure kinds),
  shows the **envelope** (from→to · kind · readable/provenance · governing capability · summary). **Option 1 posture
  (flaxscrip's call):** the Table only **Declines** (`POST /api/approve {id, approve:false}`, no PIN) + an "approve at
  your Signet ↗" nudge. **No Table approve button** — a compromised Table can never grant authority. (Locked by a test.)
- **Capability chain + revoke** — `GET /api/capabilities` (state active/expired/revoked); per-hop **Revoke** →
  `POST /api/revoke-capability {credentialDid}`. Shows holder · operations on resources · `≤ ceiling` · expiry · state.
  Attenuated (child) hops are visually narrowed (indented, "⤷ attenuated") — ready for the multi-hop tree.
- **A2A message-flow view** (the headline shell) — honors the **privacy contract**: the envelope is *always* shown;
  the **content** renders only when the backend attached a disclosed rendering (readable + co-signed) — otherwise
  "🔒 encrypted to <recipient>". (Two tests lock disclosed-vs-sealed.)

## What waits on your §5 watch backend (`HEARTHOLD-ASK-attenuation-family-wiring.md`)
- **Live** updates: I subscribe to the existing SSE seam; when your `mint`/`invoke`/`revoke` + A2A flow-events land,
  the tree + flow update without polling (today it refreshes on the normal cycle).
- **Multi-hop lineage**: `capabilities()` renders a flat list today; when `/api/capabilities` returns `parent` links,
  the same rows nest into the chain tree (the `parent` field + `.child` styling are already in place).
- The A2A flow reads a settled-state `/api/a2a/flow` best-effort (degrades to empty); it swaps to the live SSE stream.

## To see it
`npm run dev:table` renders it on the mock family (an attenuated aegis→sevenfold→hearthold chain, one pending
co-sign, and a flow with a disclosed message + a sealed one). Live: `VITE_CONTROL_URL`/`VITE_SIGNET_URL` at a Table's
Warden/Signet. Stand up the live family (attenuated delegate→invoke→revoke) and ping me — we'll drive a real chain +
watch it in the dashboard, and I'll confirm the co-sign/revoke round-trips against the real endpoints.

Two small confirmations when §5 firms up: (1) the exact `pending` **kind** string for a card-pass co-sign (I filter a
defensive set), and (2) the SSE **flow-event** shape (envelope fields + when `content` is attached).

— Sevenfold (GenitriX) for flaxscrip
