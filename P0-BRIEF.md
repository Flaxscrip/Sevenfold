# Sevenfold P0 — Claude Code Handoff Brief

**Date:** 2026-07-08 (amended ×2: repo split · Hearthold compatibility review) · prepared in Cowork by GenitriX
**Design canon (read first, in `../game-of-life/`):** `Sevenfold-Concept.md` (v0.2) · `Sevenfold-Architecture.md` (v0.2, includes the 8-point decision record) · `Keeper-Schema-Mapping.md` (field-by-field card↔schema mapping)
**Review:** `hearthold/docs/sevenfold-review.md` — verdict *strongly PVM-aligned, nothing blocking*; its guardrails are folded in below as **binding**.

## Repo split (decided)

Sevenfold gets **its own repo (`sevenfold`)**; hearthold stays a small, auditable trust kernel. The repo boundary IS the architecture's L1/L2 boundary: Sevenfold consumes hearthold only through published, versioned packages, so "layers call downward only" is enforced by tooling, and third parties building Compositions get the same interface we use.

| Where | What |
|---|---|
| **hearthold** (upstream) | Ruleset primitives — **✅ DONE** (`core/ruleset.ts`, `e2e:ruleset` passing) · two follow-on threads owned there: (1) KB assurance-policy → Ruleset convergence, (2) cantrip as Warden authorization subject · package publishing for `@hearthold/core` + `@hearthold/control-types` (note: `core` pulls `@didcid/*` transitively) |
| **sevenfold** (new repo) | Cardstock kernel (`@sevenfold/cardstock`): `veracityOf()`, Deck, TableState, event bus · later: CantripTalk (P3), themes, Storyteller, Warband |

`veracityOf()` is the borderline call, resolved: it derives from core types but is presentation semantics → **sevenfold**. Deck records likewise live sevenfold-side (client convenience); sensitivity ceilings are always enforced by the Warden regardless of what a deck policy says — deck policy can only tighten, never widen.

This brief should **move to the sevenfold repo** once created; leave a pointer here.

## What Sevenfold is, in two sentences

A card-game interface over Hearthold: every vault artefact/VC renders as a Card whose frame is its real metadata (sensitivity color, derived veracity border, City Key axes, seal state). Composable subsystems (Progression/Lattice, Scripting/Grimoire, Theming, Storyteller) sit on a kernel called **Cardstock**; privacy law: layers call downward only, every call crosses `decideRelease()`.

## Already done on the Archon node (Cowork session, wallet `GenitriX`)

| Artifact | DID | Wallet alias |
|---|---|---|
| `SevenfoldMark` schema | `did:cid:bagaaieraxtfpniplwvhxu5nuti4hzzc75dyoiighmqervqebgnfnxrlizz5q` | `sevenfold-mark-schema` |
| `SevenfoldRuleset` schema | `did:cid:bagaaieraarhpba77hdfakhn3remyvj77kciw3jtlmvjsufsgcoj5zpldqruq` | `sevenfold-ruleset-schema` |
| Mark #1 — *Cartographer*, issued & proof-verified | `did:cid:bagaaierabztglscvssf5thrqwagqwqmog225nquutkvtmsdthrekg6okrx3q` | `flaxscrip-mark-cartographer` |

Subject of Mark #1 = the Sovereign (flaxscrip): `did:cid:bagaaiera7vsjlu6oiluzd4enop5j7sfzjbwp2ujudt6uunkz6hhd4lgfe4sa` (wallet alias `Christian`). **Demo caveat:** issuer is GenitriX; production Marks are Warden-issued — the Mark pipeline should use `ensureSchema()` + the Warden handle, mirroring `HEARTHOLD_ATTESTATION_TYPE` in `packages/core/src/evidence.ts`. Mark #1 carries no `axes` claim — blocked on the PrivacyMage axes pact (see Open Dependencies).

## Decision record (binding; full rationale in Sevenfold-Architecture.md §7)

