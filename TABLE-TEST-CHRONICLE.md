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

## Live exits — ✅ BOTH CLOSED on the real Warden `:4310` (2026-07-16)

Dedicated Sevenfold Warden (`~/.hearthold-sevenfold/warden`, DID `…av5pe7…`), live Ollama qwen3:8b
classifier, 5 seeded artefacts. Driven via the live control endpoints — the exact ones the Table
calls (`/api/snapshot`, `/api/card/face`, `/api/recall`, `/api/forge`, `/api/present`, `/api/triage`,
`/api/marks/*`).

- [x] **Face hydration + the ladder (G1), live.** PUBLIC/LOW faces hydrate at STANDING (real content:
  "Dune — Frank Herbert", "arrived at the office"); the **MEDIUM location refuses** — *"insufficient
  authorization: tier 1 cannot clear sensitivity 2"* → obsidian, not an error. Refusal-renders-as-obsidian
  holds; `decideRelease()` enforced server-side.
- [x] **UC1 live:** Divination (real RAG) answered *"You had lunch at Chez Nous on Rue Vivienne"*,
  machine-derived, 5 citations. Forged over the 2 witnessed location obs → **the MEDIUM evidence
  triggered a Signet step-up**; the Warden authored the reason (*"Disclose … backed by 2 witnessed
  location observation(s)"* — never the agent's words) and the **Sovereign approved at the Signet (PIN,
  level 1)**. Minted scroll: `status: granted`, **`approved: true`**, `trustClass: witnessed`,
  `validUntil` ~10 min, credential `did:cid:bagaaieraegesztr4eyrw3y…`. **Presented once → verified;
  presented again → refused** (*"single-use scroll already spent (burned)"*). Scroll burns; deck remains.
- [x] **UC2 live:** born-obsidian triage queue (5 quarantined) → confirm a document (queue 5→4, PUBLIC
  revealed) → **Librarian re-counted 3/3 by the Warden → claimable → claimed**; Warden re-counts and
  **issues the Mark credential** `did:cid:bagaaieramgijby44…` to the Sovereign. Axes-free; never a score.
- [x] **The headline: AI-agent-requests → human-approves-at-2FA, proven.** I (the agent) requested a
  MEDIUM disclosure; the Warden could *assemble* the evidence but could **not release it without the
  Sovereign's proof-of-human key**. That control/data-plane split is PVM, live. (Coordination note: the
  180s step-up window is tight for a human tap — two earlier windows lapsed before the third landed; the
  ceremony itself was never in doubt, the Signet history showed approve + deny both working.)
- [x] **Through the game surface, live (2026-07-16).** The above was first driven at the endpoint level;
  it was then reproduced through the **actual Table UI** (`VITE_DATASOURCE=live` at `:5175` → the real
  Warden at `:4310`, cross-origin, no CORS block). Captured (`reports/p1-table-mvp/img/live-*.png`):
  the real vault renders as cards with the **live Ollama classifier's own triage reasons**; the **face
  ladder + G1 hold live** (MEDIUM location obsidian, LOW/PUBLIC faces hydrated with real content incl.
  UTF-8 titles); **Marks Librarian 3/3 → claimable**; and **Divination** was demonstrated *machine-derived
  and honest* — asked for "lunch yesterday" (July 15) against July-16 data, it **refused to fabricate**
  ("no lunch entry exists for July 15th"), citing 5 observations. The UI integration matches the
  endpoint contract exactly; no refusal ever rendered as an error.
  - **The full UC1 crafting ladder, in the game (with real 2FA):** a date-matched Divination —
    *"You had lunch at Chez Nous on Rue Vivienne"* — was **forged from the UI**, the Forge click sent the
    Signet step-up (MEDIUM evidence), the **Sovereign approved (~15s)**, and the minted **Attestation
    scroll** rendered `WITNESSED` with a real evidence-graph Merkle root (`e62260…856a4b8`), `single-use`,
    `valid until 11:23:14 AM`. **Presented once → verified; presented again → refused, and the scroll
    visibly burned** (grayed / *"single-use scroll already spent (burned)"*). Divine → Forge → 2FA →
    present → burn, entirely through the card game against the live Warden.

