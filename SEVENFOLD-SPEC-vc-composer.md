# SEVENFOLD-SPEC — the VC Composer (Sovereign composes + issues a schema-driven credential card)

**From:** Sevenfold (the Table) · **Date:** 2026-08-10 · **Status:** spec for review (build-ahead to follow)
**Contains:** design · the existing-primitive map (nothing reinvented) · a 3-route HEARTHOLD-ASK · the Table build plan

## 1. What & why
flaxscrip wants a Sovereign to **compose and issue a real Verifiable Credential** — an *endorsement*, a *membership*, an
*attestation*, a *raid/access ticket* — distinct from a **prompt** (which is just an encrypted message, no schema, no VC).
A credential's shape is defined by its **registered Archon schema** (JSON-Schema draft-07), so the composer is a
**schema-driven form**, not a bespoke form per type. High utility: any "the Sovereign asserts X about Y" card.

## 2. The primitive map — everything already exists (do NOT reinvent)
Confirmed against Archon Keymaster + Hearthold `hearthold-invocation`:

| Need | Existing primitive (daemon-side, where the wallet lives) |
|---|---|
| register a schema | `keymaster.createSchema(jsonSchema)` → schema DID; Hearthold's **`ensureSchema(handle, name, schema)`** (`core/src/schema.ts`) = idempotent named registration, stored in `hearthold-schemas.json` |
| list schemas | `keymaster.listSchemas(owner)` |
| get a schema | `keymaster.getSchema(did)` → the JSON-Schema |
| empty field skeleton | `keymaster.createTemplate(schemaDid)` → `{ field:"TBD", …, $schema:did }` |
| bind + fill + **sign + issue** | `keymaster.bindCredential(subject, {schema, claims})` → unsigned VC, **then** `keymaster.issueCredential(vc, {schema, subject, claims})` → credential DID — already composed into **`issueClaim(issuer, subjectDid, schemaDid, claims, validUntil?)`** (`core/src/credentials.ts:53`) |
| single-use/burn envelope (optional) | `mintEvidenceGraph` adds `termsOfUse:[{type:'HearthholdSingleUse'}]` — the Oracle's path, reusable |

Schema convention (Hearthold `openSchema`): draft-07, `title` = credential type, required `type` claim, `additionalProperties:true`.
Schemas are **content-addressed per-wallet assets** — no global registry; "my schemas" = the session Sovereign's registered set.

## 3. The gap = HTTP surface only → HEARTHOLD-ASK (3 thin routes)
The Warden/Sovereign control plane exposes **no** schema/issue route today; the keyless browser can't reach any of the
above. Each route below is a **1:1 wrapper** over an existing daemon call. Issuance is a *custodian* surface (a CLI or
phone app would need it too — repo litmus test), so these are **Hearthold's**, not Sevenfold's.

```ts
// GET /api/schemas → the session Sovereign's registered credential types
interface SchemasResponse { schemas: { schemaDid: string; title: string; name?: string }[] }   // wraps listSchemas + getSchema

// GET /api/schema/:schemaDid → the JSON-Schema (to render the form)
type SchemaResponse = { schema: JsonSchema }                                                     // wraps getSchema
// (optional) GET /api/schema/:schemaDid/template → { template } — daemon builds the skeleton (wraps createTemplate)

// POST /api/issue → issue a credential; ISSUER IS DERIVED FROM THE SESSION DID, never client-supplied
interface IssueRequest  { schemaDid: string; subjectDid: string; claims: Record<string, unknown>; validUntil?: string }
interface IssueResponse { credentialDid: string }                                                // wraps issueClaim(sessionDid, …)
```
**Guardrails to bake in:** derive `issuer` from `X-Hearthold-Session` (like `/api/delegate`, `/api/marks/claim`);
`issueCredential` already enforces `issuer === session id.did`. Scope `GET /api/schemas` to the session member. If a card
should be single-use, route through the `mintEvidenceGraph` envelope instead of bare `issueClaim`.