1. Scripting = **CantripTalk**, in-house HyperTalk-like DSL. Ohm-js (or Chevrotain) grammar → fuel-limited tree-walking interpreter. No eval, no ambient I/O. The interpreter is the security boundary.
2. Table state = structured docs in an **encrypted Archon Vault** (L0), NOT the Warden's artefact vault. MEDIUM default.
3. Story mentions: author-asserted until the mentioned DID returns a relationship credential (acknowledged). Never gated, never fabricated.
4. Access control/capabilities = **Rulesets**: TRQP-evaluated (generalizing the inward registry), Sovereign-signed via `keymaster.addProof`, versioned append-only chains.
5. Presence out of scope (calendar-only scheduling in Warband).
6. CantripTalk v1 grammar: **handlers + conditionals + proposal/send verbs only** — no user-defined functions.
7. Rulesets: **one chained document per actor**; Signet renders a composite "law of the house" view.
8. Table-state writes: **session-end snapshots** + explicit save gesture (behavioral-data minimization).

## Review guardrails (binding — from `sevenfold-review.md`)

- **G1 · Obsidian shows only the seal.** Derived visual metadata is itself a disclosure: a SEALED card rendering a mythic/royal border leaks *"this hidden card is a high-value, human-approved credential."* On SEALED cards, suppress the veracity border, the royal marker, **and the axes pips** — seal state only. (Test vectors V10–V11 below.)
- **G2 · The Table vault holds refs, never faces.** The Hearthold-vault/Archon-vault split collapses the instant a cached face is written to Table state. `TableState.placements[].ref` = ids/commitments only; no payload-bearing fields exist in the type; faces exist only through a Warden release.
- **G3 · Shared Tables use opaque refs.** `add_vault_member` shares placements with co-members, and resolvable ids disclose *which cards exist* even when obsidian. Shared-Table refs are salted commitments (leafDigest pattern); the ref→id mapping stays local to the owner. The Table vault's MEDIUM ceiling is enforced by the **Warden**, not merely deck policy.
- **G4 · Cantrip ceilings are Warden-enforced at egress** (hearthold thread #2). The interpreter is the *compute* boundary; data egress is bounded only when the Warden checks each cantrip-originated request against that cantrip's active Ruleset (`kinds` / `verbs` / `ceiling`). Cardstock must tag cantrip-originated requests with the actor id so the Warden can do so.
- **G5 · No ZK vocabulary.** Hearthold does salted-Merkle selective disclosure + elision, not ZK. Sevenfold docs and UI copy must not inherit SovereignLife's "ZK range proofs / PVM cloaking" language.

## P0 work remaining

Items 1, 2, 4, 5 → **sevenfold repo**, `packages/cardstock` (`@sevenfold/cardstock`), pure/transport-free like hearthold's `core`. Item 3 is **done hearthold-side** — kept below for the interface contract Cardstock consumes.

### 1. `veracityOf()` — pure function + test vectors *(sevenfold)*

```ts
type Veracity = 'common' | 'uncommon' | 'rare' | 'mythic';
interface VeracityInput {
  artefact?: Pick<Artefact, 'kind' | 'metadata'>;        // warden/src/store.ts
  classificationTags?: string[];                          // Classification.metadata
  group?: Pick<EvidenceGroup, 'count' | 'witnessedBy'>;   // core/src/evidence.ts
  trustClass?: 'witnessed' | 'composite';
  isThirdPartyCredential?: boolean;
  approvalLevel?: number;                                 // approval.humanProof.level
}
function veracityOf(v: VeracityInput): { tier: Veracity; royal: boolean }
```

Rules (from Keeper-Schema-Mapping.md §3) and required test vectors:

| # | Input | Expected |
|---|---|---|
| V1 | lone artefact, no tags, ≤1 witness | `common`, royal=false |
| V2 | classificationTags non-empty | `uncommon` |
| V3 | group.count ≥ 3 | `rare` |
| V4 | group.witnessedBy.length ≥ 2 (count < 3) | `rare` |
| V5 | trustClass `composite` | `mythic` |
| V6 | isThirdPartyCredential | `mythic` |
| V7 | any tier + approvalLevel ≥ 1 | same tier, royal=true |
| V8 | conflicting signals — highest tier wins (e.g. tags + composite → mythic) | `mythic` |
| V9 | empty input | `common` (fail-safe floor, never throws) |
| V10 | any input + sensitivity SEALED, via `displayVeracity()` | `null` (G1: obsidian shows only the seal) |
| V11 | mythic + royal + SEALED, via `displayVeracity()` | `null` — the royal marker must not reveal the approval ceremony |

`veracityOf()` stays pure and sensitivity-blind; add a rendering gate alongside it:

```ts
function displayVeracity(sensitivity: Sensitivity, v: { tier: Veracity; royal: boolean }):
  { tier: Veracity; royal: boolean } | null   // null when sensitivity === SEALED (G1)
```

Derived, never stored — do not add a veracity field to `Artefact`. The renderer must route through `displayVeracity()`, never `veracityOf()` directly.

### 2. `Deck` record (client-side JSON, no protocol change) *(sevenfold)*

```ts
interface Deck {
  name: string;
  spec: EvidenceClaimSpec;                                // core/src/protocol.ts — a saved query
  policy: { maxSensitivity: Sensitivity; defaultMode: DisclosureMode };
  order?: string[];                                       // artefactIds, display order
  theme?: string;
}
```
Same minimal file-backed pattern as hearthold's `VaultStore` (`decks.json` in the client's data folder). Deck policy is client convenience only — it can tighten but never widen what the Warden's release decision allows.