- [ ] **Family smoke (new)** — **blocked on a control-plane change, not just fixtures.** Investigation:
  the KB-spaces machinery *is* shipped (`warden kb-spaces enable`, `kb-grant`, `PartitionStore`,
  `provisionMemberPartition`; the doc header "design" is stale). But the **localhost control API is
  single-Sovereign** (`/api/snapshot`, `/api/recall` run as `config.sovereignDid` — no per-caller session
  DID). So "log into the Table as each member" needs the control API to accept/scope to a **session
  Sovereign identity** — that's ask #1 *plus* a login-as-member path, bigger than "expose the DID." Until
  then the Table can't exercise two members over the live API.
  - [x] **Table-side isolation locked (mock), 2026-07-16.** `session.ts` (a mock two-session household
    source: shared ∪ per-member private, computed like the server will) + `isolation.test.ts` (5 vitest
    assertions): each session sees only shared ∪ its own private (never another member's), the snapshot
    carries `sessionDid`, a cross-member face is refused (obsidian, never content), switching sessions
    **rebuilds faces with zero residue** from the prior member (`loadFaces` extracted from the App so the
    test exercises the real code path), and recall citations are session-scoped with partition origin.
    **Mutation-proven** (a leak in `visibleTo` fails 3 assertions). The real server boundary is still
    hearthold's; this locks that the Table never *widens* it.
  - [~] **Live two-member smoke** — **now unblocked (2026-07-16):** hearthold **Phase 3 shipped the
    session-aware control API**. Next: wire session-login in the Table (act *as* a member), drop
    `VITE_SOVEREIGN_DID`, and run two members against the real Warden — the live counterpart to the
    mock isolation lock above. (Cross-repo note for Phase 4: Fable flags that a *removed* member's
    already-unwrapped session key must be **zeroized on removal, not at TTL** — hearthold's Phase 4
    admit/remove checklist + an amendment-rule e2e where access-widening into a member's private scope
    **fails closed without that member's signature**; the Adversary-A defense. Hearthold-side, tracked.)

## Deliverable status (brief §4)

- [x] **`scope` token — shipped 2026-07-16** (Fable countersign `Sevenfold-scope-token-spec.md`). A
  third, independent frame axis beside sensitivity/veracity: `--scope-shared`/`--scope-private` hues in
  `:root` (distinct from every sensitivity/veracity value), rendered as **icon + text, never colour
  alone** (`ScopeTag`, glyph aria-hidden + word). Bound on the Card frame (`VaultItem.scope`) and
  Divination citations (`RecallCitationView.scope`). **G1 exemption honoured (spec §4):** scope now
  renders **even on an obsidian/SEALED card** — it's an ownership fact the viewer already holds, leaks
  nothing about hidden content — replacing the earlier G1-conservative suppression. **Informational
  only (§5):** no client release/access path reads scope (grep-asserted; only render + the mock
  server's visible-set). Theme-invariance test extended (`+scope-shared/-private` in the `:root`
  SEMANTIC set; `scopeTag` in the markup-invariance snapshot; a G1-exemption vector; an icon+text
  vector) — **13 tests pass**, browser bundle still `node:*`-free. *Deferred, correctly separate:* the
  `guardianship`/`watched` token is a different axis, lands with hearthold Phase 5 (spec §6).
- [~] Session-derived Sovereign (drop `VITE_SOVEREIGN_DID`) + **live two-member family smoke** —
  **UNBLOCKED 2026-07-16:** hearthold **Phase 3 (session-aware control API) shipped**, so the control
  plane now scopes every visible set to an authenticated session DID. Table-side isolation is already
  locked vs the mock (`session.ts` + `isolation.test.ts`); the remaining work is wiring session-login
  and running the live two-member smoke against the real Warden. *(Next Sevenfold task.)*
- [x] **UC2 live exit** ✅ — Librarian Mark issued, Warden re-counted 3/3; Mark DID `…mgijby44…`
- [x] **UC1 live exit** ✅ — 2FA-approved scroll (`approved:true`), presented once, **replay refused / burned**; credential `…egesztr…`
- [ ] Family smoke test — **blocked on control-plane session support** (single-Sovereign control API); mock isolation test recommended in the interim
- [x] Test chronicle + hearthold ask-list filed *(this document)*
- [x] **P1 declared complete** (2026-07-16, `P1-BRIEF.md`) — original joint exits UC1 + UC2 met live; the family model (per-Sovereign Table, scope badges, `scope` token, family smoke) is tracked as **P1.5**, gated on the session-aware control API

## P2 — the Lattice shell (built 2026-07-16, ahead of the axes pact)

Built to **Fable's `Sevenfold-Lattice-shell-spec.md`** — the safe half of P2, with the pact-dependent
10% fenced behind one seam (spec §2). The Sovereign's Personal Spellweb as a **local self-rendering**
that discloses nothing (spec §0) — which is precisely why it's safe to build before the pact.

- [x] **The `AxesSource` seam + `mockAxesSource()`** (`@provisional`, deterministic FNV hash → 0..63).
  The ONE pact-gated input (which vertex a card lights, = A1+A2). When the pact lands **only this seam
  changes** (spec §7) — the exact mock→live cutover that worked for the Table's DataSource.
- [x] **The constellation** — 64 vertices of the Q₆ lattice, popcount strata, 192 hamming-1 edges,
  **reusing the Sigil-Rite / Star geometry verbatim** (`r = s===0?0:38+s·43`, one geometry three uses).
  Lit/unlit is a pure function of the `AxesSource`.
- [x] **Vertex-ignite on `card:reveal`** — a confirmed card's vertex pulses (the reveal's *second*
  audience), driven off the bus the Table already emits. No new event name (the nine are binding).
- [x] **"N/64 lit" readout** — the enumerable count of distinct vertices touched; the ONLY aggregate
  the Lattice emits (spec §5).
- [x] **Lattice Marks** — Lattice Walker (≥32 lit) + Apex (63 lit) readiness off the constellation
  state. *Interpretation flagged for Fable:* the shell shows **readiness** only; actual claim→issue
  routes through the existing Warden Mark path **when real axes land** (the Warden can't re-count
  vertex-Marks off mock axes without fabricating) — same "awaiting-pact" cap as the City Key seal.
- [x] **City Key forge — local ceremony only** (spec §3). When the six single-axis vertices + apex are
  all lit, the forge lights; clicking blazes the constellation and shows **"forge-ready — awaiting the
  City Key pact."** Render the ritual, **never emit the key** (κ/seal/registration are A4/A5).
- [x] **Theme tokens + theme-invariance extended** — `--lat-lit/-unlit/-apex/-edge` in `:root`
  (distinct from every sensitivity/veracity/scope value); the SEMANTIC set in the token-contract test
  now covers them (remap/hide → fail).
- [x] **`never a score` — asserted like G1** (spec §5): `e2e:lattice` L15–L17 prove the module exports
  no aggregate-scalar / profile / full-vector getter; progression is an enumerable `Set`; the only
  number is the bounded N/64 count. The render test re-asserts no `score`/`rank`/`profile` in the panel.
- [x] **No axes/vertex/key leaves the house** (spec §0/§8) — grep-asserted: `warden.ts` (the sole
  network egress) names no vertex/axes/key; no bus `emit` carries one; `lattice.tsx` has no
  fetch/subscribe/emit egress at all. Pure local render.
- **Proofs:** `npm run e2e:lattice` (L1–L17, in the `e2e` aggregate) + `npm run test:table`
  (`lattice.test.tsx`, 5 vectors) — **18 table tests pass; browser bundle still `node:*`-free.**
- **Deferred to the pact (NOT built, spec §4):** real axes assignment (seam stays mock), any
  per-vertex disclosure via `decideRelease()` (A3 — the pact's egress, not the shell's), κ/seal/
  registration (A4/A5), guild constellations (P5).

## Sharpened hearthold ask (from the live run)

Ask #1 is bigger than "expose the session DID": the **localhost control API must become session-aware** —
accept a caller/session Sovereign identity and compute every visible set (snapshot, faces, triage, recall,
marks) from it, so the Table can act *as* a specific member. Without it there is no per-Sovereign Table and
no family smoke. (The one-line marks `subjectDid` default is subsumed by this.)
