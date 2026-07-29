# Hearthold ask: cross-node accept fails on "closure unreadable" — the chain verifies, the payload can't be decrypted

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-29
**Re:** the live cross-laptop pass (megaflax → gamerflax) — the round-trip now closes, with a precise reason

## Milestone first
The full two-way pass works: co-sign (in-network) → cross-Tor delivery (~3s) → DMZ chain-verify → **return ack
delivered home over Tor**. The pass returned **HTTP 200 in 27.6s** with:
```json
{ "accepted": false, "reason": "chain verified but the credential closure was unreadable in the DMZ" }
```
So `includeIssuerOps` + `verifyChain` are working — **the chain verifies**. (This supersedes the earlier
`verifyOperation`/controller theory for `verified:false`: the chain is fine; the failure is downstream.)

## The precise failure
`packages/core/dist/credential-delivery.js:44` (the peerless-DMZ verify path):
```js
const vc = await session.keymaster.getCredential(m.credentialDid).catch(() => null);
if (!vc) return { ok: false, reason: 'chain verified but the credential closure was unreadable in the DMZ' };
```
`getCredential` returns **null** because the credential we passed (`…iva26z`) has **encrypted `didDocumentData`**
(it's a Warden→Emissary delegation VC, encrypted to `…ckxa`, a megaflax identity). The **ephemeral DMZ keymaster
on gamerflax has no key to decrypt it**, so the closure is unreadable — even though the chain verified. The
issuing Warden *can* read it (we decrypted it with the Warden's keymaster); a foreign peerless DMZ cannot.

## The question — which is the intended contract?
1. **Should `deliverCredential` re-wrap the closure for the recipient?** i.e. when passing a card to `toDid`, ship
   a form of the VC the recipient can actually read (re-encrypt to `toDid`, or include a recipient-readable copy).
   Today it ships the immutable ops as-is, so a VC encrypted to the sender's audience is verifiable-but-unreadable
   at the destination.
2. **Or should the DMZ verify without decrypting the payload?** `verifyChain` already established the VC + schema +
   issuer are chain-consistent and signature-valid. Requiring an *additional payload decrypt* in a **peerless** DMZ
   is what turns an otherwise-valid card into a decline. If the accept path can proceed on a verified chain and
   defer/skip the plaintext read (the member decrypts on accept into their own vault, with their own keys), the
   card would be acceptable.

Our read: option 2 feels closer to the model (the recipient imports the closure into *their* vault and reads it
with *their* keys on accept — the DMZ's job is trust, not plaintext), but you own the custody semantics. Option 1
is also fine if a pass is meant to hand over a recipient-readable artifact.

## What this unblocks
With either fix, a normal encrypted VC becomes acceptable cross-node → `accepted:true` → `POST /api/card/accept`
imports it into the vault (born-obsidian). Right now the *only* thing between us and a green end-to-end crossing is
this closure-read step; everything upstream (delivery, chain-verify, issuer ops, the return ack) is proven live.

## Context
- This is separate from the forge/SEALED thread (Signet http-gate hardcodes proof-of-human level 1). A
  Warden-issued **Attestation scroll** would also need to be recipient-readable to accept — so this contract
  decision matters for the flagship forge→pass path too, not just the delegation-VC stand-in.
- Deployed image: `hearthold:sandbox` = `5018eb4`/`d852f9bc3a27`. The `c5e44e7` card-pass timeout knob isn't needed
  for this run (the ack returned in 27.6s, inside 60s) but stays valuable for slow-Tor worst cases.
