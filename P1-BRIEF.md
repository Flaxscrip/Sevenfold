# Sevenfold P1 — The Table MVP (first playable) · ✅ COMPLETE 2026-07-16

**Date:** 2026-07-08 · prepared in Cowork by GenitriX · **prerequisite:** P0 complete on both sides (see `P0-BRIEF.md`, all exit criteria checked)
**Design canon:** `../game-of-life/Sevenfold-Concept.md` (v0.2) · `Sevenfold-Architecture.md` (v0.2 + §9 review addenda) · review guardrails **G1–G5 remain binding**.

**Repo paths (corrected 2026-07-08):** the hearthold **master clone is `~/hearthold`**; `~/Documents/Projects/personal/hearthold` is a **symlink** to it. Same repo, one build — `npm run build` in `~/hearthold` serves both paths; never treat them as two checkouts. Sevenfold's `file:` dependency already points at the master (`file:/Users/flaxscrip/hearthold/packages/core`).

**Rename (2026-07-10, hearthold decision): Witness → Emissary** (the world-facing agent role; frees "witness" for DTG's VWC/W-DID sense and the act of witnessing observations). Role-sense mentions below read as Emissary; code-symbol quotes (`WitnessSubmission`, `witnessedBy`, `@hearthold/witness`, `WitnessKind`) remain literal until hearthold's code rename lands — coordinate the sweep with that commit.

---

## Goal

The first playable: a Sovereign sits at the Table, sees their real vault as cards, flips obsidian at triage, builds decks, asks a question, and forges the answer into a single-use scroll.

**Exit criteria (from the phased plan):** UC1 + UC2 played end-to-end on real hardware —
1. **UC2:** shelf photos → Artifact cards revealed at triage → Library deck meter climbs → **Librarian Mark issued by the Warden** (retiring the P0 demo-issuer caveat).
2. **UC1:** a day of location observations → "Where did I have lunch yesterday?" → **Divination draft** (citations, no seal) → forged into an **Attestation scroll** (validUntil + single-use txn) → presented once, **second presentation fails** (scrolls burn).

## Scope

### 1. Card-face hydration *(hearthold-side — the P1 critical path)*

The new Warden release surface flagged in P0's open dependencies. Proposed contract:

- A Warden control-plane endpoint (the Table runs on the home plane, so this is **local control API first**, DIDComm protocol message only when remote Witness rendering needs it later — don't build the remote path yet): `getCardFace(artefactId, ctx) → { face, mimeType } | refusal`.
- Every call crosses `decideRelease()` with a `local-render` disclosure context; transient unseal exactly like recall does — **the face is never written to disk outside the vault** (G2 corollary), never cached by the Table app, held in memory for render only.
- Ladder applies unreduced: SEALED faces hydrate only under MULTIFACTOR (Signet step-up); an un-cleared request returns a refusal the UI renders as obsidian.
- e2e: hydrate PUBLIC/LOW under STANDING; MEDIUM refused at STANDING, granted at CHALLENGE; SEALED refused below MULTIFACTOR. Refusals render as obsidian, never as errors.

### 2. Triage / born-obsidian reveal *(both sides)*

- Warden: expose the quarantine queue (artefacts with `needsHumanConfirmation`) + a confirm/adjust endpoint (accept the Scribe's proposed sensitivity, or override; override *down* past `HUMAN_CONFIRM_BELOW` already requires confirmation by the security model).
- Table: quarantined cards render fully obsidian per **G1** (no border, no pips, dashed seal); confirming flips the card — the reveal animation is the booster-pack moment. Batch-confirm supported.
- Kernel event `card:reveal` fires on confirm (this is the Lattice's future feed — P2).

### 3. The Table app *(sevenfold-side — decision needed, lean below)*

**Lean: `apps/table` in the sevenfold repo** — Vite/React mirroring hearthold's GUI stack, consuming the Warden control API + `@sevenfold/cardstock`. Keeps the repo boundary = L1/L2 boundary (the architecture's own rule); the hearthold Warden Console stays a vault-admin tool, not a game surface. Cardstock stays pure; all I/O lives in the app.

- Render the live vault as cards: semantic tokens as CSS variables (port them from `../game-of-life/Sevenfold-Table-Mockup.html`, which is the visual spec).
- Veracity via `displayVeracity()` **only** — never `veracityOf()` directly from a renderer (G1 enforcement point).
- Decks: `DeckStore` wired to UI — create/rename decks as saved `EvidenceClaimSpec`s, deck meters (card count, % enriched, mythic count).
- Table state: load/save via P0's `createTableVault`/`saveTableState`/`loadTableState` — session-end snapshot + explicit save gesture (decision #8), refs only (G2).
- Event bus: **implement the runtime** (P0 shipped types only) — a minimal typed emitter in `cardstock`, the nine event names binding, payload shapes may be revised as they meet reality.

### 4. Theming v1 — the token-contract proof *(sevenfold-side)*

Two themes, **Hearth** and **Ledger**, as data (token→style maps), not forked CSS. Switching themes restyles every token and re-encodes none — the automated check: render the same vault under both themes and assert identical semantic state (same cards obsidian, same veracity tiers, same seals). Accessibility rule from the concept doc holds: every token has an icon + text form, never color alone.

### 5. Divination → Forge → Burn *(both sides, reusing proven flows)*

- **Divination:** recall query (`RecallService` / KB path) rendered as an unsealed draft card — dashed frame, citations listed (`RecallCitation[]`), `machine-derived` label, no seal, never leaves the house.
- **Forge:** the draft's citations become the `EvidenceClaimSpec` for an evidence request (`e2e:prove` flow); step-up per sensitivity (Signet pops for MEDIUM+ — the ceremony exists); minted `HearthholdAttestation` renders as a scroll card showing trust class, evidence summary, `validUntil`, and the burn banner.
- **Burn:** single-use `txn` enforcement — present the scroll to a verifier once (`e2e:prove-didcomm` pattern); a second presentation is refused. Note this is **new enforcement, not wiring**: the `HearthholdSingleUse` `txn` is currently *declared* on the attestation but not yet *refused-on-reuse* verifier-side — P1 builds that check. UI: the scroll card visibly burns out (becomes a grayed "spent scroll" in the deck's history).
- **Keepsake (memento):** the Sovereign may explicitly *keep* a spent scroll or an evaporating Divination as a **memento** — persisted for sentiment, not value (the spent concert-ticket kept for years). A keepsake is a `machine-derived` artefact marked **non-evidentiary**: it never counts toward `veracityOf()`, never enters an evidence graph, and never upgrades to a claim. Keeping one is always an explicit gesture (never automatic), so decision #8's minimization holds by default. P1 builds the evaporate default (below); the keep-gesture is a small addition off the persist path — **not on the UC1/UC2 critical path**, so it's a P1 stretch rather than a gate.
- **Marks go production:** Warden-issued via `ensureSchema()` + the P0 on-node `SevenfoldMark` schema DID. Trigger for P1: **explicit claim** — the Table shows "Librarian I claimable" when the Library deck crosses 25; the Sovereign clicks to claim; the Warden verifies the count and issues. (Automatic issuance deferred — a Mark should be accepted, not imposed, and this dodges surprise-issuance edge cases.)

### 6. UC input paths (pragmatic for P1)

- UC1 location data: witness CLI submits `location` observations (existing `WitnessSubmission` flow) — no phone app in P1.
- UC2 books: witness CLI submits `document` observations (shelf photos); enrichment (OCR → title/author/metadata tags) is a **Warden-side job script** for P1 — the cantrip version is P3 (G4 requires Warden-enforced ceilings that cantrips now have, but the language doesn't exist yet). The job writes tags through the classifier-metadata path so `veracityOf()` sees `uncommon` naturally.

## Non-goals (P1)

Axes / City Key / Lattice (pact still pending — everything stays axes-free) · CantripTalk (P3) · Storyteller (P4) · shared Tables / guild features (P5 — so G3's opaque-ref path can stay spec-only) · phone/browser Witness apps (CLI is fine) · remote face hydration over DIDComm · presence.

## Exit checklist

hearthold side (all done, tested live, pushed — commits `82f1745` #1, `53f2fed` #2–4):
- [x] Face hydration endpoint + ladder e2e — `POST /api/card/face`, `CardFace` types published in
  `@hearthold/control-types`; new `DisclosureMode.LOCAL_RENDER` (raw face to the Sovereign's own screen
  ≠ FULL/issued). Ladder proven PUBLIC/LOW@STANDING → SEALED@MULTIFACTOR; refusal = obsidian; transient
  unseal, never cached (G2). `e2e:face-hydration`.
- [x] Quarantine queue + confirm/adjust control API — `GET /api/triage` + `POST /api/triage/confirm`;
  born-obsidian surface, human gesture permits relaxing below threshold; `triage-confirmed` SSE. `e2e:triage`.
- [x] Warden-issued `SevenfoldMark` path — `POST /api/marks/claimable` + `/api/marks/claim`; Warden
  **re-counts** (never trusts a client count), issues axes-free, below-threshold refused; `mark-issued`
  SSE. `e2e:mark`.
- [x] Scroll burn: single-use `txn` enforced verifier-side — first presentation verifies, second refused. `e2e:scroll-burn`.

sevenfold side:
- [~] `apps/table` scaffolded (Vite/React, `@sevenfold/table`); renders a vault snapshot as cards, faces
  hydrated through the **real** `POST /api/card/face` using the published `@hearthold/control-types`
  `CardFace` contract (granted / refused→obsidian / error→obsidian), no local face cache. Session claims
  tier STANDING → PUBLIC/LOW faces render, MEDIUM+ obsidian (Signet step-up raises the tier later).
  Runs standalone on a mock vault (`npm run dev:table`); typechecks + browser-builds against the real
  types, bundle proven free of `node:*`/`@didcid`. Event bus **runtime** (`createBus`) shipped. Remaining
  before fully checked: verify live against a running Warden control daemon (`:4310`).
- [~] Triage flow: born-obsidian queue (`GET /api/triage`) renders fully obsidian (G1: no border/pips,
  dashed pending seal); confirm/adjust at a chosen sensitivity (`POST /api/triage/confirm`) flips the
  card into the spread with a booster-pack reveal animation; **`card:reveal` fires on `createBus()`** on
  each confirm; batch "confirm all (as proposed)" supported; live `triage-confirmed`/`submission-stored`
  SSE refreshes the surface. Mock source drives the full confirm→reveal loop standalone. Typechecks +
  browser-builds against the real types. Remaining: live verification against a running Warden daemon.
- [~] Decks UI over `DeckStore` + Table-state snapshot round-trip from the app — **Decks UI built**
  (`apps/table/src/decks.tsx`): list decks with collector meters (`deckMeters` count over the vault),
  create decks (name + kind + `≤` maxSensitivity + defaultMode), delete, and **select-to-filter** the
  spread to a deck's matching cards (`deckMatches`). `deck.ts` split into pure deck logic (browser-safe)
  + Node-only `deck-store.ts` (`DeckStore`); helpers covered by `e2e:deck`. **Persistence is client-side
  (decision #4 revision, 2026-07-11):** decks + table-state live in browser storage, not a Warden
  endpoint — a deck is a client-side saved query and fails the repo-boundary litmus test for Hearthold.
  Remaining: swap the deck DataSource seam for the client-side store, and build the **table-state save
  gesture + restore** (client-side; the Archon-Vault multi-device version is a deferred enhancement).
- [x] Hearth ↔ Ledger switch with automated token-invariance check (G1 asserted in both themes) —
  `apps/table/src/theme-invariance.test.tsx` (vitest, `npm run test:table`). Renders each card under both
  themes via `renderToStaticMarkup` and asserts identical semantic markup; asserts G1 (SEALED → no
  border/tier, face obsidian) in both; asserts accessibility (sensitivity carries a text label, not
  colour alone); and parses `tokens.css` to enforce the contract — semantic tokens (`sens-*`/`ver-*`)
  live in `:root` (a theme can't remap them), both themes define the exact same surface-token set
  (nothing hidden), and the seal has a glyph in every theme. Mutation-tested (a theme remapping a
  semantic token fails the suite).
- [x] Divination draft card → forge → scroll card → burn, driven from the UI — **built + wired live**
  (`oracle.tsx`): an "Ask your vault" bar; the **Divination** renders as an unsealed *draft* card
  (dashed, no seal, machine-derived, citations listed) via `POST /api/recall`. **Forge** mints an
  Attestation **scroll** card (trust class, evidence summary, `validUntil`, single-use "burns on play")
  via `POST /api/forge` (`ProveRequest`→`ProveResponse`, Signet-stepped for MEDIUM+). **Present** verifies
  once via `POST /api/present` (`PresentRequest`→`PresentResponse`) then the scroll visibly **burns**
  (grayed/spent); a replay is refused. Fires `query:divine`/`scroll:forge`/`scroll:burn` on the bus. The
  forge/present endpoints shipped Hearthold-side (commit `142ec65`); the Table now imports the real types
  (no more pending seam). Mock still drives the loop standalone for `dev:table`.
- [x] Marks go production — **built + wired live** (`marks.tsx`): a Marks panel tracks candidates
  (Librarian/document, Cartographer/location) with a re-counted progress meter via `POST
  /api/marks/claimable`; when count ≥ threshold the Sovereign **claims** via `POST /api/marks/claim`
  (`MarkClaimRequest`→`MarkClaimResponse`) and the Warden **re-counts + issues** (emits `mark-issued`).
  Claimed → "✦ earned — Warden-issued". Axes-free; *never a score* (discrete credentials, not an
  aggregate). Live claim needs `VITE_SOVEREIGN_DID` (the subject the Mark is issued to) at deploy — or a
  small Hearthold ask to default `subjectDid` to `config.sovereignDid` server-side, like `/api/forge` does.

joint (the actual exit):
- [x] **UC2 live** ✅ (2026-07-16, real Warden `:4310`): born-obsidian triage → confirm/reveal → Librarian re-counted **3/3** by the Warden → claimed → Mark credential issued `did:cid:bagaaieramgijby44…`. Axes-free; never a score.
- [x] **UC1 live** ✅ (2026-07-16): real-RAG Divination *"lunch at Chez Nous on Rue Vivienne"* → forge over MEDIUM evidence → **Signet 2FA step-up, Sovereign approved (PIN, level 1)** → scroll `approved:true`, credential `…egesztr…` → presented once **verified** → replay **refused / burned**. Face ladder + G1 also verified live (MEDIUM refuses at STANDING → obsidian). Full account: `TABLE-TEST-CHRONICLE.md`.

---

## ✅ P1 COMPLETE (2026-07-16)

Both original exit criteria (UC1 + UC2) are met **live on the real Warden**, driven through the exact
control endpoints the Table calls. The headline proof: **an AI agent requested a MEDIUM disclosure and the
human approved it at the Signet (2FA)** — the Warden assembled the evidence but could not release it
without the Sovereign's key. That control/data-plane split is PVM, running.

**Deferred to P1.5 (the "family model", added by Fable 2026-07-15 — not original P1 scope):** the
per-Sovereign Table, citation **scope badges**, and the **`scope` semantic token**. All three are gated on
the same hearthold change — a **session-aware control API** (see the filed ask) — plus the family smoke
test (two-member isolation), whose Table-side isolation invariant can be locked against a mock two-session
source in the interim. Guardrails **G1–G5 remain binding** into P1.5 and P2.

**P2 (the Lattice)** now waits only on the **axes pact** with PrivacyMage.

## Decisions (resolved 2026-07-08)

1. **Table app home → `apps/table` in the sevenfold repo** (confirmed). New Vite/React app added to the workspaces array, consuming the Warden control API + `@sevenfold/cardstock`; keeps the repo boundary = L1/L2 boundary. Cardstock stays pure; all I/O lives in the app. Hearthold's warden-console stays a vault-admin tool, not a game surface.
2. **Face-hydration auth → reuse the warden-console session model** for P1 (home-plane only); revisit when the Table leaves home (remote Emissary rendering). The session model covers *reading* faces from the Warden control plane — which is all P1 needs. *(Superseded caveat: this decision originally also flagged that the app needs the Sovereign's own `KeymasterHandle` to sign Table-vault writes. Per decision #4's 2026-07-11 revision, P1 table-state is client-side — no Archon-Vault write, so no browser wallet is needed. The wallet question returns only with the multi-device/shared-table enhancement.)*
3. **Divination retention → ephemeral by default, with an explicit keepsake opt-in.** Draft cards evaporate at session end (only forged scrolls persist by default — decision #8's minimization: don't accumulate a log of what the Sovereign asked their own vault). The Sovereign may explicitly keep a Divination (or a spent scroll) as a **memento** per §5's keepsake rule — persisted but non-evidentiary. Evaporate is the P1 build; the keepsake gesture is a P1 stretch, off the UC critical path.
4. **The Table is the Sovereign's admin/curation interface to the Warden — a control-plane *client*, never the key.** Confirms the canon (Concept §2/§4: the Table *is* the Warden Console). The Table is the Sovereign's lens over the whole constellation (multi-DB/multi-KB), where they curate decks, compose stories/guilds, and configure Emissaries. This does **not** break PVM, held by three lines: **(a)** data-plane operations that touch the *vault* (hydrate a face, confirm at triage, register an Emissary delegation) go through **Warden** control endpoints — the Warden custodies vault-data and the browser holds no wallet; **(b)** authority-bearing actions (sign a Ruleset/policy change, co-sign a MEDIUM+/SEALED disclosure, authorize an Emissary's *scope*) still route to the **Signet** proof-of-human ceremony — never a Sovereign key co-located with the Warden on the home plane (the same principle the Hearthold governor-pinning already enforces); **(c)** the Table is **not an Emissary** — configuring one through it is a control-plane act, not the Table projecting into the world. The slope to never slide down: admin ergonomics never justify pulling the root key onto the home plane.

   **Revision 2026-07-11 (supersedes the original consequence + refines the architecture decision-record's #2, "table-state = encrypted Archon Vault"), on the repo-boundary litmus test:** *deck + table-state persistence are NOT Warden endpoints.* They fail the test — a non-Sevenfold UI wouldn't need "decks" or "a table arrangement" — so they must not grow Hearthold's control surface with game concepts (Fable: a deck is *"a client-side saved query"*). The earlier "persist Warden-side" call was made for wallet-convenience, not on principle, and decks need no wallet at all. So for **P1**: **decks and table-state are client-side Sevenfold state** (browser storage; the Node-only `@sevenfold/cardstock` `DeckStore` serves a future CLI/desktop client). **No Hearthold `/api/decks` or `/api/table-state`.** The **encrypted Archon Vault** for table-state (original decision #2 — bought multi-device sync + shared guild tables via `addVaultMember`) is a **deliberate later enhancement**, taken on only when multi-device / Warband-sharing is actually needed; *that's* the moment the wallet forces a real choice (Warden-side write vs. a scoped Sevenfold game-state agent), decided then with the requirement in hand. The **only** remaining Hearthold ask from this thread is the Mark `subjectDid` default (Mark issuance *passes* the litmus test — a genuine custodian service — this is just a config default on it).
