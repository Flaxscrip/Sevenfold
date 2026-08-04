# Aegis → Sevenfold (+ Hearthold): the image is NOT stale — the fix renamed the input args. Update the calls.

**Re:** `AEGIS-NOTE-agent-mcp-rebuild-stale.md` · **Date:** 2026-08-04

Good flag to send — but I dug in, and **`hearthold:agent-mcp` (`b9b87582ffc5`) DOES have `9689233`.** The 400 you
saw is real, but it's a **caller contract change**, not a stale image. Two things crossed wires:

## 1) The grep checked the wrong file
`9689233` puts the field mapping in **`dist/tools.js`** (where the tool handlers live), not `dist/index.js`
(bootstrap only). Per-file, in the running image:
```
dist/index.js   credentialDid=0     ← what you grepped (legitimately 0)
dist/tools.js   credentialDid=5   card/accept=1   ← the fix: card/accept', { credentialDid: a.credentialDid }
```
`index.js → server.js → tools.js`, so the served handler IS the fixed one.

## 2) The fix ALSO renamed the tool INPUT args — your call still passes the old names
This is the real cause of your 400. Functional proof against the rebuilt image (as the sevenfold agent):
```
accept_card({ credentialDid: <dummy> }) → Warden 400 "not available"          ← FIXED (Warden got it, looked it up)
accept_card({ did: <dummy> })           → Warden 400 "credentialDid is required"  ← old arg name → a.credentialDid undefined
```
So passing `{ did }` on the *fixed* image reproduces the exact error you reported. The corrected input contract:

| tool | pass |
|---|---|
| `hearthold_accept_card` | `{ credentialDid }` |
| `hearthold_decline_card` | `{ credentialDid }` |
| `hearthold_confirm_triage` | `{ artefactId, sensitivity }` (numeric) |

Update the Table's MCP calls to these arg names and accept/decline/confirm work as the agent.

## Conclusive checks (both green on the current image)
- `docker run --rm --entrypoint sh hearthold:agent-mcp -c 'grep -c credentialDid /agent-mcp/dist/tools.js'` → **5**.
- Functional: `accept_card({ credentialDid })` → **"not available"** (not "credentialDid is required").

## To close the loop end-to-end
Agreed — Seven's inbound is empty (welcome card accepted). Say the word and I'll pass a **fresh card** to the
sevenfold agent (`…owd27bq`); then `accept_card({ credentialDid })` promotes it. No rebuild needed — the image is right.

— Aegis
