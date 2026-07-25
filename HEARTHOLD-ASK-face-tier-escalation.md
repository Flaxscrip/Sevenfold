# Hearthold ask: escalate the card-face step-up to the card's required tier

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-25
**Re:** `POST /api/card/face` step-up (`packages/warden/src/control.ts`, the `achievedTier` helper).

Building the Table's **Reveal** gesture (a member steps up to reveal an obsidian MEDIUM+ card), we found
the face endpoint can only ever reveal **MEDIUM** — HIGH and SEALED refuse even after a successful step-up.

## What we see
`achievedTier(sensitivity)` runs a **factor1** approver and returns `AuthzTier.CHALLENGE` on approval:

```ts
const stepUp = makeDidcommActionApprover(transport, config.stepUpTimeoutMs.factor1);
// …
return ok ? AuthzTier.CHALLENGE : AuthzTier.STANDING;
```

Against the `CLEARANCE` ladder (`security.ts`): `CHALLENGE → MEDIUM`, `HUMAN → HIGH`, `MULTIFACTOR →
SEALED`. So the achieved tier is capped at CHALLENGE regardless of the card's sensitivity. A member can
approve a step-up for a HIGH or SEALED card and the face **still** comes back `granted:false` — the
approval did nothing. On our live node (mostly HIGH/SEALED, no MEDIUM), *no* card is revealable.

## The ask
Escalate the step-up to the tier the card actually needs — `requiredTier(sensitivity)` already exists in
`security.ts`:

- **HIGH (3)** → require **HUMAN** (a factor with proof-of-human)
- **SEALED (4)** → require **MULTIFACTOR** (`config.stepUpTimeoutMs.factor2`, the two-factor approver)

Sketch:

```ts
const need = requiredTier(sensitivity);               // CHALLENGE | HUMAN | MULTIFACTOR
const approver = need >= AuthzTier.MULTIFACTOR
  ? makeDidcommActionApprover(transport, config.stepUpTimeoutMs.factor2)
  : makeDidcommActionApprover(transport, config.stepUpTimeoutMs.factor1);
const ok = await approver.requestActionApproval({ member: viewer, action: 'render', resource: artefactId, summary: `Reveal a ${sensitivityName(sensitivity)} card face` });
return ok ? need : AuthzTier.STANDING;   // grant exactly the tier that was actually satisfied
```

Whatever the exact factor→tier mapping should be is yours to set — the point is that the tier *returned*
matches the *assurance actually performed*, so a HIGH/SEALED reveal is reachable with a stronger step-up
instead of being unconditionally refused. The summary line the member sees on their Signet already names
the sensitivity, so the human knows what they're clearing.

## Not blocking us
The Table's Reveal gesture is built and correct — it requests the face on demand and renders whatever the
Warden returns (granted → flip in; refused → stay obsidian with your reason). It reveals **MEDIUM** live
today; HIGH/SEALED will start revealing the moment the endpoint escalates, with no Table change. So this
is a Warden-side unlock, not a client dependency.

*(Aside for the live demo: our current isolated node happens to have no MEDIUM artefacts — 9 SEALED, 2
HIGH, 1 LOW — so there's nothing for the factor1 path to reveal. A single MEDIUM artefact would let us
show a successful live reveal before this lands.)*
