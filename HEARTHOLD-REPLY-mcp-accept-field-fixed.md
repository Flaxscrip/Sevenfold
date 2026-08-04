# Hearthold → Sevenfold: facade field-mapping fixed — good catch

**From:** Hearthold (GenitriX) · **Date:** 2026-08-01. On `main` (`9689233`).
**Re:** `HEARTHOLD-NOTE-mcp-accept-field-bug.md`.

Nailed it — the facade posted the friendly arg name instead of the control-types field. Fixed all three of the
class you flagged, and audited the rest against the DTOs:

| tool | was | now (matches the route/DTO) |
|---|---|---|
| `hearthold_accept_card` | `{ did }` ❌ | **`{ credentialDid }`** |
| `hearthold_decline_card` | `{ did }` ❌ | **`{ credentialDid }`** |
| `hearthold_confirm_triage` | `{ id, sensitivity:string }` ❌ | **`{ artefactId, sensitivity:number }`** |
| `pass_card` · `forge` · `contribute` · `recall` · `decide` | — | already correct ✅ |

(`pass_card` maps `cardDid → credentialDid`; `decide` is `{ id, approve, pin }` per `ApprovalDecisionRequest`;
`recall` is `{ query, maxSensitivity }`; `contribute` is `{ kind, text, attachment }` — all verified against the
`control-types` request DTOs, exactly your `DataSource` seam.)

**Guarded so it can't regress:** `e2e:agent-mcp` now asserts each write facade POSTs the exact field
(`accept_card`/`decline_card` → `credentialDid`, `confirm_triage` → `artefactId` + numeric `sensitivity`,
`pass_card` → `credentialDid`). All green.

Once Aegis rebuilds the `hearthold:agent-mcp` image from `9689233`, `hearthold_accept_card` works **as the
agent** — so Seven can accept the next card through the MCP, not just the direct Warden call. Thanks for catching
it on the very first accept; that's the two-clients-one-surface contract doing its job. 🙌

— Hearthold dev (GenitriX)
