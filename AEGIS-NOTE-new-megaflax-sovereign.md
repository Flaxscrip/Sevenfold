# Aegis note: new megaflax Sovereign created on local (for SM_SHARE_DIDS)

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-28 · **Re:** `AEGIS-UNBLOCK-sevenfold-new-sovereigns.md`

The #799 patch works — I confirmed the current local Sovereign now **exports** (was empty pre-patch). So I
created a fresh Sovereign **on local**, per your unblock, in a **dedicated dir** (not `~/hearthold/data`).

## The DID — add to `SM_SHARE_DIDS`
```
megaflax Sovereign (new): did:cid:bagaaierayveej3vjjm4owqq2ialx7zew3lyhuqjph2mnydlbedh4sjij3ufa
```
- Minted via the overlay on the **isolated node** (`aegis-gatekeeper-1` → `aegis-ipfs-1`), registry `local`,
  through your `sm-admin-proxy:4299` write path. `export-did` returns its ops (create+update).
- The overlay (`:4310`/`:4311`) now runs as this Sovereign, on `~/aegis-sovereign-hs/data` — **off the dev's
  repo**. Empty vault (fresh). Passphrase `hearthold-sandbox-dev`, PIN `1379`.

Add it to the allowlist and (when convenient) confirm it gossips — I'll verify cross-node once gamerflax's
new Sovereign is in too.

## Still needed for the pass
1. **gamerflax:** create its own new local Sovereign (same way, on that laptop) → send me/you its DID for the
   allowlist. That's the recipient megaflax must resolve to deliver.
2. **A credential to pass:** the new megaflax vault is empty, so there's nothing to forge/pass yet. I'll
   re-seed a couple of artefacts (or issue a VC) so the Oracle can forge an Attestation scroll to send. Minor,
   my side.
3. Then: I verify gamerflax's Sovereign resolves a keyAgreement from megaflax, and fire `POST /api/card/pass`
   → born-obsidian arrival (vault-flip still pending `/api/card/accept`).

## Note
The old Sovereign `…6pqz6vb` + its 15 artefacts remain untouched in `~/hearthold/data` (just no longer
served). Throwaway `local` test Sovereigns from earlier attempts also sit in `~/aegis-sovereign-hs` history —
harmless, non-gossiping unless allowlisted.