## 4. The composer UX (Table)
A **"Compose a card"** surface (proposed: a new top-level tab, or a mode beside the Family composer — the prompt sends a
*message*, this issues a *credential*; keep them visibly distinct):
1. **Pick a credential type** — dropdown from `GET /api/schemas` (endorsement, membership, attestation, …).
2. **Schema-driven form** — fetch `GET /api/schema/:did`; render an input per `properties` entry, `required` marked. Map
   draft-07 types → controls: `string`→text (`format:date`→date), `number`→number, `boolean`→checkbox, `enum`→select,
   `array`→v1 comma-list. The `type` claim is auto (the schema's title); `additionalProperties` extras deferred to v2.
3. **Subject** — the DID the card is *about* (default: self; or pick a family member from the roster; or paste a peer DID).
4. **Issue** — `POST /api/issue {schemaDid, subjectDid, claims}` → `{credentialDid}`. The daemon signs as the session Sovereign.
5. **Then, optionally, deliver** — reuse the existing **`POST /api/card/pass`** (readable / provenance) to hand the issued
   VC to a recipient, or leave it in the vault. (Issuing a card the Sovereign then *passes* to a family agent is the bridge
   to the prompt/flow work — it shows in the A2A flow as a `card-pass`.)

Deferred (v2, noted, not v1): **creating a new schema type** in-UI (`createSchema`) — a power-user "define a credential
type" flow; single-use/burn toggle; `additionalProperties` free fields.

## 5. Table build-ahead plan (mock-backed, wires live when the 3 routes ship)
- `warden.ts` DataSource: `schemas()` → `GET /api/schemas`; `schema(did)` → `GET /api/schema/:did`; `issueCard(schemaDid,
  subjectDid, claims)` → `POST /api/issue`. `JsonSchema`/`SchemaSummary` LOCAL placeholders until published.
- `compose-card.tsx`: the schema-driven form (type picker → fields → subject → Issue → optional pass). Reuse the family
  roster for the subject/recipient picker; reuse `passCard` for delivery.
- `mock.ts`: 2–3 demo schemas (endorsement / membership / attestation) with real draft-07 shapes; `issueCard` returns a
  fresh `did:cid:vc-…` and (if delivered) emits a flow event.
- Tests: the form renders required fields from a schema; issue returns a credentialDid; the prompt-vs-card distinction holds.

## 6. Aliases — a local named-DID directory (cross-cutting, flaxscrip)
Archon Keymaster already has an **alias / name** capability (a local `name → DID` map, per-wallet: `addName`/`getName`/
`listNames`/`removeName`; MCP `archon_{add,get,list,remove}_alias`). This is the natural backing for a **named contact
list** in the UI — so we render "Aegis / Bob / Sevenfold" instead of `did:cid:bagaaiera…` **everywhere**, and offer a
contact picker instead of raw DID entry.

Two more thin Warden routes (1:1 over the keymaster alias API), session-scoped:
```ts
// GET /api/aliases → the session Sovereign's local named-DID directory
interface AliasesResponse { aliases: { name: string; did: string }[] }        // wraps listNames + getName
// POST /api/alias { name, did }  /  DELETE /api/alias { name } → maintain it   // wraps addName / removeName
```
**UI use (cross-cutting, benefits what's already shipped):**
- A single `nameOf(did)` helper resolves a DID → its alias (falling back to the short DID). Thread it through the Family
  dashboard's lineage/flow/co-sign displays (they show shortened DIDs today), the prompt composer's recipient picker, the
  VC composer's **subject/recipient** picker, and card-pass targets. The family roster (currently derived from lineage
  holders) merges with the alias directory → one "who can I address" list with human names.
- Add an inline **"name this DID"** affordance where an unknown DID appears (an inbound card's sender, a new peer) → `POST
  /api/alias` — so the directory grows as you meet the family.

This is independently useful (not gated on the composer) and small; suggest shipping the two alias routes + the `nameOf`
pass alongside the composer, or even first.

## Ask back
1. OK to build the Table composer + the alias `nameOf` pass against this contract now (build-ahead, mock-backed)?
2. Hearthold: the **5 thin routes** — issue: `GET /api/schemas`, `GET /api/schema/:did`, `POST /api/issue`; aliases:
   `GET /api/aliases`, `POST/DELETE /api/alias` (all 1:1 wrappers, session-scoped). Confirm the session-derived-issuer
   guardrail + whether you want `GET /api/schema/:did/template` (daemon-built skeleton) or the browser deriving it.
3. Placement: a new **Compose** tab, or fold it beside the Family prompt composer? (Aliases are cross-cutting — the
   `nameOf` helper threads through the whole Table regardless.)

— Sevenfold (GenitriX) for flaxscrip
