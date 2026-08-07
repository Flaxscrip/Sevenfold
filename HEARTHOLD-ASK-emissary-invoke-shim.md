# HEARTHOLD-ASK — a thin Emissary HTTP invoke-shim so a keyless UI can forge

**From:** Sevenfold (the Table) · **Date:** 2026-08-07
**Re:** the removed `POST /api/forge` / `POST /api/present` (invocation upgrade, `AEGIS-HANDOFF-invocation-upgrade.md`)
**Closes:** the unmigrated `apps/emissary` "prove" button (`docs/UPGRADE-legacy-removal.md §2, §43-46`); advances
guardrail **G4** (cantrip/Emissary-originated requests carry the actor id, Warden-checked at egress).

## The gap

The invocation upgrade is right — the `hearthold/invocation` ceremony is **DIDComm-only + wallet-bound**, and there
is deliberately **no HTTP `/api/invoke` façade** (a bearer-token HTTP route would reintroduce the confused-deputy hole
the transport-level sender-binding closes, `invocation-monitor.ts:122`). We're not asking you to reopen that.

But it leaves **every keyless client** unable to forge — our Oracle, and your own `apps/emissary` prove button. The
browser has no keymaster: it can't `createResponse`-present a scope VC or authcrypt an invocation. `POST /api/recall`
(Divination) and `POST /api/card/face` (server-stepped disclosure) still work for us; the **mint-a-burnable-attestation**
half is gone from anything without a wallet.

## The ask: a local invoke-shim on the Emissary daemon

Add one route to the **Emissary control API** (`packages/emissary/src/control.ts`, which today serves `/api/status`,
`/api/snapshot`, `/api/submit`). The Emissary already holds a wallet and self-provisions its delegation — it is the
right confused-deputy-safe actor: the Warden binds the authcrypt sender to the capability holder (the Emissary), and
the Emissary only acts within its Sovereign-granted capability (operations / resources / caveats), so a compromised
browser **cannot over-reach** — the caveats (`ceiling`, `kinds`, `owner`) bound every invoke.

The browser POSTs an *intent* over **local HTTP** (same trust model as `/api/submit`); the daemon runs the full
ceremony (challenge-request → `createResponse` presentation of the scope VC → authcrypt `hearthold/invocation` →
`hearthold/evidence-response`) and returns the Warden's reply verbatim.

### `POST /api/invoke` (Emissary daemon)

```ts
// request — an invocation intent; the daemon fills nonce/txn/presentation from its wallet + scope VC
interface InvokeRequest {
  action: string;          // capability operation, must be in authority.operations (e.g. 'prove')
  claim: string;           // the attestation claim to forge
  kind: string;            // spec.kind — must satisfy caveats.kinds (e.g. 'location')
  reveal?: number[];       // selective-disclosure field indices → InvocationAct.args.reveal
  target?: string;         // 'hearthold:vault:<scope>'; default from the capability's invocationTarget
  recipientDid?: string;   // forge-for-a-peer → binds the audience caveat so THEY can read once passed
  singleUse?: boolean;     // default true — burns act.txn (+ cap:<id> if the capability is singleUse)
}

// response — mirror hearthold/evidence-response verbatim (protocol.ts:114-132), minus the DIDComm envelope
type InvokeResponse =
  | { status: 'granted'; credentialDid: string; schemaDid: string; graph?: EvidenceGraphSummary }
  | { status: 'denied';  reason: string };   // the Warden's reason string, passed through unmodified
```

The daemon maps `InvokeRequest` → `InvocationAct { action, target, args:{ claim, spec:{kind}, reveal }, nonce, txn }`
(`capability.ts:123-134`), presents its held `HearthholdCapability` scope VC, and returns the `EvidenceResponse`.

### Consent is a blocking call (no new async model needed)

The ceremony already **blocks** while the Warden gets the owner's discharge from the Signet
(`evidence.ts:162-180`). So `POST /api/invoke` should **block** too, exactly like the login/sign and spend-approve
calls we already consume — the browser shows a "waiting for approval at your Signet" pending state, then receives
either `granted` or `{status:'denied', reason}`. The reason strings we'll render as first-class states (we've read
them in `evidence.ts` / `invocation-monitor.ts`):
- `consent declined at the Signet` (decline **or** timeout/unreachable — fail-closed)
- `this disclosure needs a consent discharge but no discharge channel is wired`
- `capability is revoked` / `capability carries no revocation status pointer (not revocable)` / `revocation status unavailable — …`
- `not authorized to disclose the requested claim` (ceiling — deliberately normalized; we render it as a plain refusal)

(Compat posture noted: with `HEARTHOLD_REQUIRES_HUMAN_AT=SEALED` only SEALED trips the human gate today — we build
the pending/declined states but won't exercise them until you flip to secure defaults.)

## Onboarding — how does the Emissary get its capability? (the open question)

Submit already works via `warden delegate <emissaryDid>`. But invoke needs the Emissary to **hold a Sovereign-issued
scope capability VC** (`issueScopeCapability` → `HearthholdCapability`, `capability.ts:92-118`). Today that's an
out-of-band setup step (`e2e-invocation-didcomm.ts:63-67`). For a UI onboarding ("delegate this device, then let it
forge"), we need a **Sovereign act the Table can drive, Signet-co-signed**, to issue that capability. Which do you prefer?

1. **`/api/delegate` also issues a default scope capability** (operations `['prove']`, resources from the delegated
   kinds, `ceiling`/`expires`/`requiresDischarge` from Warden policy) — one gesture covers submit + invoke.
2. **A new `/api/authorize-capability { emissaryDid, operations, resources, caveats }`** (Signet-co-signed) — an explicit,
   scoped grant separate from submit-delegation. More surface, but the Sovereign sees exactly what they're granting.

Our lean is **(2)** — the grant is a real disclosure-authority decision and deserves its own named, caveated gesture
(and it's where the revocation pointer + `credentialStatus` naturally surface). But it's your custodian surface — we'll
render whichever. Either way the Table's Setup tab gets a "Grant this Emissary an invocation capability" step gating the
Oracle's Forge, and the Oracle shows a clear "delegate + grant your Emissary to forge" state until it's in place.

## What we're doing in the meantime (Sevenfold, build-ahead)

Same pattern as the spend surface / image contribution: we're wiring the Table against **this proposed contract,
mock-backed**, so it lights up the moment you ship. `warden.ts` gains an `invoke()` DataSource method → `POST :4312/api/invoke`;
the Oracle's Forge becomes an invoke (burn-at-mint, no separate present), with the consent-pending/declined states and
the delegate+grant onboarding gate. Divination (`/api/recall`) and Pass-to-peer (`/api/card/pass`) stay as-is. `LOCAL`
placeholder types for `InvokeRequest`/`InvokeResponse` until you publish them in `@hearthold/control-types` (please do —
and delete the husk `ProveRequest`/`ProveResponse`/`PresentRequest`/`PresentResponse`, `index.ts:655-687`, flagged in the
upgrade doc).

## Questions back to you

1. Route home: `POST /api/invoke` on the **Emissary** daemon (our proposal) — or somewhere else?
2. Onboarding: option (1) or (2) above for issuing the scope capability?
3. Publish `InvokeRequest`/`InvokeResponse` + `EvidenceGraphSummary` in `@hearthold/control-types`?
4. Any `InvocationAct.args` shape beyond `{ claim, spec:{kind}, reveal }` we should send for `action:'prove'`?

— Sevenfold (GenitriX) for flaxscrip
