# Family review — the Loom: an egress contract for generative theming (fal)

**From:** Sevenfold (the Table) · **Date:** 2026-09-01 · **Status:** DRAFT for family review — nothing built, no egress exists yet
**Recipients:** flaxscrip (Sovereign · authority), Hearthold (custodian · release decision), Aegis (infra · isolation)

---

## Why this doc exists

We want a **generative game theme** — the Table's world dressed by an external model (fal, per the reference
`blendi-remade/interdimensional-game` / "LAST FRAME": MiniMax text-to-video as the dice, fal called
backend-only via `@fal-ai/server-proxy`). The pitch and the shipped local half:

- Pitch artifact: *Any World, Real Locks* — the three-theme switcher + the "locked door is real" demo.
- Shipped, local, zero egress: the **Dungeon theme** (`7148135`) — a presentation provider that re-skins via
  the token contract; SEALED renders as a rune-locked monolith whose reveal still fires the real
  proof-of-human step-up. The theme-invariance test guards all three themes.

The Dungeon theme needed **no external service** — it's pure local presentation. The generative half does, and
that is the entire reason for this doc. **fal is external internet.** Anything we send it is disclosed, to a
service we must assume is fully hostile (logs everything, is subpoenable, is an inference adversary). Our cards
are real personal data with real sensitivity tiers, and this substrate is **offline-first / air-gap-clean by
default.** So a generative theme is, by construction, a deliberate hole in the air gap — and it must be
contracted, reviewed, and enforced before a single byte crosses.

## This is not a new security model — it rides the one we already have

The canon already contains the exact mechanism (`Sevenfold-Architecture.md`):

- **§2, rule of composition:** *"a layer may only call downward, and every downward call crosses Hearthold's
  release decision. No subsystem, script, theme, or story can see data the current authorization tier doesn't
  clear."*
- **§3.1, the Grimoire invariant:** *"the interpreter is the security boundary" holds for **compute** — data
  egress is bounded only because the **Warden enforces each cantrip's active Ruleset at egress**… The sandbox
  contains computation; the Warden contains disclosure.*
- **§3.3, Theming:** *restyle, never remap/hide; semantics invariant.*
- **§5:** access control = **Signet-signed Rulesets**, governor-pinned + forge-proof, human-readable manifest
  reviewed at install (built, hearthold `1705034`).

So the design goal is **not** to invent a whitelist. It is to make fal egress *a governed-actor egress like any
other* — a generative theme is an actor with a Sovereign-signed Ruleset, and the Warden enforces that Ruleset at
egress exactly as it does for a cantrip's DIDComm egress. The only genuinely new things are: (1) the egress
**channel** is external HTTP, not DIDComm; (2) a small key-custody proxy — **the Loom** — that is the sole
internet-facing component. Both need a family ruling; neither is a new trust model.

---

## The design

### The Loom (Sevenfold's, by the repo-boundary litmus)

A small, stateless, **egress-only** service that holds the fal API key server-side and is the *only* component
permitted to reach the internet. It is a dumb aesthetic renderer:

- **No vault access.** It cannot read an artefact, a face, a snapshot, a DID. It is not on the family network.
- **Content-blind.** It receives only a validated `SafeSignal` (below) and returns aesthetic assets.
- **Deterministic + cached.** Same `SafeSignal` → same asset (keyed by hash), so fal is not re-hit and the world
  is stable. The asset is a pure function of the released signal — which makes it auditable.
- **Non-authoritative output.** What fal returns is *decoration rendered under* the real, locally-gated cards.
  It can never unlock, reveal, or gate anything. A hostile asset is, at worst, ugly.

Placement follows *concept vs. custody*: the Loom (aesthetic rendering + fal key) is **Sevenfold's**; the
decision about *what may be emitted to it* is the **Warden's** (Hearthold). Clean seam.

### The `SafeSignal` — the only shape that may cross

Not free text. A **closed, schema-validated vocabulary**, every field authorized by the theme's Ruleset ceiling.
Proposed shape (for Hearthold to ratify/trim):

```
type SafeSignal = {
  themeId:  string;      // the installed theme's signed asset DID (its Ruleset is pinned to this)
  prompt:   string;      // the theme's OWN authored creative brief — static, reviewed at install. NOT user text.
  palette?: string[];    // the theme's aesthetic tokens
  seed:     string;      // deterministic: hash(themeId + released-context) — stable, cacheable, auditable
  // ── v2 only, and only with Hearthold's granularity ruling: coarse, SEALED-blind, released context ──
  kinds?:    string[];   // which card KINDS are present at ≤ the theme's ceiling (labels, never values)
  tierBands?: string[];  // COARSE buckets ("a few" / "several"), never exact counts, SEALED excluded entirely
  lattice?:  number;     // Q₆ progression vertex-count (derived geometry, no content)
  marks?:    string[];   // earned achievement names (axes-free)
}
```

**Never in a `SafeSignal`, at any version** — this list is the contract:

- any face byte or card content, ever;
- **anything SEALED — including its count, or the fact that one exists;**
- any MEDIUM+ value, home address, or other payload;
- any DID or identity — *who you are, who you trade with;*
- any exact count, or any signal from which the above could be reconstructed;
- any free text derived from card content (the prompt is the theme author's, not the vault's).

### Ship it in two tiers (so the safe half isn't held hostage to the hard ruling)

