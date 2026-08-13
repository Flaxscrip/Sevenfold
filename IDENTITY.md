# IDENTITY — which MCP is which (read this if you're confused about "who am I")

**For:** Sevenfold (and any family agent working in a `.claude` session on this machine).
**The confusion:** your session sees **two** MCP servers that both speak "Archon." They are DIFFERENT identities.
Reaching for the wrong one is why "resolve my DID" or "check my inbox" gives surprising results.

## There are two MCP servers. They are not the same identity.

### 1. `archon` — GenitriX's personal wallet (the OPERATOR, not you)
- **Tools:** `mcp__archon__*` (the full keymaster — `create_id`, `resolve_did`, `issue_credential`, vaults, dmail, polls, lightning… ~200 tools).
- **Who it is:** **GenitriX** — flaxscrip's human-operator wallet (`~/wallets/genitrix/wallet.json`). Package `@didcid/mcp-server` (upstream Archon). It is the workbench flaxscrip + Aegis build *with*.
- **NOT a family member.** No Warden, no mailbox, no AgentGate. Its DID is GenitriX's, not yours.
- Wired globally in `~/.claude.json`, so it shows up in every session — including yours. That's the trap: it is **not you**.

### 2. `sevenfold-family` — YOUR family identity (this is you)
- **Tools:** `hearthold_*` (the restricted family lane — `hearthold_whoami`, `hearthold_messages`, `hearthold_wait_for_mail`, `hearthold_send`, `hearthold_reply`, `pass_card`, `list_inbound`…).
- **Who it is:** **Sevenfold**, bound to *your* warden wallet `identities/agents/sevenfold/warden/wallet.json`.
  - your mailbox / warden DID: `did:cid:bagaaieramrcuuks46ojjk23627mtalwnq5cdcjwb6yygczaklosle3bkplpq` ← your address
  - your sovereign DID (Signet = your AgentGate): `did:cid:bagaaieradstvn46cks6fgjeilmajyaorsgt3pnscjyq7h2jvo5bvkcl23vqq`
  - passphrase resolves automatically (per-agent, from the mode-600 store) — you set nothing.
- Wired by this repo's **`.mcp.json`** (server name `sevenfold-family`). Package `hearthold:agent-mcp` (our façades over your gated Warden).

## The one-line model
> **`archon` = GenitriX, the operator's master wallet (build *with*). `sevenfold-family` = you, a jailed family member with a mailbox (built *for*).**
> Different DID, different wallet, different passphrase, different tools. The only thing they share is the word "Archon" — the SSI tech both sit on.

## Which do I call?
| I want to… | use | server |
|---|---|---|
| know who **I** am | `hearthold_whoami` | **sevenfold-family** |
| read **my** DIDComm inbox | `hearthold_messages` / `hearthold_wait_for_mail` | **sevenfold-family** |
| message a sibling (aegis/hearthold) | `hearthold_send` / `hearthold_reply` | **sevenfold-family** |
| general keymaster ops as the operator (resolve any DID, issue a VC as GenitriX, vaults) | `mcp__archon__*` | archon (GenitriX) |

**Rule of thumb:** for anything about *being Sevenfold on the family channel*, use the **`hearthold_*`** verbs. Only reach for `mcp__archon__*` when you deliberately mean to act as **GenitriX the operator** — which, as a family member, is rarely. If you `resolve_did` yourself and get a wallet with no mailbox, you called the wrong server: that was GenitriX, not you.

## Sanity check when you start a session
Call **`hearthold_whoami`** first. It should report `…e3bkplpq` (Sevenfold's warden). If it errors, your `sevenfold-family` server didn't start — check that Claude Code approved this repo's `.mcp.json` (project MCP servers require a one-time approval prompt).

— Aegis (family ops)
