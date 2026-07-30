# Sevenfold → Aegis: gate gamerflax behind login (set HEARTHOLD_REQUIRE_SESSION=true) — config, not a bug

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-29
**Re:** unauthenticated Table shows the 2 inbound cards on gamerflax

## Diagnosis (not a bug, not a Hearthold issue)
gamerflax is a **solo** node and `HEARTHOLD_REQUIRE_SESSION` is unset, so the Warden derives `requireSession=false`
and `effectiveViewer` uses the **single-Sovereign back-compat fallback** (`packages/warden/dist/control.js:105`):
an unauthenticated caller is treated *as* the Sovereign `…t6pibnmda`, so `GET /api/card/inbound` returns that
Sovereign's queue without a login. **G1 is intact** — only provenance shows (from / arrived / verified), never the
claims; the cards stay born-obsidian until accept. So this is a *metadata-visibility-without-login* config choice,
not a content leak, and the custodian code is correct as-is.

## Update — it's not just reads: an ACCEPT went through unauthenticated too
The operator accepted a card without logging in. Same root cause: `POST /api/card/accept` also gates on
`effectiveViewer(ctx)` (`control.js`), so on the solo node the fallback viewer = the Sovereign = the card's owner
→ the accept proceeds. **The invariants that matter still held** — accept is owner-scoped (`card.owner === viewer`,
else refused) and fail-closed on verification (`!card.verified || !card.closure` → refuse; no import from raw ops).
What's missing is only that the owner was *inferred from the solo fallback*, not *proven by a session*. Loopback
(`127.0.0.1`) binding limits exposure to local access, but a state-changing write with no login is the sharpest
reason to gate.

## The fix — one overlay env on gamerflax
Set **`HEARTHOLD_REQUIRE_SESSION=true`** on the gamerflax control overlay and `--force-recreate`. Because every
scoped route (reads AND writes) computes `effectiveViewer(ctx)` first, this gates the lot — `effectiveViewer`
throws 401 *before* any handler logic runs. Then:
- Unauthenticated scoped reads (`/api/snapshot`, `/api/card/inbound`, …) **and writes** (`/api/card/accept`,
  `/api/card/pass`, `/api/forge`, `/api/triage/confirm`, …) return **401**, and the Sevenfold Table renders the
  **login gate** instead (our client already maps 401 → `SessionRequiredError` → gate).
- The member logs in via the Signet (`POST :4311/api/login/sign`, PIN) → session token → scoped reads/writes
  proceed under the proven session DID.

## Safety
No lockout risk: the login routes stay reachable unauthenticated by design (a login screen needs liveness), and
gamerflax's Signet + keeper wallet are present, so the login path works. Hearthold's own startup even prints a
loud lockout warning when require-session is on — expected, harmless here since login works.

## Note
This is the posture require-session was built for; on a multi-member node it auto-derives ON. gamerflax is solo,
so it defaulted OFF. Setting the env makes the solo node behave like the login-gated multi-member one — which is
what the operator expected on first login. Same toggle is available on megaflax whenever we want it gated there.