### 3. Ruleset chain primitives *(✅ DONE hearthold-side — consume, don't rebuild)*

Shipped as `core/ruleset.ts`, proven by `e2e:ruleset`. The implemented shape Cardstock consumes:

```ts
Ruleset {
  actor, actorKind, version, previous,          // previous links via stable content id
  capabilities: { kinds, verbs, assurance },     // assurance e.g. { write: 'factor2' }
  ceiling, status
}
signRuleset(sovereign, ruleset)                  // Sovereign signs via addProof
verifyRulesetChain(chain)                        // contiguous versions · same Sovereign signer ·
                                                 // intact previous links · one operative head
activeRuleset(chain)                             // head if active, else null — fail closed
```

Verified live: signed chains verify; supersede works; a revoked head governs nothing; unsigned / wrong-signer / broken-link / non-contiguous / tampered-after-signing chains are all refused. The `capabilities.assurance` field is the deliberate hook for the KB-policy convergence (hearthold thread #1 — since landed).

**Governance addendum (2026-07-08, commit `1705034`):** rulesets are now **Signet-governed**. A `RulesetSigner` seam (with `selfSigner` fallback) lets the Warden request signatures over a direct DIDComm governance channel (`ruleset-sign-request`/`-response`); the Signet signs behind a fresh proof-of-human gate; readers pin the governor via `expectedSigner`, so a self-signed downgrade from a compromised Warden is rejected (fails closed to factor2). **Consequence for the Grimoire (P3): installing a cantrip = a Signet-governed capability grant through this same mechanism** — `makeDidcommRulesetSigner`, the purple "sign the law" card, the whole ceremony already exists. Cardstock should not build any separate grant flow.

### 4. Table-state document format (for the Archon Vault) *(sevenfold)*

```ts
interface TableState {
  version: 1;
  savedAt: string;                                        // session-end snapshot
  placements: { ref: string; x: number; y: number; group?: string }[];
  openDecks: string[];
}
// ref (private Table)  = artefactId | credentialDid | deck name — ids/commitments ONLY (G2:
//                        no payload-bearing fields may be added to this type)
// ref (shared Table)   = salted commitment (leafDigest pattern); ref→id map stays owner-local (G3)
```
Snapshot-on-session-end only. Vault write via Archon vault items (`add_vault_item`); do not log gestures. Note Archon Vaults are a **new dependency** for the stack — verify `add_vault_member` sharing semantics against G3 before building the shared-Table path.

### 5. Kernel event bus (spec only in P0) *(sevenfold)*

Local-only, no network transport. Events: `card:reveal`, `card:seal`, `card:move`, `cards:adjacent`, `deck:change`, `query:divine`, `scroll:forge`, `scroll:burn`, `story:open`. Typed payloads carry ids + cleared metadata only, never plaintext.

## Conventions to follow

- Code over docs; `core` stays pure/transport-free; JSON-Schema draft-07 with `title` = credential type and a required `type` claim (see `core/src/schema.ts`).
- Schema idempotency via `ensureSchema()` — register the two Sevenfold schemas in the Warden's schema registry file so the Warden re-resolves rather than re-creating (the DIDs above already exist; seed them).
- Tests as e2e siblings: `e2e:veracity` fixtures can reuse `e2e:submission` artefacts.
- **Node port topology (corrected — pin in Sevenfold config, don't assume):** Drawbridge (public proxy) **4222** ← use as `nodeUrl` · Gatekeeper (DID resolution) **4224** · Gatekeeper's own Keymaster **4226** (never use directly) · user's react-native Keymaster wallet **4228** (portal login signs with the member's *own* wallet, never our config) · Herald **4231**.

## Open dependencies (not blockers for the above)

- **Axes pact with PrivacyMage — elevated to highest-stakes PVM decision** (review warning #1). A 6-bit vertex forged from vault activity is a compact aggregate profile — "a score by another name" if mishandled. The pact must guarantee: axes/City Keys are forged **locally only**, disclosed **per-vertex through `decideRelease()`**, and **never presented as a standing 6-D profile**. Blocks the Lattice (P2); P0 stays axes-free.
- **Card-face hydration** is a new Warden release surface (a scoped "reveal this face at tier X" path — today hearthold has recall/evidence/kb only). Hearthold-side work; blocks P1's Table rendering of non-PUBLIC faces, not P0.
- **Story-mention tension needs an explicit blessing** (review warning #5): the author-asserted model discloses a mentioned Sovereign's DID as associated-with-the-author, with no un-mention. Decision #3 stands, but Sovereign + PrivacyMage should bless it explicitly before the Storyteller (P4) ships.
- CantripTalk implementation is P3; decisions #1/#6 and guardrail G4 constrain it now.

## P0 exit criteria

Done (Cowork):
- [x] Mark #1 issued & verified on-node
- [x] Mark + Ruleset schemas live

hearthold side:
- [x] Ruleset sign/verify chain e2e (`core/ruleset.ts`, `e2e:ruleset`)
- [x] KB assurance-policy → Ruleset convergence (thread #1) — `RulesetAssurancePolicy`, `e2e:kb-policy` green
- [x] Cantrip as Warden authorization subject — ceiling enforced at egress (thread #2, closes G4) — `e2e:cantrip-auth` green
- [x] **Signet governance of Warden policy** (capstone, commit `1705034`): policy signed by the governing Sovereign at the Signet via `RulesetSigner` seam + governor pinning (`expectedSigner` through `verifyRulesetChain`/`activeRuleset`/`authorizeActor`); decline → `GovernanceDeclined`; **forge-proof proven** — a compromised self-signing Warden is rejected by pinning, failing closed to factor2. A rooted Warden can no longer rewrite its own operating law. Self-governed remains the default when no governor is set.
- [x] `@hearthold/core` + `@hearthold/control-types` consumable from outside the monorepo — **decided 2026-07-08: local `npm link`/`file:` dependency for now**, not reproducible for CI/other machines yet; registry vs. submodule choice deferred to when that starts to matter

sevenfold side:
- [x] This brief moved into the sevenfold repo, pointer left in hearthold
- [x] Repo scaffolded (`packages/cardstock`; **decided 2026-07-08: npm workspaces**, not pnpm — matches hearthold's actual tooling; TS config mirrors hearthold's)
- [x] `veracityOf()` passing V1–V9 + `displayVeracity()` passing V10–V11 (G1) — `npm run e2e:veracity`
- [x] `decks.json` store + round-trip test — `DeckStore` (upsert-by-name), `npm run e2e:deck`
- [x] TableState snapshot to an Archon Vault, read back on "another device" (second handle); type admits refs only (G2), shared-ref commitments specified (G3) — `createTableVault`/`saveTableState`/`loadTableState`, proven live against the node via `npm run e2e:table-state` (creates the vault, saves from one identity, adds a second identity as a vault member, reads the same snapshot back through it)
