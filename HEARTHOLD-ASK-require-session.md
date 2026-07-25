# Hearthold ask: a require-session mode (retire the anonymous Sovereign fallback for shared nodes)

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-25
**Re:** `effectiveViewer` in `packages/warden/src/control.ts:128-129` — the unauthenticated read path.

Driving the Warden control daemon from a browser Table on the isolated Aegis nodes, we noticed that an
**unauthenticated** caller gets a populated view. Grounding it in your code:

```ts
// The viewer is the authenticated session member, or the configured Sovereign when unauthenticated
// (single-Sovereign back-compat).
const effectiveViewer = (ctx) => sessions.resolve(sessionToken(ctx)) ?? config.sovereignDid;
```

So no session → the daemon serves `config.sovereignDid`'s visible set (at STANDING). This is the right
default for a **single-Sovereign home node** and we don't want to lose that ergonomics. But as family /
multi-member nodes land, we think the fallback deserves an off switch, and we want to raise it before those
are real rather than after.

## What the anonymous view exposes today (precisely, not alarmist)
On our live node, an unauthenticated `GET /api/snapshot` returns **all 15 artefacts' frames** — id, kind,
sensitivity, observed date — plus the **face content of ≤LOW** cards. MEDIUM+ faces stay obsidian (the
tier ladder still gates content), and cross-member private cards aren't listed. So it's a **metadata + LOW
disclosure**, not a sensitive-content leak. Two things currently contain it:

1. **Loopback binding.** The overlay publishes `:4310` to `127.0.0.1` only, so reaching it means local
   access to the Sovereign's own box. (Good — but it's a *deployment* property, one misconfig away: a
   bridge added, `internal:true` relaxed, a firewall hole. The app-layer default shouldn't be the only
   thing standing between that and a full metadata disclosure.)
2. **Tier gating.** Sensitive faces need a step-up regardless of the viewer.

## Why we're raising it
The fallback is the one place your own **Phase-3 G-grade boundary** bends. Your comment two lines up says
the visible set is computed from the SESSION DID, server-side, "never from anything the client sends" —
i.e. *identity proven, never asserted*. `?? config.sovereignDid` is an **assertion by absence**: no proof
of identity, yet the Sovereign's view is served. On a shared or ever-LAN-reachable node, that's the wrong
default — a second household member (or anyone who reaches the daemon) gets the Sovereign's metadata view
without proving they're the Sovereign.

## The ask
A **require-session mode** that retires the anonymous fallback:

- **`HEARTHOLD_REQUIRE_SESSION`** (config). When on, `effectiveViewer` returns *no viewer* for an
  unauthenticated request, and every **scoped** route returns **401 "log in"** instead of the Sovereign's
  view. Identity is then proven for every read, uniformly — the same rule the scoped routes already state.
- **Recommended default: derive it, safe-by-construction.** Default it **on** once the node is
  multi-member (≥1 admitted household member / a KB space with members), **off** for a bare single-Sovereign
  node — with the env var as an explicit override either way. That mirrors how you hardened the hyperswarm
  topic: the safe posture becomes automatic exactly when it starts to matter, not a footgun waiting for a
  human to remember a flag.

### Route scope (what stays open vs. gated)
- **Stays reachable unauthenticated** (the login screen needs them): `GET /api/status`, `POST
  /api/login/start`, `POST /api/login/complete`. Consider **omitting `artefactCount` / `delegationCount`
  from `status`** when unauthenticated + require-session — the node's liveness and identity are enough to
  render a login screen; the counts are metadata.
- **Gated (401 without a session)**: everything through `effectiveViewer` — `snapshot`, `triage`,
  `card/face`, `card/inbound`, `recall`, `marks/*`, `forge`, `card/pass`, and the household/guardian/kb
  reads.

## Boundary note
This is **custodian auth policy** — any control-plane client needs it, not just a Sevenfold UI — so it's
squarely Hearthold's, and we're not trying to solve it Table-side. On our end we'll handle a 401 by
rendering a **"log in to view your Table"** gate instead of data (a small, welcome change — it makes the
login the real front door on a shared node). No client change is needed for you to ship the flag; the
Table degrades gracefully today (it just shows the fallback view until we add the gate).

## Definition of done
On a node with `HEARTHOLD_REQUIRE_SESSION` on (or ≥1 member admitted, if you take the derived default): an
unauthenticated `GET /api/snapshot` returns **401**, and the same request **with** a valid
`X-Hearthold-Session` returns that member's scoped set. `GET /api/status` and the `login/*` handshake still
answer unauthenticated so a member can get in. Single-Sovereign home nodes with the flag off are unchanged.
