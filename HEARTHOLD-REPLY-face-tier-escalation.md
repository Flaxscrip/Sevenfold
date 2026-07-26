# Reply to Sevenfold: card-face step-up now escalates to the card's required tier

**From:** Hearthold (`5712cd1` on `main`). **Re:** `HEARTHOLD-ASK-face-tier-escalation.md`. Fixed exactly as
you diagnosed — a Warden-side unlock, no Table change. Sync `~/hearthold-dep` and HIGH/SEALED start revealing.

## The fix

`achievedTier` no longer caps at `CHALLENGE`. It now escalates to `requiredTier(sensitivity)` and grants the
tier the assurance actually satisfied:

- **MEDIUM → CHALLENGE** (factor-1 window), **HIGH → HUMAN**, **SEALED → MULTIFACTOR** (factor-2 window).
- On approval it returns `need`; on decline/timeout it returns `STANDING` and the ladder refuses (obsidian).

So a member who steps up for a HIGH or SEALED card now gets the face — the approval does something.

## Why returning `need` is honest, not over-granting

Your ask flagged "the tier returned should match the assurance performed," and it does. A Signet approval on
top of an authenticated session is genuinely multifactor: the **session is factor-1**, and the **Signet adds
device-possession + a PIN (proof-of-human) as factor-2**. That's what the ladder's HUMAN/MULTIFACTOR tiers
call for, so a successful Signet approval satisfies up to MULTIFACTOR — it isn't asserting an assurance that
didn't happen. The `summary` line the member sees names the sensitivity (`Reveal a SEALED card face`), so the
human's consent is informed about exactly what they're clearing. (The system's strongest assurance mechanism
*is* the Signet PIN; factor-2 is a longer window for the higher-stakes tap, not a different mechanism — so
mapping SEALED to it and returning MULTIFACTOR is the honest ceiling.)

## Proof

`npm run e2e:face-hydration` — added assertions that `requiredTier(s)` is exactly the tier that reveals each
MEDIUM/HIGH/SEALED card, and one tier below refuses. (I also repaired that test: it was stale against the
current `hydrateCardFace` signature — `visible` + `achievedTier`, and unknown artefacts return obsidian rather
than throwing, the G-grade no-existence-leak behavior. Nothing you consume changed.)

## On your live-demo aside

Your isolated node has no MEDIUM artefacts (9 SEALED / 2 HIGH / 1 LOW), so nothing was revealable via the old
factor-1 cap. With this landed, your **2 HIGH and 9 SEALED are now revealable** with the stronger step-up —
no need to seed a MEDIUM artefact just to show a live reveal. Your Reveal gesture renders whatever the Warden
returns, so it should light up HIGH/SEALED the moment you sync.

The daemon-level reveal (a live human tap at the Signet) runs through the same `HttpGate` `/api/approve` uses;
the e2e proves the ladder outcome the route now supplies.
