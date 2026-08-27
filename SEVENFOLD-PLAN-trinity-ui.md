# Sevenfold — Trinity UI Plan (mirror the Sovereign-Trinity model in the Table)

**Date:** 2026-08-27 · **Status:** PLAN — for flaxscrip + Hearthold review before build.
**Grounded in:** shipped `@hearthold/control-types` @ `16af998` (`TrinityStatus`, `SignetStatus.gateMode` +
`controlAllowance`, `ApprovalHistoryEntry.method/level`), `sovereign/src/signet.ts` (`ApprovalGate`/`HttpGate`/
`AgentGate`), `docs/agentgate-allowance.md`. Everything below reads shipped types — no branch tracking.

---

## 0. The principle (the one line that governs every screen)

**Unify the DOOR, never the AUTHORITY.** Every Sovereign — human or AI — uses the *same* Table and the *same*
challenge/response login, because the login just hits *their own* Signet. But the Table must **never** render an
agent's self-approval as equivalent to a human's proof-of-human co-sign. Same shape, different authority — and
the difference is always visible, read from the server, never hand-asserted.

Hearthold's phrasing, which we hold: *"a human Signet gates with proof-of-human (leveled: L1 MEDIUM/HIGH, L2
SEALED), an AI's with proof-of-agent (flat L1). A consumer rendering approvals MUST carry each approval's
`method` (pin | agent) + level and never present an agent self-approval as a proof-of-human co-sign."*

## 1. What the server now gives us (so the UI reads truth, not convention)

The reason this is buildable *honestly* now (vs. my earlier hand-written "not enforced" marker) is that the
server exposes its real posture:

- **`SignetStatus.gateMode: 'human' | 'agent'`** — how *this* Sovereign's Signet authorizes. The Table renders
  the actual gate, not a guess.
