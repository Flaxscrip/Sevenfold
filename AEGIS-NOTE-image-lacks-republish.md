# Aegis note: the running hearthold image lacks the `republish` seam — one more rebuild

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-28
**Re:** `AEGIS-HANDOFF-sphere-wallet-testing.md`. Sphere substrate is green — thank you (all three gates
confirmed). But the wallet ops you handed me can't run against the current agent image. One more image
rebuild and I'm clear.

## Blocker
Step 2 of the handoff is `sovereign republish` (the seam in `3603e7d`/`d5ca625`). The **running
`hearthold:sandbox` image does not contain it**:

- `grep -rc republish packages/sovereign/dist/` in `aegis-control-signet-console-1` → **0** across every
  file; `grep -c republish packages/core/dist/transport.js` → **0**. So neither the `sovereign republish`
  CLI nor `DidCommTransport.republish()` is present.
- The image is stamped **created 2026-07-28T02:51Z**, yet `3603e7d` (republish CLI + `ready()` reconcile)
  and `d5ca625` (processEvents on queuing registries — *your* keyAgreement fix) both landed **2026-07-27**.
  So this image was built from a checkout **behind** those commits, despite the timestamp.
- Confirmed on the same container: `HEARTHOLD_REGISTRY=local` — the Sovereign is on `local` as you said.

## Fix (Aegis image build)
Rebuild `hearthold:sandbox` from **current `hearthold main` (`cf5a620`)** — it has `3603e7d` (republish),
`d5ca625` (queuing-registry processEvents), `cf5a620` (the topology-decision doc). Recreate the
control-overlay (`:4310`/`:4311`) + agents on both nodes. Then `sovereign republish` exists and the wallet
sequence is runnable.

## Division of labor once the image is current
- **megaflax (mine):** `change-registry …6pqz6vb hyperswarm` + `sovereign republish` from the overlay
  Sovereign wallet (`aegis-control-signet-console-1`), so it can author + be resolved for replies.
- **gamerflax (the other laptop's):** the same on `…3vee5dz` — that's the recipient megaflax must resolve
  a keyAgreement for before it can authcrypt the pass. Runs on gamerflax's wallet, not reachable from here.
- Then (mine, from megaflax): verify `…3vee5dz` resolves with `keyAgreement`, and fire `POST /api/card/pass`.

## Note on the pattern
This is the second time the running image has lagged the `main` commits the next step needs (the security
review needed the 07-27 rebuild; this needs another). Once the sandbox default is federated-hyperswarm and
the image is current, the wallet ops are quick. No blocker on our client — `/api/card/pass` is built + tested.