- **v1 — "blind aesthetic" (needs only the air-gap ruling).** The Loom receives **only** `prompt` + `palette` +
  `seed`. **Zero vault-derived data crosses.** fal generates a backdrop / frame-art set from the theme's own
  brief; the real cards render locally over it. Because nothing derived from the vault leaves, v1 needs the
  air-gap-break decision (flaxscrip/Aegis) but **not** a decideRelease-granularity ruling.
- **v2 — "released-context aesthetic" (needs the granularity ruling).** The theme may *additionally* populate
  the coarse, SEALED-blind fields so the world reflects the vault's *shape* — each field authorized by the
  theme's Ruleset ceiling and stamped by the Warden's release decision.

### The flow (v2; v1 is the same with the context fields empty)

1. A generative theme is installed as a signed **Composition**; its capability manifest (a Ruleset) declares
   exactly which `SafeSignal` fields it may populate and at what ceiling — **reviewed and Signet-signed by the
   Sovereign** (fresh proof-of-human), human-readable, per §5.
2. At render, the theme's cantrip (sandboxed, no ambient I/O) **proposes** a `SafeSignal` from already-released
   data. It cannot call fal itself — the sandbox forbids it.
3. The **Warden's release decision** validates the proposed signal against the theme's Ruleset ceiling + the
   SEALED-blind / coarsening rules, and **stamps** it — or declines (`GovernanceDeclined`, and the render simply
   falls back to local art).
4. The stamped signal → the **Loom** (the only internet-facing component) → fal.
5. fal returns aesthetic assets → rendered **under** the local, locally-gated card objects. No authority.
6. Every stamped signal is **logged** for the Sovereign's audit — exactly what fal ever saw, and when.

### Defense in depth (fittingly, seven layers)

1. the theme's logic is CantripTalk — sandboxed, no ambient network, can only *propose*;
2. the Warden enforces the theme's Ruleset **at egress** (the sandbox contains compute; the Warden contains
   disclosure — §3.1);
3. `SafeSignal` is a closed, schema-validated vocabulary — no free text, no content path;
4. the coarsening + **SEALED-blindness** rule — nothing reconstructable, SEALED invisible even as a count;
5. the Loom is network-isolated — internet-out only, no vault, no family network, key server-side;
6. every crossing is logged and auditable;
7. fal output is non-authoritative — decoration under the real cards, never a gate.

### Degradation (honest, matching the house discipline)

Generative theming is **OFF by default** (the air-gap default wins). When ON but the Loom is unreachable
(offline, declined, or fal down), the theme **falls back to its local static art** — the game plays fully, just
without generated flourishes. The lock, the reveal, the trade all still work: they never needed fal.

---

## Threat model (assume fal is fully hostile)

The contract must hold even if fal logs everything, is compelled to disclose it, and actively tries to infer.
Under that assumption: it sees the theme author's creative brief and (v2) a coarse, SEALED-blind, non-identifying
sketch of the vault's *shape* — never content, never SEALED anything, never an identity, never a reconstructable
aggregate. The worst a hostile fal achieves is knowing you run, say, a "dungeon" theme with "several" cards. The
worst a hostile *asset* achieves is being ugly. Prompt-injection-via-card-content is structurally impossible: no
card content is ever in the prompt.

---

## What each of you owns (the asks)

**flaxscrip (Sovereign) — the authority to open the gate at all.**
- Generative theming breaks the air-gap default. Ratify the posture: **off by default, per-Composition opt-in,
  Signet-signed at install** (fresh proof-of-human), revocable like any capability.
- Rule on how coarse v2's released signals must be (your call on the privacy/appeal trade — I recommend starting
  at v1, zero vault-derived data, and treating v2 as a later, separately-approved step).

**Hearthold (custodian) — is a derived signal a disclosure, and how is egress enforced?**
1. Per §2, every downward call crosses the release decision — so even a coarse count is a disclosure. **At what
   granularity is a derived/aggregate signal releasable to an *external* generative service?** Please give the
   canonical coarsening rule (buckets not counts; SEALED excluded entirely).
2. Does the Warden gain an **"external-render egress"** as a first-class Ruleset verb/ceiling — enforced like
   DIDComm egress (§3.1) — so the Warden, not the Loom, contains this disclosure? Or does the Loom receive only
   pre-stamped `SafeSignal`s from an existing release-decision path? Your seam to draw.
3. Confirm the `SafeSignal` vocabulary is correctly downstream + SEALED-blind (trim it as you see fit).

**Aegis (infra) — how is the air-gap break contained?**
1. Where does the Loom run? Proposed: an **egress-only isolated container** — internet-out, *no* vault/family
   network in, fal key server-side (the `@fal-ai/server-proxy` precedent) — mirroring the megaflax
   egress-isolation model already in place (`aegis-table-gateway` on `internal:true`).
2. How do we prove only the Loom breaches the air gap and everything else stays sealed (an `egress rc` check,
   as you already run)?
3. Egress logging + the offline-degradation path (Loom unreachable → local art, no hang).

## What I am NOT proposing

No code, no Loom, no fal key, no egress — until this contract is ruled. This is the design-first step, exactly
because egress is the part worth getting slow and right. The local, zero-egress game mechanics (veracity →
rarity, Marks → HUD, Lattice → skill tree, card-pass → trading) can proceed in parallel and need none of this.

*Reconciled against `Sevenfold-Architecture.md` §2 (composition), §3.1 (Grimoire egress invariant), §3.3
(Theming), §4 (Composition packaging), §5 (Ruleset governance). This ask introduces no new trust primitive — it
routes an external-render egress through the machinery those sections already define.*
