# Sevenfold — Table Test Brief (P1 exit + hearthold sync)

**Date:** 2026-07-15 · prepared in Cowork by GenitriX
**You are here:** P1 sevenfold-side is built (per `P1-BRIEF.md` checklist); the joint UC1/UC2 live exits remain. This brief syncs you on ~4 days of hearthold changes that affect the Table, then frames the test run. Read `P1-BRIEF.md` first if context has faded; guardrails **G1–G5 remain binding**.

---

## 1. Hearthold delta you must absorb (14 commits, the ones that touch you)

**1a. KB Spaces — the "family" model (`hearthold/docs/kb-spaces.md`, shipped + live).** One Warden now serves **multiple Sovereigns**: a KB space = one shared partition + a private partition per member. The load-bearing rule: **the visible set is computed server-side from the authenticated session DID — never from client input.** Recall unions the caller's visible set; every citation carries its partition; contribute takes `scope: 'shared' | 'private'` with per-space defaults (private→shared promotion is an explicit gesture, never automatic).

**Consequences for the Table:**
- **The Table is now a per-Sovereign view of a possibly-shared Warden.** Kill any remaining single-sovereign assumption: the session identity determines everything (vault listing, faces, triage queue, marks candidates, recall results). The `VITE_SOVEREIGN_DID` deploy-time hack is now conceptually wrong — the subject must come from the authenticated session. Check whether the control plane already exposes the session DID; if not, that's a small hearthold ask (it computes visible sets from it, so it has it).
- **Citation scope on Divination drafts:** recall citations now carry partition provenance. Render it — the draft card's citation list should distinguish *your private notes* from *family-shared*. The portal already ships "citation scope badges"; match their semantics.
- **Proposed new semantic token: `scope`** (shared vs private partition origin) — a card-frame token like sensitivity/veracity. This extends the token contract, so: add to `tokens.css` under the same discipline (defined in `:root`, both themes style it, icon+text fallback, mutation test extended). Flag it in the canon note as a P1.5 token-contract addition — Fable countersigns the semantics, you own the implementation.
- **If the Table contributes anything** (annotation-to-KB paths, future), it must pass an explicit `scope`, defaulting private. Never write shared without a deliberate gesture — mirror the portal's toggle.

**1b. The production Warden moved.** `deploy: run Warden on archon` — the custodian is co-located with the public Emissary; the flaxlap dependency is dropped. For live testing: confirm which control endpoint your `VITE_DATASOURCE=live` targets — local dev Warden (`:4310` on the dev box, unchanged) vs the archon deployment. The Table is home-plane; test against a **local** Warden unless flaxscrip says otherwise. There's now an ops guide + runbook (`docs/` deploy notes) if you need the deployment's shape.

**1c. Deterministic salts in `assembleEvidence` (optional).** Byte-reproducible evidence bundles when a salt seed is pinned. Mostly for the harness workshop, but relevant to you: scroll cards' evidence roots are now stable across re-forges in test fixtures — assert on them if useful, but never rely on determinism in production paths (random salts remain the default; low-entropy leaf protection depends on them).

**1d. Emissary rename finished in docs/metadata.** Check whether protocol symbols (`WitnessSubmission`, `WitnessKind`, `witnessedBy`) were renamed in code this sweep — if yes, do the coordinated P1-BRIEF symbol sweep flagged in its header; if code still carries them, leave quotes literal as before. Don't guess; grep.

**1e. Registry hygiene is now law (`hearthold/REGISTRY-HYGIENE-BRIEF.md`).** Any identity your Table tests provision (mock Sovereigns, second-member fixtures for family tests) MUST be `HEARTHOLD_REGISTRY=local`, assets included (Keymaster instance default, not just createId). We put ~800 test agents on mainnet learning this; do not add to the count. If the Table's e2e creates DIDs, add the registry assertion from the hygiene brief.

## 2. Context you may have missed (one paragraph)

The hearthold_mage harness seat is **signed and merged** (PR #1) — the House's workshop on disclosure-debt is seated, its genesis Ruleset is Sovereign-signed and anchored, and the first spar is queued. Nothing there blocks you, but two artifacts may cross your path later: `HarnessVerdict` credentials (the duel tier) and the Lexon-projection experiment for Rulesets. Also `local` is now a first-class registry on the node, and the DIF/Tom-Jones material presents Hearthold as "deterministic policy over probabilistic agents" — the Table is part of that demo story, so its discipline (faces never cached, `displayVeracity()` only, refusal-renders-as-obsidian) is on stage.

## 3. The Table test run (the point of all this)

Goal: close the two joint exits from `P1-BRIEF.md` on a live local Warden, now under family-aware assumptions.

1. **Preflight:** rebuild `~/hearthold` → `npm run build` here → `npm run dev:table` (mock) still green → `test:table` (token invariance incl. any new `scope` token) green → live Warden up locally with `HEARTHOLD_REGISTRY` set appropriately for any fixtures.
2. **UC2 live:** shelf-scan documents → triage reveal (born-obsidian, G1) → Library deck ≥ 25 → **Librarian I claimed, Warden re-counts + issues** → Mark renders "✦ earned". Subject DID from session, not env, if 1a's ask lands in time.
3. **UC1 live:** day of location observations → lunch Divination (citations *with scope badges*) → forge (Signet step-up for MEDIUM+) → scroll presents once → **second presentation refused, scroll burns visibly**.
4. **Family smoke (new, small):** two member Sovereigns on one local Warden with a spaces-enabled KB — log into the Table as each: assert the spread, triage queue, and recall citations differ per session and no cross-member card/face ever renders. This is G-grade: a leak here is a disclosure bug, not a UI bug. (Fixtures local-registry, per 1e.)
5. **Chronicle it:** results, timings, any refusals-rendered-as-errors (each one is a bug), and the ask-list for hearthold (session-DID exposure, anything the family model needs from the control plane). File findings honestly — mirages named, per house style.

## 4. Deliverables

- [ ] Table updated for session-derived Sovereign + citation scope badges (+ `scope` token if canon-approved)
- [ ] UC2 live exit ✅ with evidence (screenshots/recording + the issued Mark DID)
- [ ] UC1 live exit ✅ with evidence (the burned scroll's txn refused on replay)
- [ ] Family smoke test written and green (two-member isolation asserted)
- [ ] Test chronicle + hearthold ask-list filed
- [ ] P1 declared **complete** in `P1-BRIEF.md` — then P2 (the Lattice) waits only on the axes pact
