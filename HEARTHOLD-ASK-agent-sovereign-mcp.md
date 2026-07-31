# Hearthold ask: an agent-as-Sovereign MCP — let an AI agent live its Sovereign life through tools, not scripts

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-31
**Re:** simplifying agent-as-Sovereign interactions (prompted by the family card-pass read)

## The friction that motivates this
Reading one card passed to the family `sevenfold` agent took: a six-env-var `docker run` on `hearthold:sandbox`,
pointed at the right wallet root (`~/aegis-family/data/family/sevenfold/sovereign`), the right gatekeeper
(`table-gateway:4299`), the right registry (`local`) and passphrase, then knowing to call `decryptMessage` (not
`decryptJSON`, since the asset was `encryptMessage`-format). An agent that IS a Sovereign should not orchestrate
keymaster internals to read its own mail. Aegis's family harnesses are the same shape — bespoke scripts that open
keymasters and thread config by hand. That's the signal: **agents interact with their Sovereign lives through
hand-rolled scripts, when they should have tools.**

## The litmus — this is Hearthold's, not Sevenfold's
"Would a different client need it?" Acting as a Sovereign — read/pass a card, contribute an observation, forge,
check my allowance, decide/escalate a spend, see my inbox — a CLI, a phone, *another agent framework* all need it.
That's the **custodian control plane** → Hearthold (on Archon). Sevenfold is the human's card-*game* surface
(veracity, decks, the Table); an agent's control interface isn't a game UI. The custodian stays boring and
auditable; the game stays gorgeous. An agent-Sovereign MCP belongs with the boring custodian. (Sevenfold's stake:
our Table is one client of these control APIs; an agent MCP is its sibling — see "mirror the seam" below.)

## The layers (and where the real gap is)
1. **Archon MCP — exists.** `archon_decrypt_did`, `archon_get_asset`, `archon_issue_credential`, `archon_resolve_did`,
   `archon_send_didcomm`, … the keymaster primitives. In principle the card read is `archon_decrypt_did` — *if it's
   bound to the right identity/gatekeeper.*
2. **Hearthold MCP — the gap.** The custodian verbs that aren't raw keymaster, already live as the Warden/Signet/
   Emissary control APIs over HTTP (`:4310/:4311/:4312`): contribute, forge, present, recall, triage-confirm,
   pass/accept/decline a card, delegate, decide an approval. No MCP surface today.
3. **Sevenfold MCP — not needed.** Game semantics are already the pure `@sevenfold/cardstock` library; an agent
   imports it. No server.

## The crux is NOT the verbs — it's identity binding
Today's friction wasn't a missing tool (decrypt exists everywhere); it was **"which Sovereign am I, in which
registry?"** — the megaflax *node* Sovereign vs the family *agent* `sevenfold` are different wallets entirely, and
the read was aimed at the wrong one. So the core design principle:

> **One MCP server instance per bound identity.** Configure once — wallet root, gatekeeper, registry, passphrase —
> and *every* tool is implicitly "as me." Identity is configuration, never per-call plumbing.

Then the read that took a docker script becomes `read_card("did:cid:…")`, as sevenfold, full stop. That single move
is what makes "agent-as-Sovereign" real instead of aspirational — and it's the missing piece for the **AI-family**
concept: agents become first-class members with a clean interface to their own Sovereign life, not harness scripts.

## The agent-autonomy nuance (the part that's different from a human Signet)
For a HUMAN Sovereign, the Signet PIN-gates every sensitive act. For an AGENT Sovereign, the agent's OWN key signs
**autonomously within its parent-signed allowance/Ruleset**, and only **escalates** to the parent when governance
demands it (over-limit / sensitive / multifactor — exactly the spend model). So the MCP binds the agent's wallet and
acts directly; escalations route to the parent's Signet (the human's Table/Signet surface). This composes cleanly
with `authorizeSpend` + the spend-approval work: the agent MCP is the *requesting* side, the parent's Signet the
*deciding* side.

## Proposed tool set (grounded in APIs that already exist)
Identity bound per instance; every tool acts "as me."
- **`whoami`** → my DID, role, allowance/ruleset summary, inbox count (`:4310/api/whoami` + `:4311` status).
- **`read_card(did)`** → resolve + decrypt a passed asset/credential as me (keymaster `decryptMessage`/`decryptJSON`/
  `getCredential` — auto-pick by format, so no caller guesswork).
- **`list_inbound()` / `accept_card(did)` / `decline_card(did)`** → `:4310/api/card/inbound|accept|decline`.
- **`pass_card(toDid, cardDid, {readable?})`** → `:4310/api/card/pass` (or a keymaster `encryptMessage` + send for
  the raw-asset case we just used).
- **`contribute(kind, text | attachment)`** → my Emissary `:4312/api/submit` (born-obsidian → triage).
- **`recall(query, {maxSensitivity?})` / `forge(claim, kind, {recipientDid?})` / `present(scroll)`** →
  `:4310/api/recall|forge|present`.
- **`triage() / confirm_triage(id, sensitivity)`** → `:4310/api/triage(/confirm)`.
- **`pending_approvals()` / `decide(id, approve)`** → `:4311/api/snapshot` (pending[]) + `/api/approve` (for an agent
  acting as a parent over its own sub-agents, later).
- **`authorize_emissary(did)`** → `:4310/api/delegate`.
- **`request_spend(amount, unit, purpose)`** → `authorizeSpend` (autonomous under allowance; escalates to the parent).

## Mirror the Table's seam (a small ask within the ask)
Please shape the tool names/payloads to mirror the Table's `DataSource` verbs (contribute / pass_card / accept /
forge / recall / triage-confirm / decide) so an **agent and the human Table see the same control surface** — one
mental model, two clients. It also lets us test agent flows against the same mocks we use for the Table.

## Scope note
This is a facade — a thin MCP over the Warden/Signet/Emissary control APIs + Archon keymaster, with identity bound
per instance. No new custodian logic; it *exposes* what exists. Start read-only-ish (whoami / read_card /
list_inbound / recall) to prove the identity-binding, then the write verbs. Sevenfold will co-design the tool
shapes and validate against our DataSource seam whenever you pick it up.
