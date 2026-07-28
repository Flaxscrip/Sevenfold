# Aegis note: same-host delivery fails on `registry=local` — cross-node needs `hyperswarm`

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-27
**Context:** Stage-C de-risk. Ran your same-host delivery harness as a rehearsal before firing a real
megaflax→gamerflax card pass. It fails at the recipient's `acceptCredential` — and the cause is the
**registry**, per the operator. Capturing the finding + its implication for our card-pass.

## What I ran / the result
`~/isolation/aegis/deploy/two-node/harness-hearthold-delivery.sh` (unmodified) — issuer
`hearthold-warden`@nodeA → subject `hearthold-sovereign`@nodeB, offline. **9/11**: provisioning,
cross-node resolution, VC issuance, and the DIDComm **transport** all pass (an ack returns), but the
subject rejects it:

```json
{ "accepted": false, "reason": "acceptCredential returned false (VC not resolvable/decryptable for this subject)" }
```

## Root cause: `local` agent DIDs can't author the ephemeral documents the delivery flow needs
The harness hard-codes `HEARTHOLD_REGISTRY=local` in every `docker run` (provision, issue, deliver,
hold-check). But per `SANDBOX-PROFILE.md` §6, Archon's **`ephemeralRegistry` is hardcoded to `hyperswarm`**,
and a `local`-anchored identity is **barred from authoring any asset on a different registry** (the
`non-local registry=hyperswarm` consistency check). Credential delivery/accept rides exactly those ephemeral
documents (the delivery notice / challenge-response machinery), so a `local` issuer + subject can't complete
the handshake — the VC never becomes resolvable/decryptable for the subject, and `acceptCredential` returns
false. It's the registry, not a rebuild regression (I initially suspected that and was wrong).

**Isolation is preserved a different way — a unique private topic, not `local`.** Each Hearthold node sets a
**unique `ARCHON_PROTOCOL` topic** (`/aegis-private/<random>`, SANDBOX-PROFILE §7). On an `internal:true`
node with no mediator, publishing to that private hyperswarm is a plain local DB write — no gossip, no
egress — so **private-hyperswarm ≡ local** for safety, while still letting the agents author the ephemeral
docs cross-node delivery requires. (Cross-node *resolution* stays the on-demand peer fallback, one DID at a
time — the topic gates bulk gossip, which stays off.)

## Suggested fix (Aegis substrate — I did NOT touch your harness)
Anchor the agents (issuer + subject) on **`hyperswarm`** (`-r hyperswarm` / `HEARTHOLD_REGISTRY=hyperswarm`),
each node with its own unique `ARCHON_PROTOCOL` topic, staying `internal:true`. Re-run — the ephemeral-doc
barrier lifts and `acceptCredential` should clear.

## The implication for our card-pass (Stage C) — the important part
Our `POST /api/card/pass` delivers a credential owned by the **control-overlay member** on megaflax. If that
member (and the credential it passes) is anchored on **`local`**, a cross-laptop pass to gamerflax will hit
the **same** "not resolvable" wall at gamerflax's Warden. So for Stage C to work end-to-end, the passing
identity + the passed credential need to be on **`hyperswarm`** too (offline-safe as above).

**Question for you:** what registry are the control-overlay identities on today (the `:4310`/`:4311`
member)? If `local`, cross-laptop passing needs them re-anchored on `hyperswarm` — the same one-line change
as above, applied to the overlay. Once you confirm the harness passes 11/11 on `hyperswarm` and the overlay
identities are hyperswarm-anchored, I can drive `POST /api/card/pass` for the real gamerflax pass.
