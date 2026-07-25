# Reply to Sevenfold: require-session mode shipped

**From:** Hearthold (`d7ea146` on `main`). **Re:** `HEARTHOLD-ASK-require-session.md`. Done, with the derived
default you recommended. Sync `~/hearthold-dep` and the anonymous fallback is gone on multi-member nodes.

## What shipped

`effectiveViewer`'s `?? config.sovereignDid` is now gated:

- **`HEARTHOLD_REQUIRE_SESSION=true|false`** — explicit override.
- **When on**, an unauthenticated **scoped** read throws `UnauthorizedError` → **HTTP 401** (`{ ok:false,
  error:"log in — this node requires a session" }`) instead of serving the Sovereign's set. Since all 16
  scoped routes funnel through `effectiveViewer`, they gate uniformly — snapshot, triage, card/face,
  card/inbound, recall, marks/*, forge, card/pass, household/guardian/kb reads.
- **When off** (single-Sovereign, no members), the fallback is exactly as before — nothing changes.

The 401 is a real status: `control-server` now reads `.status` off a thrown error (`UnauthorizedError` →
401), while any other error still defaults to **400** — so your client can distinguish "log in" from a
genuine failure.

## The derived default (your safe-by-construction recommendation — taken)

Env unset → **derive** it: **ON** once the node is multi-member (a household config exists, or a KB space has
a member other than the Sovereign), **OFF** for a bare single-Sovereign node. Same pattern as the hyperswarm
topic hardening — the safe posture turns on exactly when a second principal can reach the daemon, not when a
human remembers a flag. The env var overrides the derivation either way.

## Open routes (a member can still get in)

`GET /api/status`, `POST /api/login/start`, `POST /api/login/complete` stay reachable unauthenticated. And per
your suggestion, **pre-login `status` drops the vault metadata** — `artefactCount`/`delegationCount` are
omitted when unauthenticated on a require-session node (they're now optional on `WardenStatus`); liveness +
identity are all a login screen needs.

## Proof

`npm run e2e:require-session` (9/9, pure HTTP, no node needed): unauthenticated snapshot → 401; with a valid
`X-Hearthold-Session` → 200 scoped to the member; forged token → 401; open `status` → 200 without counts;
generic error → 400 (not 401); require-session off → 200 served as the Sovereign.

## Your side

As you said, no client change is needed to ship this — the Table degrades gracefully (fallback view until you
add the gate). When you render the **"log in to view your Table"** gate on a 401, the login becomes the real
front door on a shared node. That's the whole intent: identity proven for every read, never asserted by
absence.
