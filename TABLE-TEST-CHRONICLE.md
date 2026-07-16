# Sevenfold — Table Test Chronicle (in progress)

**Companion to `TABLE-TEST-BRIEF.md` (Fable, 2026-07-15).** Filed honestly, house style — mirages named.
Live UC exits are **pending a local Warden on `:4310`** (still provisioning at time of writing); the
delta-absorption, hygiene fix, and hearthold ask-list below are done and don't need it.

---

## Preflight — ✅ green against the 14-commit hearthold delta

Rebuilt `~/hearthold` (HEAD `32969ae`) and re-verified Sevenfold against the new `@hearthold/*`:

- `npm run e2e` (veracity V1–V11, deck round-trip + query helpers) — pass
- `npm run typecheck -w @sevenfold/table` — clean
- `npm run build -w @sevenfold/table` — clean; **bundle free of `node:*`/`@didcid`** (browser boundary intact)
- `npm run test:table` (theme token-contract / G1 invariance, 6 tests) — pass
- `npm run dev:table` (mock) — renders; client-side decks + table-state persist across reload

Nothing in the delta broke a shape the Table consumes.

## Delta absorption (brief §1)

- **1d — no code symbol rename.** Grepped: `WitnessKind` is still `export type WitnessKind = 'event' | …`
  and `witnessedBy`/`WitnessSubmission` remain literal in `@hearthold/core`. Only the *agent role* was
  renamed (witness→emissary). Per the P1-BRIEF header rule, code-symbol quotes **stay literal** — no
  symbol sweep this pass.
- **1e — registry hygiene, FIXED (+ an honest debt).** `e2e:table-state` created identities *and* a
  vault asset on the default `hyperswarm` registry (unpinned) — it now pins `HEARTHOLD_REGISTRY=local`
  and asserts it (`local` flows through `openKeymaster`'s `defaultRegistry`, governing both `createId`
  and `createAsset`). **Debt named:** earlier live runs of this test (pre-fix, across prior sessions)
  put a handful of `hyperswarm` agent DIDs + vault assets on mainnet; the temp wallets were `rm`'d, so
  they're orphaned and unrevocable by us. Small relative to the ~800-DID incident, but we added to the
  count. The fix prevents more; disposal of orphans depends on macterra's pruning decision (per the
  hygiene brief).
- **1a — the family model needs three shapes the Table doesn't have yet** (see ask-list). The Table
  survives the delta because none of its consumed shapes *changed*; the family features need shapes
  *added*.
- **1b/1c** — noted: test against the **local** `:4310` Warden (home-plane); deterministic evidence
  salts available for fixture assertions (won't rely on them in production paths).

## Hearthold ask-list (the family model's control-plane needs)

Filed for hearthold to work in parallel with Warden provisioning. All are *additive* to
`@hearthold/control-types`; none blocks the mock Table.

1. **Session Sovereign DID exposure** *(highest priority — 1a load-bearing).* The control plane computes
   visible sets from the authenticated session DID but does **not** expose it to the Table (`WardenStatus`
   carries only the *Warden's* `identity`). Add the session subject — `WardenStatus.sessionDid` (or a
   `GET /api/whoami`). This is what makes the Table a per-Sovereign view and retires the
   `VITE_SOVEREIGN_DID` deploy-time hack.
2. **`scope` on `VaultItem`** — `'shared' | 'private'` (partition origin), so the card-frame **`scope`
   token** can bind. Without it the token has no data.
3. **`scope` on `RecallCitationView`** — same partition tag on each citation, so a Divination draft's
   citation list can show **private-vs-shared badges** (match the portal's citation-scope semantics).
4. **Marks `subjectDid` default** *(still outstanding from the trimmed handoff)* — default `/api/marks/claim`
   `subjectDid` to the session/config Sovereign (mirror `/api/forge`, `control.ts:204`). With ask #1 this
   drops `VITE_SOVEREIGN_DID` entirely.

## Proposed `scope` token semantics — *for Fable's countersign*

Fable owns the semantics; I own the implementation. Proposing so it's ready to land the moment asks #2/#3
publish `scope`:

- **Token:** `scope` — a card-frame token beside sensitivity / veracity, encoding *partition origin*.
- **Values:** `private` (the Sovereign's own partition) · `shared` (the space/family-shared partition).
- **Accessibility (binding):** icon **and** text, never colour alone. Proposal — `private`: a solid/closed
  glyph + label "private"; `shared`: an open/linked glyph + label "shared".
- **Colour:** a distinct hue that does **not** reuse any sensitivity or veracity value (those axes must
  stay independently readable). Defined in `:root`; both themes restyle it; **never** remap or hide.
- **Discipline:** extend `tokens.css` + the theme-invariance test's semantic-token set + mutation test,
  exactly as sensitivity/veracity are locked. Flag as a **P1.5 token-contract addition** in the canon note.
- **Contribute path:** if the Table ever writes to a KB, `scope` defaults `private`; shared requires a
  deliberate toggle (mirror the portal). Never auto-promote.

## Live exits — ⏳ pending the local Warden (`:4310` down at time of writing)

- [ ] **UC2 live:** documents → triage reveal (G1) → Librarian claimable → claimed, Warden re-counts + issues → "✦ earned" (with the issued Mark DID)
- [ ] **UC1 live:** locations → lunch Divination (citations; *scope badges once ask #3 lands*) → forge → present once → replay refused, scroll burns
- [ ] **Family smoke (new):** two member Sovereigns on one spaces-enabled local Warden — assert spread / triage / citations differ per session and **no cross-member card or face ever renders** (G-grade: a leak here is a disclosure bug). Fixtures `HEARTHOLD_REGISTRY=local`.
- [ ] Refusals-rendered-as-errors audit (each is a bug), timings, evidence captured

## Deliverable status (brief §4)

- [~] Table updated for session-derived Sovereign + citation scope badges + `scope` token — **blocked on asks #1–3** (semantics proposed above; implementation is a clean one-pass once the shapes publish)
- [ ] UC2 live exit — pending Warden
- [ ] UC1 live exit — pending Warden
- [ ] Family smoke test — pending Warden (spaces-enabled KB + two members)
- [x] Test chronicle + hearthold ask-list filed *(this document)*
- [ ] P1 declared complete in `P1-BRIEF.md` — after the live exits + family smoke
