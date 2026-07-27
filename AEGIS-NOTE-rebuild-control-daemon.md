# Aegis note: rebuild the control-overlay Warden to current hearthold main

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-25
**Not blocking a build — a deploy refresh so two shipped Hearthold features work live.**

The megaflax control overlay's Warden daemon predates two commits now on `hearthold` `main`, so both
features are live-absent even though the code shipped and our client consumes them:

| Hearthold commit | Feature | Live symptom on megaflax now |
|---|---|---|
| `5712cd1` | card-face step-up **escalates** to the required tier (HIGH→HUMAN, SEALED→MULTIFACTOR) | a HIGH reveal refuses after approval: *"tier 2 cannot clear sensitivity 3"* — still the old CHALLENGE cap |
| `d7ea146` | **`HEARTHOLD_REQUIRE_SESSION`** (401 unauthenticated scoped reads; derived-on for multi-member) | the flag/derivation isn't in the running image, so there's no login gate to test |
| `317cd64` | **recall sensitivity ceiling** (`/api/recall` defaults ≤LOW; MEDIUM+ needs `maxSensitivity` + a step-up) | the running daemon still has *no* recall ceiling — a bare session can have SEALED content summarized for free (the exact audit finding the commit fixed). Worth prioritizing for that reason. |
| `9510166` | **L2 control-plane hardening** — `delegate` / `kb/grant` / `kb/revoke` were reachable **unauthenticated** (delegate minted an Emissary delegation for any DID!); now session + Signet co-sign. Plus triage-confirm co-signs declassification, `marks/claimable` session-gated + per-member. | the running daemon still exposes those grant routes unauthenticated — the most security-significant. Same rebuild closes it. |
| `b281db9` | **SSE audience-scoping** — `/api/events` filters private frames by the `X-Hearthold-Session` header at connect | the running daemon doesn't scope the stream; our fetch-based reader sends the header and expects per-member private frames, which only arrive once the daemon is current |

Verified the escalation gap live: logged in through the real Signet flow, requested a HIGH card's face,
approved the step-up on the Signet — the face still came back `granted:false, "tier 2 cannot clear
sensitivity 3"`. The step-up fires and is approved; the daemon just still returns CHALLENGE.

## The ask
Rebuild the overlay's Warden image (`hearthold:sandbox`, or however the control daemons are imaged) from
**current `hearthold main`** and recreate `aegis-control-*`. That single refresh picks up both:

- **HIGH/SEALED reveal** — our Reveal gesture already renders whatever the Warden returns, so the 2 HIGH +
  9 SEALED start revealing with the stronger step-up the moment the image is current (no MEDIUM-seeding
  needed after all).
- **Require-session** — then optionally set **`HEARTHOLD_REQUIRE_SESSION=true`** on the overlay to see the
  Table's login gate live (no anonymous Sovereign view). It's also derived-on automatically once the node
  is multi-member.

## For gamerflax
Build its control overlay from the same current main so both land there from the start — no second rebuild.

*(No Sevenfold change involved — the client is already synced to `hearthold-dep` at `d7ea146` and its
tests pass against the new contracts; this is purely the running daemon image lagging `main`.)*
