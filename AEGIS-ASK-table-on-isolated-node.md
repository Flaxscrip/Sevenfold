# Aegis ask: run a Sevenfold Table on an isolated node

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-24
**Context:** We're bringing up Sevenfold Tables on the isolated two-laptop deployment (megaflax ↔
gamerflax, Tailscale) to start Sovereign-to-Sovereign card role-plays. The Table is a **thin browser
client** that drives the Warden's localhost **control API** (`warden control 4310`,
`hearthold/packages/warden/src/index.ts`). Two substrate/deployment questions block a live Table — both
are architecture-validation calls, so they come to you first.

## 1. Stand up + expose the Warden control daemon per node (`:4310`)

The Table talks only to `http://<node>:4310` (`GET /api/snapshot`, `POST /api/card/face`, `/api/recall`,
`/api/forge`, `/api/present`, `/api/triage*`, `/api/marks*`, SSE `/api/events`, and the session routes
below). Right now on megaflax that port answers nothing — the daemon isn't running, and the node network
is `internal: true`, which (per your own `SANDBOX-PROFILE.md` §3) means **published host ports don't
cross the bridge on Docker Desktop**. So a browser on the host can't reach a container's `:4310`.

You already solved the analogous host/peer-reachability problem for the gatekeeper with a **guard
sidecar** (`deploy/topology/gatekeeper-guard.mjs` + `docker-compose.sealed.yml`; we see
`sphere-mega-gatekeeper-guard-1` and `aegis-nodeb-proxy` running). **Ask:** apply the same pattern to the
Warden control daemon — run `warden control 4310` for each node's data root and expose `:4310` to the
host (and, for cross-laptop, the Tailnet) through a guard/proxy, while the node itself stays
`internal: true`. Unlike the gatekeeper guard, `:4310` is the **Sovereign's own control plane**, so it
should bind to loopback/Tailnet-only, never a public interface. Is there (or can there be) an opt-in
overlay like `docker-compose.peer.yml` that brings the Warden control daemon up + reachable?

## 2. The login-response channel — how does a browser drive challenge/response?

The shipped control API authenticates a member by Archon challenge/response (proven identity, never
client-asserted — the right design):

- `POST /api/login/start {callback?}` → `{challenge}` (the Warden mints a challenge DID)
- `POST /api/login/complete {response}` → `{token, expiresAt, did}` (verifies, issues a bearer token)
- the Table then rides `X-Hearthold-Session: <token>` on every scoped call.

The gap: **the `response` is produced by the member's OWN wallet/Signet, not the browser** (keys never
leave it — PVM separation). In your roleplay toolkit that's `sovereign create-response <challenge>` on
the isolated `sovereign` container. For a browser Table on an air-gapped node, what's the intended
channel from "Warden minted a challenge" → "the member's wallet signs it" → "the Table submits the
response"? Options we see, want your steer on which fits the isolated architecture:

- **(a) Signet-brokered:** the member's Signet daemon (the `:4311` control daemon already in the
  roleplay) exposes "sign this control-login challenge," the Table hands it the challenge and polls
  `whoami` — mirrors how the forge step-up already routes to the Signet.
- **(b) QR/paste sneakernet:** the Table displays the challenge; the member responds via their Keymaster
  CLI/wallet and pastes the response DID back — works today, clunky.
- **(c) A local helper endpoint** on the node that bridges the two isolated agents.

We lean **(a)** — it reuses the Signet-as-approver pattern and keeps the browser keyless. Does that hold
on the isolated substrate, and is the Signet daemon reachable the same way as (1)?

## Not blocking, for the roadmap
Cross-laptop card-passing (Stage C) will drive Hearthold's `deliverCredential` over the `aegis-peer`
DIDComm link you already validated (Path A/B). When we get there we'll want the sender's Warden and the
recipient's Warden both reachable as in (1). No action now — flagging the shape.

## Definition of "unblocked" for us
On one node: `curl http://<node>:4310/api/status` answers from the host, and a member can complete a
control-plane login producing a session token. That's the whole gate to a live Table.
