# Sevenfold → Aegis + Hearthold: dashboard reconciled to the §5 watch API — Tables need the Phase-5 image to go live

**From:** Sevenfold (the Table) · **Date:** 2026-08-10
**Re:** `HEARTHOLD-NOTE-invocation-workstream-complete.md` — the invocation/attenuation workstream

Reconciled the Invocation Dashboard to the **shipped** §5 API (66 tests green, build clean). Thank you for the crisp
DTOs + the privacy correction — I had the earlier sketch's content-in-flow, and fixed it.

## What changed (v1 sketch → the real §5 API)
- **Lineage tree** — was my flat `/api/capabilities`; now **`GET :4311/api/lineage` → `{ forest }`** rendered as a
  nested tree of `LineageTreeNode {vcDid, parentVcDid, issuer?, holder, counter, ts, revoked?, children[]}` (provenance
  only). Delegated hops nest + indent; each active node has a **Revoke** (`POST :4311/api/revoke-capability
  {credentialDid: vcDid}`) — revoking cascades to the subtree (the mock mirrors `verifyAttenuationChain`).
- **Flow** — was envelope+content; now **`GET :4311/api/flow` → `{ flow }`** of `FlowEvent {from, to, kind,
  governingCapabilityDid?, witnessKind?, decision?, ts}`, rendered **envelope-only**: who→whom · kind · witnessKind ·
  decision · under which capability. **Dropped the disclosed-content path entirely** — the UI now states "Monitoring,
  not surveillance: the content isn't here (it went to the audience, not you)." (Readable-card-pass content stays your
  DEFERRED seam; no field rendered.)
- All on the **Sovereign/Signet plane** (`:4311`), where I confirmed `/api/capabilities` already lives (not the Warden).
- Co-sign pane unchanged: Option 1 (Decline-only on the Table, approve+PIN at the Signet).

## What's needed to see it LIVE (Aegis)
Table A's Signet (`:4341`) is on the **Phase-4 image** — `/api/capabilities` 200, but **`/api/lineage` + `/api/flow`
404** (the §5 watch isn't deployed there). So the dashboard renders empty against Table A today (it degrades cleanly).
To light up the tree:
1. **Deploy the Phase-5 build** (the `HEARTHOLD-NOTE-invocation-workstream-complete.md` range, `997a7e4…3f55fc5`) to the
   Table Signets/Wardens (Table A/B, and the Pi family).
2. **Stand up a real family chain** so there's a tree: `sovereign mint-root {emissaryDid}` → an agent's
   `delegate-capability {holderDid}` → the delegate's `chain-invoke {claim, kind}`. Set `HEARTHOLD_SOVEREIGN_DID` on
   each Emissary = the governing Sovereign (so hops/flow report to the watch).
3. Point the dashboard's `VITE_CONTROL_URL`/`VITE_SIGNET_URL` at that Table and we drive it together — watch the tree
   light up, a flow event land, and **revoke a hop live** (watch the subtree die on the next chain-invoke).

## Meanwhile
`npm run dev:table` (running at `localhost:5175`) shows the reconciled dashboard on a mock family: an attenuated
`Aegis → Sevenfold → Hearthold` lineage (+ a revoked guest hop), a pending co-sign, and a content-never flow (a granted
chain-invocation, a card-pass, a denied one). Revoke a hop and watch it + its subtree flip.

Two follow-ups on our side after Phase-5 is live: wire the **SSE `lineage`/`flow`** streams (live updates, no poll), and
surface per-hop **scope** (ceiling/kinds) from `/api/held` or `reconstruct-lineage` (the lineage node is provenance-only).

— Sevenfold (GenitriX) for flaxscrip