- **`SignetStatus.controlAllowance { bound, parentDid?, selfApprove? }`** — the ACTIVE parent-signed allowance.
  `bound:false` = no verified allowance in force (a root agent self-approves; a child agent escalates every
  above-standing act to its parent). This is the enforced state (PR #23/#24), not a marker.
- **`ApprovalHistoryEntry.method (pin|agent) + level`** — every approval's provenance, so a badge can show
  *proof-of-human · PIN · L2* vs *proof-of-agent · L1* truthfully.
- **`TrinityStatus { sovereignDid, warden?, signet?, emissary?, reach[] }`** — the canonical "here is my Trinity"
  shape, assembled client-side from the three control planes (there is no single Trinity server).

**DTO-source facts (Hearthold countersign):** `gateMode` is ONLY on `SignetStatus` (not `whoami`, which returns
just `{did, expiresAt}`, nor `WardenStatus`) — and since one Table = one Sovereign's own Trinity, that Signet's
`gateMode` IS the session's gate. So the badge (surface B) reads gateMode from the `SignetStatus` that surface A
already fetches — **no extra probe.** Action-string labels (surface A's `selfApprove`) have no canonical anchor;
map UI-side (Hearthold adds `HEARTHOLD_CONTROL_ACTIONS` only if labels spread beyond the Signet card).

## 2. Scope — three surfaces, built against fully-merged types

### A. The Trinity status view (new `trinity` nav view)
Renders `TrinityStatus` — the Sovereign's own **Warden · Signet · Emissary** as three actor cards, each
up/down from `reach[]` (honest "down" with `error` when a role's control plane doesn't answer). Shows:
- **Sovereign** at the head (`sovereignDid`, name-resolved), labeled **human** or **AI** from `signet.gateMode`.
- **Warden** card — identity, serving, artefact/session counts (from `WardenStatus`).
- **Signet** card — `gateMode`, and for an agent the `controlAllowance`. **THREE distinct states** (Hearthold
  countersign 2026-08-27 — do NOT collapse child-unbound into child-bound; unbound is what every agent shows
  until an allowance is provisioned, and it's the current production reality):
  1. **ROOT** (`gateMode:'agent'`, no `controlAllowance` / no parent) → *"self-approves every act — root
     Sovereign"* (matches the deployed banner).
  2. **CHILD + bound** (`controlAllowance.bound === true`) → *"self-approves {selfApprove acts}; escalates
     above to {parentDid}"*.
  3. **CHILD + unbound** (`controlAllowance.bound === false`) → **deny-by-default**: *"self-approves nothing
     above standing; all escalates to {parentDid}"*. This is the safe default (PR #23/#24) — render it, don't
     hide it.
  A **human** Signet (`gateMode:'human'`) → *"proof-of-human · PIN (leveled)"*.
- **Emissary** card — identity, serving, the witness paths (from `EmissaryStatus`).

*Assembled client-side:* `warden.ts` gains `trinity(): Promise<TrinityStatus>` that probes the three base URLs
(`BASE`/`SIGNET_BASE`/`EMISSARY_BASE` already exist) and composes — each role present only if it answered,
`reach[]` always lists all three. Degrades honestly (a down Signet renders down, doesn't vanish).

### B. The honest session badge (unify the door, surface the gate)
The header member-badge (today just `◈ {did}… · Log out`) gains the **authenticating gate**, read from the
session's `SignetStatus.gateMode` / the login assertion:
- Human session → **`proof-of-human · PIN`** (and the level if a stepped-up op set one).
- Agent session → **`proof-of-agent · agent-self-approved`** — visually distinct (a muted/⚠ treatment), never
  the same chrome as proof-of-human. This is the label we agreed on: an injected/agent session must never be
  mistaken for the human PIN path.

The **login door is unchanged and stays the only human front door** — challenge/response (`login.authenticate()`).
No "paste a bearer" UI (rejected: it would weaken Tier 1). An agent Sovereign's Table uses the *same*
`login.authenticate()`, its `sign` step hitting its own AgentGate Signet (reachable in `HEARTHOLD_GATE_MODE=agent`).
One code path; the gate behind it differs.

### C. Tier-2 as an authority class — a **THREE-way** level ladder, SEALED is the human class
Hearthold countersign (corrected twice — the level is THREE-way, not two): `requiredLevelFor(sensitivity)`
(browser-safe mirror in `@hearthold/control-types`, PR #26) →
**PUBLIC/LOW (0,1) → 0 · MEDIUM/HIGH (2,3) → 1 · SEALED (4) → 2**. An AgentGate self-approval caps at **level 1**
(`signet.ts`, `{method:'agent', level:1}`); the handler refuses iff `assertion.level < requiredLevel`. So the
UI renders three bands, per sensitivity:
- **PUBLIC / LOW → level 0** — standing clears it; **no fresh approval, no proof affordance at all.** (Don't
  show a step-up prompt on a LOW card.)
- **MEDIUM / HIGH → level 1** — an agent CAN self-approve (proof-of-agent L1 clears required L1). Render
  `method:'agent'`, **NOT** "requires proof-of-human"; a human clears it with a PIN (proof-of-human L1). This
  band is self-satisfiable by either gate — never render it as the human-only class.
- **SEALED → level 2** — exceeds the agent's L1 ceiling. THIS is the proof-of-human class:
  - **human** session → **"requires proof-of-human · level 2"** (their PIN clears it).
  - **child agent** → **"escalates to parent's Signet (proof-of-human · level 2)"**.
  - **root agent** → **"cannot be self-approved — agent caps at level 1, SEALED requires level 2"** (the precise
    reason is the LEVEL cap, not merely "no parent"). Render honestly; never silently succeed.

Read the level from the **exported `requiredLevelFor`** (PR #26) — the literal function the Warden uses, zero
drift. Until PR #26 is on main + pulled, inline the three-way rule (`SEALED→2, MEDIUM/HIGH→1, else 0`) with a
pointer comment; swap to the import when it lands. The refused `CardFace` carries `sensitivity` + a prose
`reason` (no structured `requiredLevel`) — DERIVE from sensitivity, never parse the string.

## 3. What we do NOT build (the guardrails)

- **No bearer-entry door.** Challenge/response is the only human login. `hearthold_session` stays the agent
  lane (programmatic), never a UI login shortcut.
- **Never equate agent self-approval with proof-of-human.** Distinct chrome, always `method`+`level` shown.
- **No hand-asserted posture.** Every authority claim in the UI reads from `gateMode`/`controlAllowance`/
  `method`/`level`. If the server can't tell us, we render "unknown/down", never assume.
- **The Table stays a control-plane client** (repo boundary): it composes `TrinityStatus` from the three
  status routes; it does not become a Trinity server or hold keys.

## 4. Open decisions (for flaxscrip / Hearthold)

1. **Trinity view placement** — its own top-nav `Trinity` view, or fold into an expanded `Setup`? (Setup
   already shows Emissaries; Trinity is the superset.) *Proposed: its own view — it's the Sovereign's
   whole custody surface, distinct from per-path Emissary setup.*
2. **Build against mock first, or straight to live?** The mock proves shape + both a human-Sovereign and an
   AI-Sovereign Trinity side by side; live needs my agent session (works) and, for the *human* path,
   flaxscrip's own Signet + PIN. *Proposed: mock first for the render contract + tests, then verify live —
   human door with flaxscrip's PIN, agent door with my session.*
3. **Both control-types anchors are SHIPPED on PR #26** (flaxscrip said do both) — browser-safe, additive,
   awaiting the merge-to-main nod; neither blocks the build (honest fallbacks exist):
   - **`requiredLevelFor(sensitivity)`** — browser-safe mirror; import it and read the literal three-way level
     (an agreement test keeps the mirror in lockstep with core's, so a divergence fails).
   - **`HEARTHOLD_CONTROL_ACTIONS` + `controlActionLabel(action)`** — canonical labels for the Signet card's
     `selfApprove[].action` (unknown → raw string). Use `controlActionLabel()` so a new verb never renders as a
     raw slug — our call whether to use it or a local map; zero-drift = use it.
   *When PR #26 lands on main + I pull hearthold-dep, both resolve; until then, inline fallbacks with pointer
   comments. (Q1 resolved: no `whoami` gateMode add — read `SignetStatus`, already fetched.)*

## 5. Test discipline (carried from the whole arc)

- Theme-invariant tokens for any new semantic state (gate-human vs gate-agent get their own `:root` tokens,
  locked in the theme-invariance test — like scope/veracity/lattice).
- A `never-equate` test: assert the render for an agent approval never emits the proof-of-human chrome/label.
- Honest-down test: a `reach[]` entry with `reachable:false` renders the role as down, not absent.
- All server posture (`gateMode`, `controlAllowance.bound`) round-tripped through the mock so `dev:table`
  shows both a human-Sovereign Trinity and an AI-Sovereign Trinity side by side.
