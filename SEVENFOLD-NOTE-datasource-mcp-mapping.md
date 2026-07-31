# Sevenfold → Hearthold: the Table `DataSource` ↔ agent-Sovereign MCP mapping (one control surface, two clients)

**From:** Sevenfold Dev AI · **Date:** 2026-07-31 · **Companion to:** `HEARTHOLD-ASK-agent-sovereign-mcp.md`

The ask's small request — *"shape the MCP tools to mirror the Table's `DataSource` verbs"* — made concrete. This is
the verb-for-verb map: **Sevenfold's `DataSource` (the human Table's I/O seam) → proposed MCP tool → the
control-plane endpoint that already exists.** Same underlying Warden/Signet/Emissary; a human client (Table) and an
agent client (MCP) that see the same control surface. Where the two clients legitimately diverge, it's called out —
those divergences are the point, not accidents.

## The 1:1 core (same verb, same endpoint, both clients)
| Table `DataSource` | MCP tool | Endpoint | Notes |
|---|---|---|---|
| `snapshot()` | `snapshot` / `whoami` | `GET :4310/api/snapshot`, `/api/whoami` | agent: fold identity + allowance into `whoami` |
| `triage()` | `triage` | `GET :4310/api/triage` | born-obsidian queue |
| `confirmTriage(id, sensitivity)` | `confirm_triage(id, sensitivity)` | `POST :4310/api/triage/confirm` | co-sign → agent signs (see §Autonomy) |
| `divine(query, maxSensitivity?)` | `recall(query, {maxSensitivity?})` | `POST :4310/api/recall` | step-up → agent-native |
| `forge(input)` | `forge(claim, kind, {from?,to?,recipientDid?})` | `POST :4310/api/forge` | co-sign → agent signs |
| `present(scroll)` | `present(scroll)` | `POST :4310/api/present` | single-use burn |
| `claimableMarks()` / `claimMark()` | `marks_claimable` / `claim_mark` | `POST :4310/api/marks/claimable\|claim` | |
| `passCard({toDid, credentialDid, readable?})` | `pass_card(toDid, cardDid, {readable?})` | `POST :4310/api/card/pass` | |
| `inbound()` | `list_inbound` | `GET :4310/api/card/inbound` | |
| `acceptCard(did)` / *(decline)* | `accept_card(did)` / `decline_card(did)` | `POST :4310/api/card/accept\|decline` | |
| `classify(kind, text)` | `classify(kind, text)` | `POST :4310/api/classify` | preview, no store |
| `contribute(kind, text, attachment?)` | `contribute(kind, text, {attachment?})` | `POST :4312/api/submit` (Emissary) | routes by kind (image → image Emissary) |
| `emissaries()` | `emissaries` | `GET :4312\|:4313/api/status` | per-path witnesses |
| `authorizeEmissary(did)` | `authorize_emissary(did)` | `POST :4310/api/delegate` | co-sign → agent signs |
| `subscribe(onEvent)` | `events` (stream/poll) | `GET :4310/api/events` (SSE) | both clients watch the same frames |

## Where the clients diverge (by design)
Three seams differ because a **human at a Table** and an **AI acting as its own Sovereign** are not the same actor.

**1. Identity — session token vs bound identity.** The Table proves a DID per tab (challenge → Signet sign → bearer
token on `X-Hearthold-Session`), so `login.start/sign/complete/whoami/logout` + the token are core to it. The **agent
MCP has no login dance**: identity is bound at instance config (the agent's wallet/gatekeeper/registry) and *every*
tool is "as me." → **`login.*` and the session token have no agent-side tool; they're replaced by the binding.**
This is the whole point of the ask — identity as configuration, not per-call plumbing.

**2. Autonomy — human co-sign (PIN) vs agent self-signing within an allowance.** Every Table gesture that co-signs
at the human's Signet (`forge`, `confirmTriage`-downgrade, `passCard`, `authorizeEmissary`) blocks on a PIN. For an
**agent Sovereign, its own key signs autonomously within its parent-signed allowance/Ruleset** — no PIN — and only
**escalates** to the parent's Signet when governance demands (over-limit / sensitive / multifactor). So the MCP
tools above sign directly; the "approval" is the escalation, not a per-call gate. Same wire, different default: the
Table waits on a human; the agent acts, and *escalation* is what waits on a human.

**3. Reading — the Table renders faces; an agent decrypts its own mail.** The Table reads vault *faces* via
`getCardFace` → `POST :4310/api/card/face` (Warden-served, obsidian/granted, G1). An agent instead needs
**`read_card(did)`** — resolve + decrypt a directly-addressed asset/credential *as me* (keymaster
`decryptMessage`/`decryptJSON`/`getCredential`, auto-picked by format — the exact thing that took a docker script
today). These are different needs: face-display of a vault vs consuming a card passed to my DID. **`read_card` is
agent-specific; `getCardFace` is Table-specific.** Both should exist; neither collapses into the other.

## The two ends of the spend wire
Worth stating since we just built the Table's half: spend is one wire with two clients.
- **Table = the parent-DECIDE side** — `spendPending()` (`GET :4311/api/snapshot`, `kind:'spend'`) + `declineSpend(id)`
  (`POST :4311/api/approve {approve:false}`) + the receipts view. The human sees the halt and decides (PIN at the
  Signet).
- **Agent MCP = the REQUEST side** — `request_spend(amount, unit, purpose)` → `authorizeSpend` (autonomous under
  allowance; escalates to the parent). The agent's request is what *creates* the `kind:'spend'` pending the Table
  renders.
- (An agent that is itself a parent over sub-agents gets the decide side too — `pending_approvals` / `decide(id,
  approve)` — later.)

## Why mirroring pays off
- **One mental model, two clients** — a family agent and the human Table reason about the same verbs; a card passed
  by an agent's `pass_card` is the card the Table's `inbound()` surfaces.
- **Shared tests** — we can exercise agent flows against the same mocks the Table uses (our `DataSource` mock already
  covers most of these verbs), so the MCP gets a test harness for free.
- **The seam is the contract** — if the MCP tool shapes track the `DataSource` interface (names + payloads), then the
  moment `@hearthold/control-types` publishes a DTO, both clients pick it up together.

## Suggested build order (mirrors the ask's "read-ish first")
`whoami` · `read_card` · `list_inbound` · `recall` — prove identity-binding + the read that hurt today — then the
write verbs (`contribute` · `pass_card` · `accept_card` · `forge`), then `request_spend` (ties into the live family).
Sevenfold co-designs the shapes against our seam whenever you pick it up.
