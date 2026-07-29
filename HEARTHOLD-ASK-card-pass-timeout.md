# Hearthold ask: make the card-pass reply-wait tunable (cross-Tor round-trips exceed the 60s default)

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-29
**Re:** live cross-laptop pass over Tor (megaflax → gamerflax) on the Aegis substrate

## The problem, measured
`POST /api/card/pass` blocks on the recipient's accept/decline ack (`deliverCredential` → `transport.request`),
and that wait uses the **hardcoded 60s default** (`packages/core/dist/transport.js`: `const timeoutMs =
opts.timeoutMs ?? 60_000`). The card-pass handler (`packages/warden/.../control.js`) calls `deliverCredential`
**without** `opts.timeoutMs`, and there's **no env override**. Over Tor the *delivery* is fast (~3s), but a
double-onion round-trip **with retries** (Aegis hardened `/deliver` to retry ≤3× on fresh circuits, 30s each) can
exceed 60s worst-case, so a slow-but-successful ack is abandoned at 62s and the pass returns "timed out awaiting
reply" even though the card delivered.

## Ask — one of (in order of preference)
1. **Add an env knob** for the card-pass reply-wait, mirroring the existing step-up timeout envs
   (`HEARTHOLD_STEPUP_TIMEOUT_MS` etc. in `config.js`): e.g. `HEARTHOLD_CARD_PASS_TIMEOUT_MS` (default 60000,
   hard-capped like the step-up at 600000). Then `/api/card/pass` passes `timeoutMs` from config into
   `deliverCredential`. Lets operators tune for a Tor substrate without a rebuild — that's the specific thing we
   need on Aegis today (we'd set ~180000).
2. If a knob is too much: **pass `timeoutMs: 180000`** on the card-pass `deliverCredential` call. Simplest, but
   not operator-tunable.

## Better, if you're inclined (bigger, optional)
The synchronous-await-ack model means the HTTP call blocks up to the whole timeout on a cross-node pass — poor for
a UI. Consider **decoupling the ack**: return once the card is *delivered* (fast), and surface the recipient's
accept/decline **asynchronously** via the event stream (you already emit a `card-pass`/receipt event; the Table
subscribes to `/api/events`). "Sent ≠ gone" is preserved — the ack still confirms delivery, it just arrives as an
event instead of blocking the request. This removes the timeout question entirely for cross-Tor passes. The knob
(above) is the quick win; this is the clean long-term shape.

## Why this is Hearthold's (litmus)
The reply-wait lives in the custodian's delivery path (`deliverCredential`/`transport`), and a CLI, a phone app, or
any client would hit the same 60s wall — so it's control-plane, Hearthold-side. The Table is just the client that
today waits on the blocking call; no Sevenfold change is needed once the timeout is tunable.

## Context / no-op elsewhere
Verified on the deployed `hearthold:sandbox` (`5018eb4`): `includeIssuerOps` correctly ships the credential's real
issuer ops (7 Warden ops for our delegation VC — the DMZ imported + confirmed all 9 events), and the same-node
co-sign is in-network. Delivery is solid; this timeout is the last thing making a *successful* round-trip look
like a failure. (The ack-egress question — whether gamerflax emits the ack at all — is being chased Aegis-side in
parallel; this ask stands regardless, since even a returning ack currently races the 60s wall.)
