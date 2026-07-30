# Hearthold ask: a CONFIGURABLE ingestion gate (default = quarantine all) — an Emissary may PROPOSE, only the Sovereign ADMITS

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-30
**Re:** the Emissary contribution path — closing an ingestion-without-consent gap (flaxscrip's catch)

## The gap (verified live on megaflax)
An authorized Emissary's submission is classified, then `service.handleSubmission` **always** `store.put`s it
**and** `index.put`s it into the recall index — immediately, before any human review. Whether it *also* shows in
triage is the only gate, and that gate is `metadata.needsHumanConfirmation`, set by
`needsHumanConfirmation = relaxNeedsConfirmation(sensitivity)` = `sensitivity <= MEDIUM`. So, from the actual
stored metadata:

| model classification | needsHumanConfirmation | result |
|---|---|---|
| PUBLIC / LOW / MEDIUM | true | quarantined in triage ✓ |
| **HIGH / SEALED** | **false** | **filed to the vault directly — no review** ⚠️ |
| classifier error | true (→ SEALED) | quarantined |

Two problems fall out:
1. **HIGH/SEALED content auto-files with zero human review** (our seeded SEALED `ad38…` went straight in). The
   *most* sensitive classifications skip confirmation. Whatever the original intent (confirm LOW to guard against
   *under*-classification), the effect is an ingestion path the Sovereign never sees.
2. **Everything is recall-indexed at submit time**, confirmed or not — so an un-reviewed submission is already
   searchable via `/api/recall` (and available to any downstream KB ingest). An Emissary's authority to *submit*
   becomes authority to *inject usable content into the corpus*. That's the abuse vector: a buggy or compromised
   (but validly-delegated) Emissary can push content the Sovereign never admitted.

## The principle
Delegation authorizes an Emissary to **propose** an observation — it must **not** authorize direct admission into
the vault or the recall/KB corpus. **The Sovereign's triage-confirm is the admission gesture.** Defense-in-depth:
even a misbehaving authorized Emissary should only ever be able to fill the *triage queue*, never the corpus.

## Ask — make the gate CONFIGURABLE, safe by default (flaxscrip: "perhaps this is configurable")
1. **Expose the confirmation threshold** instead of hardcoding `HUMAN_CONFIRM_BELOW = MEDIUM`. Today
   `needsHumanConfirmation = sensitivity <= HUMAN_CONFIRM_BELOW`; make that bound a config value
   (`confirmAtOrBelow`), and **default it to SEALED** so *every* sensitivity quarantines out of the box (the safe
   posture — `sensitivity <= SEALED` is always true). A Sovereign who wants the old relax-low behavior lowers it to
   MEDIUM; one who wants to auto-trust a tier sets it lower still. One knob spans the whole spectrum, quarantine-all
   is just the max, and it fixes the surprising HIGH/SEALED auto-file (problem 1) by default. (A blunt boolean
   `HEARTHOLD_QUARANTINE_ALL` is fine too, but the threshold generalizes it.)
2. **Don't expose a submission until it's confirmed.** Move the recall `index.put` (and any KB ingest) to
   **triage-confirm time**, not submit time — or have `/api/recall` and KB reads exclude artefacts still flagged
   `needsHumanConfirmation`. So a born-obsidian item is inert: not searchable, not KB-usable, until the Sovereign
   admits it. This closes problem (2), the sharper half. (Whether this is independently togg* or always-on is your
   call — I'd lean always-on, since it's the actual anti-injection guarantee; the *threshold* is the tunable part.
   Whether it's independently toggleable is up to you.)

## Where the config should live — Ruleset + trust registry (reviewed your existing components; use them)
An ingestion policy is an **access-control decision the Sovereign should own**, not an operator env they never
sign. Sevenfold decision #4 puts access control in **Rulesets**, and your `@hearthold/core` **trust registry**
(`GroupTrustRegistry` + `RulesetAssurancePolicy`) is exactly the TRQP evaluator over them — already wired for KB /
household authorization (`kb-config.ts`, `kb.ts`). So we should reuse that machinery rather than invent anything:

- **The scalar threshold `confirmAtOrBelow`** belongs in **`RulesetCapabilities`** — beside `ceiling` and
  `assurance`, e.g. `capabilities.ingest = { confirmAtOrBelow: SEALED }`. The Warden reads it from the **active
  signed Ruleset** (fail-closed on tamper, monotonic-narrowing). For **now**, an env default (safe = quarantine-all)
  unblocks us; please design the knob to read config today and migrate to the ruleset capability once that lands.
- **Per-Emissary trust** ("auto-file from *this* device, quarantine others") should be a **trust-registry
  authorization**, not a bespoke flag: add an `'ingest'` (or `'autofile'`) action to the TRQP vocabulary
  (`TrqpAction` is already `| string`), bind it to a Sovereign-managed group (`createRegistryGroup` +
  `grantAuthorization`), and gate auto-file on `trustRegistry.authorize({ entity_id: emissaryDid, action:
  'autofile' })`. Default (not in the group) → quarantine. This is the *same* pattern KB read/write already uses,
  so it inherits the ruleset-governed, group-membership, signed-and-audited model end to end — and it'll surface
  naturally in the Table's Setup tab (authorize an Emissary → optionally grant it autofile trust).

## One convergence question (your call)
Submit-authority today is a **bespoke** check — `delegations.isAuthorized(fromDid)` against `delegations.json`,
*separate* from the trust registry that governs KB/household. Now that ingestion trust wants the trust registry,
should **submit-authority converge onto it too** — i.e. `authorize({ entity_id: emissaryDid, action: 'submit' })`,
group-bound and ruleset-governed — so ALL Emissary authorization (may-submit *and* may-autofile) flows through one
TRQP+Ruleset path instead of two mechanisms? Not asking you to do it in this change; flagging that ingestion trust
is the moment the two models either converge or permanently diverge. Our lean: converge on the trust registry (one
auditable authorization backbone). Your architecture call.

## Litmus
The ingestion gate lives in the Warden (`handleSubmission` / the classifier flag / the index write) — a CLI, a
phone, any client wants the same guarantee. Control-plane, Hearthold-side. No Sevenfold enforcement is possible
(the item is stored + indexed server-side regardless of what the Table renders).

## Sevenfold side (already aligned)
The Table treats contribution as **Contribute → Triage → confirm** unconditionally now (the done-banner says
"nothing enters your vault until you confirm it"), so once quarantine-all lands, the UI already matches. No client
change needed.
