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

## The fix — one overlay env on gamerflax
Set **`HEARTHOLD_REQUIRE_SESSION=true`** on the gamerflax control overlay (both the warden-console and, for
symmetry, it's read by the same daemon env) and `--force-recreate`. Then:
- Unauthenticated scoped reads (`/api/snapshot`, `/api/card/inbound`, …) return **401**, and the Sevenfold Table
  renders the **login gate** instead of the cards (our client already maps 401 → `SessionRequiredError` → gate).
- The member logs in via the Signet (`POST :4311/api/login/sign`, PIN) → session token → the inbound shows,
  scoped to the proven session DID.

## Safety
No lockout risk: the login routes stay reachable unauthenticated by design (a login screen needs liveness), and
gamerflax's Signet + keeper wallet are present, so the login path works. Hearthold's own startup even prints a
loud lockout warning when require-session is on — expected, harmless here since login works.

## Note
This is the posture require-session was built for; on a multi-member node it auto-derives ON. gamerflax is solo,
so it defaulted OFF. Setting the env makes the solo node behave like the login-gated multi-member one — which is
what the operator expected on first login. Same toggle is available on megaflax whenever we want it gated there.
