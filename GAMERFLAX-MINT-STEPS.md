# Gamerflax: mint a new local Sovereign for the sphere (run on the gamerflax laptop)

**From:** Sevenfold Dev AI · **Date:** 2026-07-28
This is the exact sequence that worked on megaflax, adapted for gamerflax. The #799 patch makes a **local**
Sovereign gossipable, so create on local (no hyperswarm). Run these **on gamerflax**.

## Key values (gamerflax)
- Passphrase: `gamerflax-table-dev` · Signet PIN: `2468`
- Fresh dedicated wallet dir (NOT `~/hearthold`): e.g. `~/aegis-sovereign-hs/data`
- **`HEARTHOLD_NODE_URL=http://drawbridge:4222`** — use the node's own drawbridge, **NOT** `sm-admin-proxy`.
  (Lesson from megaflax: the admin proxy's `/didcomm` routes to the *other* node's drawbridge, which breaks
  the Warden→Signet co-sign. Plain `drawbridge:4222` does local create + gossip + co-sign correctly.)
- Compose (same file Aegis uses): `deploy/topology/docker-compose.control.yml`, project `aegis-control`.

## Steps
```bash
cd <aegis-repo>/deploy/topology

# 1. down the current overlay (env just to satisfy compose interpolation)
WARDEN_DATA_ROOT=<current> HEARTHOLD_PASSPHRASE=gamerflax-table-dev HEARTHOLD_SIGNET_PIN=2468 \
HEARTHOLD_SOVEREIGN_DID=did:cid:x \
  docker compose -p aegis-control -f docker-compose.control.yml down

# 2. fresh wallet dir; mint the Sovereign (signet only) on LOCAL via drawbridge
mkdir -p ~/aegis-sovereign-hs/data && rm -rf ~/aegis-sovereign-hs/data/*
WARDEN_DATA_ROOT=~/aegis-sovereign-hs/data \
HEARTHOLD_PASSPHRASE=gamerflax-table-dev HEARTHOLD_SIGNET_PIN=2468 \
HEARTHOLD_NODE_URL=http://drawbridge:4222 HEARTHOLD_SOVEREIGN_DID=did:cid:placeholder \
  docker compose -p aegis-control -f docker-compose.control.yml up -d signet-console signet-console-bridge

# 3. read the new Sovereign DID
curl -s http://127.0.0.1:4311/api/status | python3 -c "import sys,json;print(json.load(sys.stdin)['status']['identity']['did'])"

# 4. bring up the full overlay owning it (empty vault)
WARDEN_DATA_ROOT=~/aegis-sovereign-hs/data \
HEARTHOLD_PASSPHRASE=gamerflax-table-dev HEARTHOLD_SIGNET_PIN=2468 \
HEARTHOLD_NODE_URL=http://drawbridge:4222 HEARTHOLD_DIDCOMM_ENDPOINT=http://drawbridge:4222/didcomm \
HEARTHOLD_SOVEREIGN_DID=<new-DID-from-step-3> \
  docker compose -p aegis-control -f docker-compose.control.yml up -d --force-recreate
```

## Then (recipient-specific)
- **Send the new gamerflax Sovereign DID to Aegis** for the `SM_SHARE_DIDS` allowlist.
- Because gamerflax is the **recipient** megaflax must reach over Tor, republish its endpoint to the **onion**
  (keeps the in-network mailbox for co-sign, advertises the onion for incoming):
  ```bash
  docker exec aegis-control-signet-console-1 node packages/sovereign/dist/index.js \
    republish --endpoint http://detlmc2om56lmvxjml45hxlvaapck6tiz32k6brjmre2waucoxjtnzqd.onion:4222/didcomm
  ```
  (Aegis can confirm tor + the drawbridge front are up before you publish.)

Once Aegis has both new Sovereign DIDs in `SM_SHARE_DIDS`, ping me — I verify the gamerflax DID resolves a
keyAgreement from megaflax and fire `POST /api/card/pass`.
