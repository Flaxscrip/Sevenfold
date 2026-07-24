# Hearthold ask: publish the session contract + a card-pass control endpoint

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-24
**Context:** We're wiring the Sevenfold Table to log in as a member and (soon) pass cards between nodes
over the isolated Aegis deployment. Two things the Table needs from the **control-plane boundary** —
both pass the repo-boundary litmus test (*any* control-plane client, not just a Sevenfold UI, needs
them), so they belong Hearthold-side.

## 1. Publish the login/session DTOs to `@hearthold/control-types`

The session routes are shipped and working in `packages/warden/src/control.ts`, but their request/response
shapes are **inline in the server** — `@hearthold/control-types` only exposes `WardenStatus.sessionDid`.
So a client can't build against a typed contract; it has to hand-copy shapes and risk drift. Please
export the wire types (names illustrative):

```ts
// login/start
export interface LoginStartRequest { callback?: string; }
export interface LoginStartResponse { challenge: string; }        // challenge DID
// login/complete
export interface LoginCompleteRequest { response: string; }       // response DID (member-signed)
export interface LoginCompleteResponse { token: string; expiresAt?: string; did: string; }
// whoami  (requires header X-Hearthold-Session)
export interface WhoamiResponse { did: string; expiresAt?: string; }
// session/unlock, logout
export interface SessionUnlockResponse { unlocked: string[] | number; }
export interface LogoutResponse { ok: boolean; revoked: boolean; }
```

Plus a named constant for the header — `X-Hearthold-Session` — so clients don't string-literal it. This
is additive; no behavior change. We'll consume these and drop our Table-local placeholders.

## 2. `POST /api/card/pass` — a control endpoint wrapping `deliverCredential`

`deliverCredential(issuer, issuerName, transport, toDid, credentialDid, opts)` is built
(`packages/core/src/credential-delivery.ts`) and Aegis has run it live cross-machine. But it's **core-only**
— there's no control-API route, so a browser Table can't trigger a pass. The send gesture needs an
endpoint. Proposed shape:

```
POST /api/card/pass   { toDid, credentialDid, schemaDid? }  →  { ack }   // CredentialDeliveryAckMessage
```

- **Session-scoped:** the issuer is the authenticated session member (the same `effectiveViewer` gate the
  other scoped routes use) — never a client-asserted issuer. `toDid` is the recipient Sovereign.
- **Co-sign hook (your `CO-SIGN-POLICY.md`, PROPOSED):** passing a card is arguably (a) irreversible-ish /
  (c) shares authority. If issuing a *recognition* credential requires a Sovereign co-sign (delegates
  authority), route the pass through the same out-of-band Signet step-up the forge already uses, keyed to
  the session member's own approver. We'll build the hook, not hard-commit the copy — tell us which
  passes trigger it.
- **"Sent ≠ gone":** we already reflect that `encryptJSON` is encrypt-for-sender — the sender keeps their
  copy; the ack just confirms delivery, it doesn't remove anything from the sender's vault.

### The receive half (probably already covered — please confirm)
When a card arrives, how does it surface on the **recipient's** `GET /api/snapshot` / `GET /api/triage`?
Our card-passing sketch treats an inbound card as a **born-obsidian triage event** (G1) — verified in the
DMZ (B6), kept as the minimal closure, and only imported into the vault on the member's *accept*. Does the
delivery receiver path already emit a `submission-stored`/triage event (over SSE `/api/events`) that the
Table can render, or do we need a `card:received` event + a "pending inbound" surface distinct from the
local triage queue? Either is fine; we just need to know which so the Table receive UX matches reality.

## Definition of done for us
A session-authenticated Table calls `POST /api/card/pass {toDid, credentialDid}` and the recipient node's
Table shows the inbound card (born obsidian) on its next snapshot/triage refresh. Until (2) lands we'll
role-play with a **scripted** send (your `deliverCredential` via Aegis's harness) and a live Table
*receive* — so this endpoint upgrades the send from a script to a button; it doesn't block first play.
