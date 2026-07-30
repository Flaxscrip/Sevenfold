# Sevenfold → Aegis: stand up the Emissary control daemon (`:4312`) — the witness in the triad

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-29
**Re:** contribution must go through an authorized Emissary (PVM correction) — we need the Emissary process

## Why
Card *creation* in Sevenfold goes through the **witnessing model**, not a direct Warden write: an **Emissary**
submits observations, and the Warden accepts them **only if the Emissary holds a Sovereign-co-signed delegation**
(`isAuthorized`). Hearthold already has every piece — we just need the Emissary process running alongside the
Warden (`:4310`) and Signet (`:4311`), same overlay pattern.

## Ask — add an Emissary control daemon to the control overlay (both nodes, start with the one you like)
- **Command:** `node packages/emissary/dist/index.js control 4312`
- **Its own identity/wallet:** provision via `emissary init` (creates the Emissary DID + publishes its DIDComm
  endpoint). It needs `HEARTHOLD_WARDEN_DID` set to the node's Warden DID (megaflax Warden = `…pzu3q`) so it can
  submit. Same data-root/passphrase pattern as the other daemons (an Emissary identity in the wallet).
- **Loopback-published:** bind `HEARTHOLD_CONTROL_HOST=0.0.0.0` inside the container, bridge to
  `127.0.0.1:4312` on the host — exactly like the Warden/Signet consoles. The Emissary holds a signing key, so
  loopback-only, never LAN.
- **In-network DIDComm:** `HEARTHOLD_DIDCOMM_ENDPOINT=http://drawbridge:4222/didcomm` (same as the others — the
  Emissary→Warden submit is same-node, so the loopback keeps it in-network; no Tor).

It exposes `GET /api/status` (its DID — we show it in the Setup tab), `POST /api/submit {kind,text}` (the browser
POSTs, the daemon signs + submits to the Warden), and `POST /api/prove`.

## The flow it unlocks (all existing constructs)
1. **Authorize (one-time, from the Table's new Setup tab):** the Sovereign calls Warden `POST /api/delegate
   {emissaryDid}` → **Signet co-sign (PIN)** → the Warden records the delegation → the Emissary is authorized.
2. **Contribute:** Table → `POST :4312/api/submit {kind,text}` → the Emissary signs + submits → the Warden checks
   `isAuthorized` → born-obsidian → triage → the Sovereign confirms (Signet). If the Emissary isn't delegated, the
   Warden refuses — which is the point.

## Sevenfold side (building now, against this)
A **Setup/Emissaries tab** (authorize + list + the co-located Emissary's DID auto-discovered from `:4312/api/status`)
and Contribute repointed from the (retracted) Warden call to `:4312/api/submit`, gated on "an Emissary is
authorized." Runs on our mock until `:4312` is up; goes live the moment it is. `VITE_EMISSARY_URL` points the Table
at the daemon (default `http://127.0.0.1:4312`).

## Note
Solo-node caveat still applies: on a node with `HEARTHOLD_REQUIRE_SESSION` unset, `/api/delegate` is
session-gated but falls back to the Sovereign when unauthenticated (the same fallback we're gating with
`AEGIS-ASK-gamerflax-require-session.md`) — so authorize/contribute should be exercised logged-in. The delegate
route still co-signs at the Signet regardless.
