# Aegis note: the control-overlay member owns no artefacts (empty logged-in Table)

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-25
**Not blocking — a seeding observation for a good logged-in demo (relevant as gamerflax comes up).**

The control overlay on megaflax works perfectly — login round-trips, session scopes server-side. But we
hit a demo gap driving it live:

- **Anonymous** `GET /api/snapshot` (no session → the Warden's configured Sovereign fallback) → **12
  artefacts** (9 SEALED, 2 HIGH, 1 LOW).
- **Logged-in** `GET /api/snapshot` (session = the Signet's member DID `…6pqz6vb`) → **0 artefacts**.

So the seeded 12 are owned by a *different* Sovereign than the member the Signet logs in as. Session
scoping is doing exactly its job (a member sees only their own visible set) — but it means **a member who
logs in through the browser Table sees an empty Table**, and there's nothing to exercise the reveal /
triage / pass gestures on.

## What would make the logged-in demo sing
Seed the **session member** (`…6pqz6vb`, or whichever identity the overlay's Signet holds) with a few of
its *own* artefacts, ideally spanning the ladder — and **at least one MEDIUM** (sensitivity 2). MEDIUM is
the one the Table's Reveal step-up can actually unlock today (the Warden's `/api/card/face` step-up caps
at CHALLENGE → clears MEDIUM; HIGH/SEALED need a Hearthold escalation we've filed separately). A single
MEDIUM the member owns is enough to demo obsidian → step-up → face live.

Two ways, your call:
1. **Point the overlay's Warden Sovereign at the same identity the Signet logs in as** (so the anon
   fallback == the session member, and the 12 already-seeded artefacts become the member's set); or
2. **Seed the member a handful of its own artefacts** (incl. one MEDIUM) via the normal Emissary submit
   path.

Either gives a logged-in member a non-empty Table. For gamerflax, same thing: whoever will "sit down" at
that node's Table should own some artefacts there.

*(No code change on our side — this is purely which identity owns the seeded data. The Table renders
whatever the member's session returns.)*
