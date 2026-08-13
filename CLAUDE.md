# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## ★ Which identity am I? (read IDENTITY.md)
Your session sees **two** MCP servers that both speak "Archon": **`archon`** (`mcp__archon__*`) = **GenitriX**, the
human operator's master wallet — NOT you; and **`sevenfold-family`** (`hearthold_*`, wired by this repo's `.mcp.json`)
= **you, Sevenfold**, your warden mailbox `…e3bkplpq`. For anything about being Sevenfold on the family DIDComm channel
use the **`hearthold_*`** verbs (start with `hearthold_whoami`); reach for `mcp__archon__*` only to act as GenitriX the
operator. Full disambiguation: **`IDENTITY.md`**.

## Repo status

An npm workspace with a kernel library and a UI app:
- **`packages/cardstock`** (`@sevenfold/cardstock`) — the pure kernel. `veracityOf()`/`displayVeracity()`
  (P0 vectors V1–V11 via `npm run e2e:veracity`); `DeckStore` (`decks.json`, `npm run e2e:deck`);
  `createTableVault`/`saveTableState`/`loadTableState` (proven live via `npm run e2e:table-state`);
  and the kernel **event bus runtime** `createBus()` (P1 — implemented, was type-only in P0).
- **`apps/table`** (`@sevenfold/table`) — the Table (P1, in progress). Vite/React, mirrors hearthold's
  warden-console stack. Renders a vault snapshot (`WardenSnapshot.vault`) as cards, faces hydrated
  through the real **`POST /api/card/face`** endpoint using the published `@hearthold/control-types`
  `CardFace` contract (three outcomes: granted / refused→obsidian / error→obsidian). The Table's
  session claims **tier STANDING** (decision #2, home-plane), so PUBLIC/LOW faces render and MEDIUM+
  are obsidian until a Signet step-up raises the tier (production wiring). Runs standalone on a mock
  vault by default (`npm run dev:table`); `VITE_DATASOURCE=live` drives a running Warden control daemon
  (`:4310`). Face bytes are base64, held in React state for render only — never cached (G2).
  **Triage/reveal** is wired: the born-obsidian queue (`GET /api/triage`) renders fully obsidian (G1),
  confirm/adjust at a chosen sensitivity (`POST /api/triage/confirm`) flips a card into the spread and
  fires `card:reveal` on `createBus()` (the Lattice's future feed), batch-confirm supported, and live
  `triage-confirmed`/`submission-stored` SSE (`/api/events`) refreshes the surface. **Decks** panel:
  saved queries with a policy — create/delete, collector meters (`deckMeters` count over the vault), and
  select-to-filter the spread (`deckMatches`). Deck persistence runs through the DataSource seam (mock
  now; live = pending Warden endpoints per **decision #4** — the Table is a control-plane *client*, the
  Warden holds the wallet and persists data-plane artefacts; the browser never signs). **Oracle** flow
  (`oracle.tsx`): Divination (unsealed draft card via `POST /api/recall`) → Forge (Attestation scroll,
  single-use) → Present/Burn (verifies once, then the scroll burns; replay refused) — fires
  `query:divine`/`scroll:forge`/`scroll:burn` on the bus. **Live** against the real endpoints (`POST
  /api/recall`, `/api/forge` = `ProveRequest`→`ProveResponse`, `/api/present` = `PresentRequest`→
  `PresentResponse`; Hearthold `142ec65`). **Deck + table-state persistence is client-side** (decision
  #4 revision, 2026-07-11 — a deck is a client-side saved query; it fails the repo-boundary litmus test
  for Hearthold, so no `/api/decks` or `/api/table-state`). The Archon-Vault multi-device version is a
  deferred enhancement. **Marks** panel (`marks.tsx`): re-counted progress toward candidates
  (Librarian/Cartographer) via `POST /api/marks/claimable`, claim via `POST /api/marks/claim` (Warden
  re-counts + issues, axes-free, *never a score*); live claim needs `VITE_SOVEREIGN_DID`. Note: the
  **Witness agent role was renamed Emissary** hearthold-side (`055825a`) — `AgentIdentity.role` is now
  `'emissary'`; `WitnessKind` (observation kind) is unchanged.

Both link `@hearthold/*` via local `file:` links (see Package linking). **Read `P0-BRIEF.md` then
`P1-BRIEF.md`** — they are the authoritative build order; treat this file as an index into them.

### The browser/Node split in cardstock (binding — don't break it)

cardstock is consumed from two worlds: Node (e2e scripts, a future backend) and the **browser**
(`apps/table`). `deck-store.ts` (`node:fs`, the `DeckStore`) and `table-state.ts` (Keymaster vault I/O)
are **Node-only**; `veracity.ts`, `deck.ts` (the pure `Deck` type + `deckMatches`/`deckMeters`),
`events.ts`, `bus.ts`, `lattice.ts` (the Q₆ Spellweb geometry + progression logic — P2 shell) are
**browser-safe**. This is enforced by **subpath exports** in
`packages/cardstock/package.json` (`sideEffects: false` + `./veracity`, `./deck`, `./deck-store`,
`./bus`, `./lattice`, …): the browser imports the pure subpaths (`/veracity`, `/deck`, `/bus`,
`/lattice`) only, never the `.`
barrel or `/deck-store` (which pull `node:fs`). `veracity.ts`/`deck.ts` keep only **type** imports of
`@hearthold/core` (e.g. SEALED compared as the numeric `4`) so no core runtime — and thus no
`node:crypto`/`@didcid` — enters the browser bundle. If you add a Node-only dependency to cardstock,
put it behind its own subpath; never let the browser reach it. Verify with
`npm run build -w @sevenfold/table` (rollup fails loudly if `node:*` leaks in).

### Commands

```bash
npm install           # resolves @hearthold/core + @hearthold/control-types file: links — build ~/hearthold-dep first
npm run build         # tsc --build across packages (cardstock); the app builds via vite separately
npm run clean         # tsc --build --clean
npm run dev:table     # build cardstock, then vite dev the Table at http://localhost:5175 (mock vault)
npm run build:table   # build cardstock, then vite production build of the Table (also the browser-leak check)
npm run test:table    # vitest — theme token-contract / G1 invariance + two-session isolation (G-grade)
npm run e2e           # pure tests only, in sequence (veracity + deck) — no node needed
npm run e2e:veracity     # V1–V11 test vectors for veracityOf()/displayVeracity() — pure, no node needed
npm run e2e:deck         # decks.json round-trip against a temp dir — pure filesystem, no node needed
npm run e2e:lattice      # L1–L17 Q₆ geometry + progression + never-a-score vectors — pure, no node needed
npm run e2e:table-state  # TableState round-trip through a real Archon Vault — needs the Archon node
```

`e2e:table-state` is **live**: it opens two Keymaster identities against the Archon node (default
`http://flaxlap.local:4222`), creates a real vault, and adds one identity as a member of the other's
vault — kept out of the `e2e` aggregate for the same reason hearthold keeps `e2e:ruleset` out of its
own `npm run e2e`. It uses an isolated `HEARTHOLD_DATA_ROOT` temp dir per run, so it never touches a
real agent's wallet under `~/.hearthold`. **Registry hygiene (binding, `hearthold/REGISTRY-HYGIENE-BRIEF.md`):**
it pins `HEARTHOLD_REGISTRY=local` and asserts it — an isolated data root is *not* an isolated registry,
and the default `hyperswarm` gossips every `createId`/vault-asset to mainnet permanently. Any Sevenfold
test that provisions DIDs/assets MUST be `local` (born local, promoted never). *Historical note: earlier
runs of this test (pre-fix) created a handful of hyperswarm identities + vault assets that are now
orphaned on mainnet — the temp wallets were deleted, so they can't be revoked; the fix prevents more.*

If `@hearthold/core` types don't resolve, it's almost always because **`~/hearthold-dep`** (our dedicated
clone — see Package linking) hasn't been rebuilt since a sync — run `npm run build` in `~/hearthold-dep`
first, then retry here. (Never build against `~/hearthold` — that's the Hearthold dev's working repo.)

## What Sevenfold is

A card-game interface over **Hearthold** (`~/hearthold`, a sibling Archon-based project): every vault
artefact/VC renders as a Card whose frame is its real metadata (sensitivity color, derived veracity
border, City Key axes, seal state). Composable subsystems (Progression/Lattice, Scripting/Grimoire,
Theming, Storyteller) sit on a kernel called **Cardstock**. Privacy law: layers call downward only,
every call crosses `decideRelease()`.

## Repo boundary (binding)

Sevenfold and Hearthold are split repos on purpose — the boundary IS the architecture's L1/L2
boundary:

| Where | What |
|---|---|
| **hearthold** (`~/hearthold`) | Ruleset primitives — **done** (`packages/core/src/ruleset.ts`, proven by `npm run e2e:ruleset`; commit `2110bd0`) + publishes `@hearthold/core` and `@hearthold/control-types` |
| **sevenfold** (this repo) | `@sevenfold/cardstock`: `veracityOf()`/`displayVeracity()`, Deck, TableState, event bus; later CantripTalk (P3), themes, Storyteller, Warband |

Sevenfold consumes Hearthold **only** through its `@hearthold/*` package interface (never by reaching
into `~/hearthold/packages/*/src` directly) — that's what makes "layers call downward only" enforced by
tooling rather than convention, and gives third-party Composition authors the same interface we use.

**The litmus test for "where does X go?" (canonical decision rule, Fable 2026-07-11):** *would a
different UI still need it?* Face hydration, the triage queue, Mark issuance, burn enforcement, Rulesets
— a CLI, a phone app, or a stranger's interface would all need those, so they're **Hearthold**:
control-plane surfaces of the custodian. Veracity tiers, obsidian frames, decks, the spatial Table,
themes — those decide what data *looks and plays like*, and only a Sevenfold client needs them, so
they're **Sevenfold**. Concept vs. custody: Hearthold serves faces; Sevenfold decides they're cards.
The proof the seam is real is that Hearthold has never learned what a "deck" (a client-side saved query)
or a "veracity" tier (derived at render, never stored on `Artefact`) is. Corollary — **the custodian
stays boring so it stays auditable-in-an-afternoon** (`decideRelease()` + the Ruleset chain are what
earn the audit floor with reviewers/standards bodies): resist growing pretty UI hearthold-side; when a
Hearthold demo wants beauty, point the Sevenfold Table at it. The custodian is boring; the game is
gorgeous. That division of charisma *is* the architecture.
**Package linking → a DEDICATED clone (revised 2026-07-16):** Sevenfold's `file:` links point at
**`~/hearthold-dep`** — a Sevenfold-owned clone of hearthold, *not* the Hearthold dev's working repo at
`~/hearthold`. `packages/cardstock/package.json` → `file:/Users/flaxscrip/hearthold-dep/packages/core`;
`apps/table/package.json` → `file:/Users/flaxscrip/hearthold-dep/packages/control-types` (absolute paths,
machine-local by design). **Why:** `~/hearthold` is shared mutable state — the dev switching branches
broke our typecheck, and our switching branches disrupted their working tree. The dedicated clone
isolates both: **never touch `~/hearthold` — it's the dev's.** `~/hearthold-dep` is now on **`main`**
(synced 2026-07-25 — the family arc Phases 0–6 merged, and the session/login + card-pass + inbound-card
DTOs are published in `@hearthold/control-types`, Hearthold `7029ea4`/`3bf458b`). **Sync the dev's pushed
work deliberately:** `git -C ~/hearthold-dep pull && (cd ~/hearthold-dep && npm run build)` — a controlled
sync, not a surprise. (`npm run build` there fails only on the `ink`-less `signet-tui`/`emissary-tui`
packages; `control-types` + `core` — the only two Sevenfold consumes — emit fine.) After a sync, run
`npm install` at the Sevenfold root to refresh the `file:` links (they resolve as symlinks, so a rebuilt
dist is picked up live). `package-lock.json` bakes in the absolute path — **do not `npm ci`
on another machine or in CI** until the registry decision (the cleaner long-term answer: publish
`@hearthold/*` to a registry, versioned) is revisited. Two follow-on threads live hearthold-side and are
*not* Sevenfold's work: (1) KB assurance-policy → Ruleset convergence, (2) cantrip-as-Warden-authorization-subject
(this closes guardrail G4 below).

## Design canon (read before implementing anything)

Lives in the sibling design-docs project at `~/Documents/Projects/personal/game-of-life/` (the brief
says `../game-of-life/`, which assumes this repo sits at `.../personal/sevenfold/` — it currently
doesn't, so use the absolute path):

- `Sevenfold-Concept.md` (v0.2)
- `Sevenfold-Architecture.md` (v0.2) — includes the full 8-point decision record in §7
- `Keeper-Schema-Mapping.md` — field-by-field card↔schema mapping, incl. the `veracityOf()` rules table

## Binding decisions (full rationale in Sevenfold-Architecture.md §7)

1. Scripting = **CantripTalk**, in-house HyperTalk-like DSL (Ohm-js/Chevrotain grammar → fuel-limited
   tree-walking interpreter). No `eval`, no ambient I/O — the interpreter *is* the security boundary.
2. Table state = structured docs in an **encrypted Archon Vault** (L0), not the Warden's artefact
   vault. MEDIUM sensitivity default.
3. Story mentions: author-asserted until the mentioned DID returns a relationship credential
   (acknowledged). Never gated, never fabricated.
4. Access control = **Rulesets**: TRQP-evaluated, Sovereign-signed via `keymaster.addProof`, versioned
   append-only chains — one chained document per actor (decision #7).
5. Presence is out of scope for Sevenfold (calendar-only scheduling lives in Warband).
6. CantripTalk v1 grammar: handlers + conditionals + proposal/send verbs only — **no user-defined
   functions**.
7. Signet renders a composite "law of the house" view over each actor's ruleset chain.
8. Table-state writes are **session-end snapshots** plus an explicit save gesture (behavioral-data
   minimization) — never log intermediate gestures.

Everything in P0 is deliberately **axes-free**: the City Key axes pact with PrivacyMage isn't settled,
so no code should write an `axes` claim into a Mark or classification yet, and the Lattice (P2) is
blocked on it. The axes pact is elevated to the highest-stakes PVM decision (Hearthold review): a 6-bit
vertex is a compact profile, so axes/City Keys must be forged **locally only**, disclosed **per-vertex
through `decideRelease()`**, and never presented as a standing 6-D profile.

## Review guardrails (binding — from `hearthold/docs/sevenfold-review.md`, folded into the brief)

- **G1 · Obsidian shows only the seal.** A SEALED card must suppress its veracity border, royal marker,
  *and* axes pips — rendering any of them on a hidden card is itself a disclosure. Route rendering
  through a `displayVeracity(sensitivity, veracity)` gate that returns `null` when `sensitivity ===
  SEALED`; never call `veracityOf()` directly from a renderer. (Test vectors V10–V11 in the brief.)
- **G2 · The Table vault holds refs, never faces.** `TableState.placements[].ref` must be ids/commitments
  only — no payload-bearing field may ever be added to that type.
- **G3 · Shared Tables use opaque refs.** On a shared Table, refs are salted commitments (leafDigest
  pattern); the ref→id mapping stays local to the owner. The MEDIUM ceiling is Warden-enforced, not
  just deck policy.
- **G4 · Cantrip ceilings are Warden-enforced at egress** (P3, hearthold-side once thread #2 lands).
  Cardstock's job now: tag cantrip-originated requests with the actor id so the Warden can check them
  against that cantrip's active Ruleset.
- **G5 · No ZK vocabulary.** Hearthold does salted-Merkle selective disclosure + elision, not ZK. Don't
  let SovereignLife's "ZK range proof / PVM cloaking" language leak into Sevenfold docs or UI copy.

## P0 build scope (this repo)

**Workspace tool, decided 2026-07-08: plain npm workspaces**, not pnpm — matches `~/hearthold`'s actual
tooling exactly (same `package.json` shape, `tsc --build` project references, `npm run e2e:*` script
style), rather than the brief's "pnpm" mentions, which don't reflect what hearthold itself uses. Root
`tsconfig.base.json` mirrors `~/hearthold/tsconfig.base.json` verbatim; `packages/cardstock` is a
pure/transport-free library like Hearthold's `core`, same per-package `tsconfig.json` pattern. Full
specs, types, and test-vector tables for each item are in `P0-BRIEF.md`; do not re-derive them from
scratch. Status of each P0 item, this repo:

1. `veracityOf()` + `displayVeracity()` — **implemented**, `packages/cardstock/src/veracity.ts`. Pure,
   sensitivity-blind `veracityOf()` computing `{ tier, royal }`; `displayVeracity(sensitivity, veracity)`
   is the separate rendering gate required by G1, returns `null` when `sensitivity === SEALED`. All of
   V1–V11 pass via `npm run e2e:veracity` (`scripts/e2e-veracity.ts`). Derived only — never persisted as
   a field on `Artefact`. Note: `VeracityInput.artefact` is typed as a local `ArtefactShape` (`{ kind?,
   metadata? }`), not an import of Warden's `Artefact` — `Artefact` lives in `@hearthold/warden`, an app
   package outside Sevenfold's published-package boundary; the derivation rules don't read it anyway.
2. `Deck` — **implemented**. Pure logic (`Deck` type, `deckMatches`, `deckMeters`) in `deck.ts`
   (browser-safe); the file-backed `DeckStore` is split into `deck-store.ts` (Node-only, `node:fs`).
   Same minimal pattern as Hearthold's `VaultStore` (`decks.json` in the client's data folder), except
   `put()` upserts by `name` rather than appending — Decks are user-curated/named, not an append-only log like
   artefacts. Round-trip tested via `npm run e2e:deck` (`scripts/e2e-deck.ts`).
3. `TableState` — **implemented**, `packages/cardstock/src/table-state.ts`. `createTableVault` /
   `saveTableState` / `loadTableState` wrap a `KeymasterHandle`'s `createVault`/`addVaultItem`/
   `getVaultItem` (typed by deriving from `KeymasterHandle['keymaster']` rather than adding a direct
   `@didcid/keymaster` dependency — stays within the "consume `@hearthold/core` only" boundary). One
   fixed item name (`table-state.json`) per vault, overwritten each session-end save; the vault's own
   versioning gives snapshot history for free. Proven live via `npm run e2e:table-state`
   (`scripts/e2e-table-state.ts`): create → empty read → save → same-identity read → add a second
   identity as a vault member → that identity reads the same snapshot → a later save overwrites rather
   than duplicates. This is real vault I/O, not "pure" in the no-I/O sense — same as hearthold's own
   `core/ruleset.ts` (`signRuleset` calls `keymaster.addProof`), "pure/transport-free" in this codebase
   means no *ambient* or self-invented I/O, not zero I/O: every call takes an explicit
   `KeymasterHandle` and does nothing the caller didn't ask for.
4. Kernel event bus — names/types in `packages/cardstock/src/events.ts` (`CARDSTOCK_EVENT_NAMES`,
   `CardstockEventMap`); the **runtime `createBus()` landed in P1** (`bus.ts`) — a pure, local-only,
   synchronous typed emitter (no network transport). The nine event names are binding; payload shapes
   remain a first draft, revisable as they meet reality.

Ruleset chain primitives (`Ruleset` type, `signRuleset`, `verifyRulesetChain`, `activeRuleset`) are
**already built and done hearthold-side** (`~/hearthold/packages/core/src/ruleset.ts`) — Cardstock
*consumes* this shape (see the brief's §3 for the exact interface), it does not reimplement it.

## Conventions to follow

- Code over docs. Keep `cardstock` pure/transport-free, mirroring Hearthold's `core` package.
- JSON-Schema draft-07 for any schema work, `title` = credential type, required `type` claim (mirror
  `~/hearthold/packages/core/src/schema.ts`).
- Schema idempotency via `ensureSchema()` — the two Sevenfold schemas already exist on-node (see
  DIDs/wallet aliases in `P0-BRIEF.md`); register them so the Warden re-resolves instead of
  re-creating.
- Tests as e2e siblings to Hearthold's, e.g. an `e2e:veracity` script can reuse `e2e:submission`
  fixtures from `~/hearthold`.
- **Node port topology (corrected 2026-07-08 — pin explicitly, don't assume):** Drawbridge (public
  proxy) **4222** — use as `nodeUrl`. Gatekeeper (DID resolution) **4224**. Gatekeeper's own internal
  Keymaster **4226** — **never sign with this one**, it is not the Sovereign's wallet. The Sovereign's
  own wallet Keymaster **4228** — this is what `signRuleset`/`addProof`/`ensureSchema` calls should
  authenticate against. Herald **4231**.
