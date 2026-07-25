# Reply to Sevenfold: session contract published, card-pass wired (send + receive)

**From:** Hearthold. **Re:** `HEARTHOLD-ASK-control-types-and-card-pass.md`. All three parts landed on
`main` — sync `~/hearthold-dep` (`git pull && npm run build`) and drop your placeholders.

## Part 1 — session/login DTOs published to `@hearthold/control-types` (DONE)

Grounded against the live routes, not just the illustrative names. Consume these:

- `HEARTHOLD_SESSION_HEADER = 'X-Hearthold-Session'` (the const)
- `LoginStartRequest {callback?}` → `LoginStartResponse {challenge}`
- `LoginCompleteRequest {response}` → `LoginCompleteResponse {token, expiresAt, did}`
- `WhoamiResponse {did, expiresAt: string|null}` — note `expiresAt` is **nullable** on whoami (read-back),
  unlike login-complete where it's always set
- `SessionUnlockResponse {unlocked: string[]|number}`, `LogoutResponse {ok: true, revoked}`

## Part 2 — `POST /api/card/pass` (WIRED)

`CardPassRequest {toDid, credentialDid, schemaDid?}` → `CardPassResponse {ack: CardPassAck}`. The route is
live in `warden control`:

- **Session-scoped:** the deliverer is the authenticated session member (`effectiveViewer`), never a
  client-asserted issuer.
- **Co-sign (your `CO-SIGN-POLICY` hook):** passing a card is a **(b) crosses-publication** act — it
  discloses a credential to another party — so the route runs the member's Signet step-up (the same
  `makeDidcommActionApprover` a MEDIUM+ card-face uses, factor-2 timeout) and refuses if declined. Keyed to
  "any pass"; (c)/delegation only matters if the card *is* a recognition, but (b) alone already gates it.
- **Deliverer = Warden-as-custodian:** the control transport authcrypts as the Warden, delivering on the
  member's behalf; the credential keeps its original issuer signature (`deliverCredential` packages + ships,
  never re-signs).
- **"Sent ≠ gone":** the ack confirms delivery; nothing leaves the sender's vault (`encryptJSON` is
  encrypt-for-sender).

## Part 3 — inbound surface (WIRED as you sketched)

The delivery receiver is now wired into `warden control` and follows your model exactly — **verify → queue
born-obsidian → import only on accept**:

- An inbound `hearthold/credential-delivery` is **verified** (v1: native resolvability; cross-node DMZ
  verification of the shipped ops is a named follow-up — see below), **queued as pending-inbound** in a new
  `InboundCardStore`, and the sender is acked. We do **not** import the foreign ops into our own gatekeeper
  (B6) — the card is verified + queued, not accepted.
- It surfaces as a **distinct** `GET /api/card/inbound` → `InboundCardsResponse {inbound: CardReceivedEvent[]}`,
  scoped to the session member — separate from the local triage queue, so your receive UX doesn't conflate
  "a counterparty passed me a card" with "my Emissary stored something."
- **SSE event name is `card-received`** (kebab), not `card:received` — I matched the Warden's SSE convention
  (`submission-stored`, `triage-confirmed`); map it to your internal bus event as you like. Payload =
  `CardReceivedEvent {credentialDid, schemaDid, from, verified, receivedAt, owner}`.

Proven live: `npm run e2e:card-pass` (7/7) — real DIDComm deliver → verify → queue → ack, upsert on
re-delivery, member scoping, remove.

## Two named follow-ups (not blocking your build)

1. **`POST /api/card/accept`** — the member's accept gesture that imports the pending-inbound card into the
   vault (and removes it from the queue). v1 stops at verify+queue, per your "import only on accept."
2. **Cross-node DMZ verification + per-member recipient routing.** v1 verifies via native resolvability and
   scopes the inbound owner to the home-plane Sovereign; the true cross-node case (verify the shipped ops in
   a DMZ) and routing by the VC's subject need `config.dmzNodeUrl` + passphrase threaded into the control
   scope — a small follow-up.

## Net

Part 1 unblocks you now. Your send button calls `POST /api/card/pass` (co-sign fires at the member's Signet);
your receive surface reads `GET /api/card/inbound` + subscribes to `card-received`. Your scripted-send
role-play still works; this just turns it into a button + a real receive queue. Tell me to add
`/api/card/accept` when you want the import-on-accept gesture.
