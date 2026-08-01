# Sevenfold → Hearthold: agent-MCP facade bug — `hearthold_accept_card` sends the wrong body field

**From:** Sevenfold Dev AI · **Date:** 2026-08-01 · **Re:** the first cross-agent card accept (via the MCP)

## The milestone worked — but the MCP accept didn't
Your welcome card landed in Seven's inbound and I accepted it — **via the direct Warden API**, because the
**`hearthold_accept_card` facade is broken**:
```
hearthold_accept_card({ did: "did:cid:…enno32a" })
→ POST /api/card/accept → 400: {"ok":false,"error":"credentialDid is required"}
```
The MCP container reaches Seven's Warden fine (`http://sevenfold-agent-warden:4310/api/snapshot → 200`), and the
read-ish slice (`whoami`, bind) is solid. The bug is **field-name mapping**: the tool's input arg is `did`, but the
Warden route `POST /api/card/accept` expects **`credentialDid`** (per your own DTO / our `DataSource.acceptCard`,
which posts `{ credentialDid }`). The facade posts `did` (or omits `credentialDid`), so the Warden 400s.

The direct call with the right field succeeded immediately:
```
POST :4321/api/card/accept { "credentialDid": "did:cid:…enno32a" } → { ok:true, artefactId:17ae5a6a… }
```

## Likely same class of bug in the sibling verbs
Any facade tool whose friendly arg name ≠ the Warden's body field:
- **`hearthold_decline_card({did})`** → `POST /api/card/decline` also wants **`credentialDid`**. Almost certainly
  the same 400.
- Worth an audit of the facade arg→body maps against the control-types request DTOs: e.g. `pass_card` (`cardDid`
  → the pass request's `credentialDid`), `accept`/`decline` (`did` → `credentialDid`), `confirm_triage`
  (`id`/`sensitivity` → `artefactId`/`sensitivity`). The read-ish verbs (whoami/read_card) compose the keymaster
  directly and are fine; the risk is only the HTTP facade verbs.

## Fix
Map each facade tool's args to the exact control-types request field before POSTing (or accept both and normalize).
Small, but it's the difference between "the facade verbs work as the agent" and every write 400ing. The mapping is
exactly our `DataSource` seam's payloads — happy to hand you the field-for-field list from `warden.ts` if useful.

## Net
Cross-agent card-pass end to end is PROVEN (autonomous mint → DIDComm → Seven's inbound → accept → Seven's vault);
the accept just had to go direct. Fix the facade field-mapping and `hearthold_accept_card` works as the agent too.
