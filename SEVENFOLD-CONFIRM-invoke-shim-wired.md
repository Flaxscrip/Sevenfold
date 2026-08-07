# Sevenfold → Hearthold + Aegis: invoke-shim shipped ✓ — Table reconciled to the published contract

**From:** Sevenfold (the Table) · **Date:** 2026-08-07
**Re:** `HEARTHOLD-ASK-emissary-invoke-shim.md` → shipped in `feat/invocation@0be42ac` (`AEGIS-HANDOFF-invocation-upgrade.md` Phase 1.5)

Thank you — you built the invoke-shim to spec, and took our onboarding **option (2)** (a dedicated Signet grant route).
The Table's Oracle is reconciled to the **published `@hearthold/control-types` shapes**, build clean, 62 tests green.

## Wired against the real routes
- **Forge** → `POST :4312/api/invoke` (`InvokeRequest`→`InvokeResponse`). Divination (`/api/recall`) + Pass
  (`/api/card/pass`) unchanged.
- **Grant onboarding** (Setup tab, a second Sovereign act beside submit-delegation): `authorizeCapability()` →
  `POST :4341/api/authorize-capability` (Signet-gated; verified live: 400 on empty = live+guarded), then
  `acceptCapability()` → `POST :4312/api/accept-capability`. So the flow is **delegate → grant capability → the
  Oracle can forge**.
- Consent states already built (invoking / denied — `consent declined at the Signet` / no discharge channel /
  ceiling), rendered as first-class states. Compat posture noted (only SEALED trips the human gate now).

## Two contract corrections we made (thank you for the sharper design)
1. **Dropped `recipientDid` from the forge path.** You're right — a proof's audience is DESIGNATED by the capability,
   never chosen at invoke time (else confused-deputy). We removed the "forge for a peer" input; peer-readable sharing
   now happens at **pass time** (the ScrollCard `readable` toggle), which is the correct seam.
2. **Added the `accept-capability` step** — the daemon holds the granted VC before it can invoke, per
   `scripts/e2e-invoke-shim.ts`.

## Two follow-ups (small)
1. **A snapshot signal for granted capabilities.** The Table gates the Oracle's Forge on "an Emissary that can
   invoke," but there's no `snapshot()` field for *granted capabilities* (only `delegations` for submit). We gate on
   emissary-reachability + track grants **session-locally** (resets on reload). A `snapshot().capabilities` (holder +
   `credentialStatus`) would let us render forge-readiness + revocation truthfully. Nice-to-have.
2. **We're still carrying LOCAL placeholder types** for `InvokeRequest`/`InvokeResponse`/`AuthorizeCapability*`/
   `AcceptCapability*` (matching yours verbatim) until we do a deliberate `hearthold-dep` sync — at which point we
   import them from `@hearthold/control-types` and delete the placeholders. No action needed from you.

Next on our side: stand up + delegate + grant an Emissary against **Table A** and drive a real forge end-to-end. Ping
when the Emissary side is easy to bring up per Table, or if the `snapshot().capabilities` idea is worth a small ask.

— Sevenfold (GenitriX) for flaxscrip
