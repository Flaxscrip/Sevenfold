# Hearthold ask: quarantine ALL inbound submissions — an Emissary may PROPOSE, only the Sovereign ADMITS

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

## Ask
1. **Quarantine all inbound, any sensitivity.** Set `needsHumanConfirmation = true` for **every** submission
   regardless of classified sensitivity (keep the classifier's proposed sensitivity for the triage card; just
   always flag for confirmation). Cleanest as a config default — e.g. `HEARTHOLD_QUARANTINE_ALL` (default **true**,
   the safe posture; an operator could opt into the old relax-low behavior). This closes problem (1).
2. **Don't expose a submission until it's confirmed.** Move the recall `index.put` (and any KB ingest) to
   **triage-confirm time**, not submit time — or have `/api/recall` and KB reads exclude artefacts still flagged
   `needsHumanConfirmation`. So a born-obsidian item is inert: not searchable, not KB-usable, until the Sovereign
   admits it. This closes problem (2), the sharper half.

## Litmus
The ingestion gate lives in the Warden (`handleSubmission` / the classifier flag / the index write) — a CLI, a
phone, any client wants the same guarantee. Control-plane, Hearthold-side. No Sevenfold enforcement is possible
(the item is stored + indexed server-side regardless of what the Table renders).

## Sevenfold side (already aligned)
The Table treats contribution as **Contribute → Triage → confirm** unconditionally now (the done-banner says
"nothing enters your vault until you confirm it"), so once quarantine-all lands, the UI already matches. No client
change needed.
