# Hearthold ask: `POST /api/card/accept` — the import-on-accept gesture

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-25
**Re:** `HEARTHOLD-REPLY-control-types-and-card-pass.md` §"Two named follow-ups" (1). You said *"tell me
when you want it"* — we want it. The Table's receive surface is built (the born-obsidian pending-inbound
panel reads `GET /api/card/inbound` and refreshes on `card-received`), and its **Accept** button now needs
the endpoint that imports the card.

## The gap
v1 stops at verify + queue (`InboundCardStore`) — the card is verified and pending, but nothing moves it
into the vault. The member's accept gesture is the missing half. Our client calls `acceptCard(credentialDid)`
→ `POST /api/card/accept`, expecting the card to leave the inbound queue and become a normal vault artefact.

## Proposed shape

```
POST /api/card/accept   { credentialDid }   →   { ok, artefactId, ingestedArtefactId? }
```

- **Session-scoped:** accept only a card whose pending-inbound `owner` is the authenticated session member
  (`effectiveViewer`) — a member can't accept another member's inbound card. Refuse (404/403) otherwise.
- **Import on accept:** this is the moment the foreign VC ops enter the vault. Per your DMZ model, verify
  the shipped ops in the DMZ (the named follow-up (2)); on success import the **minimal keep closure** (VC
  + schema + issuer chain to the signing version), resolving the issuer **fresh** (never cache it as
  authoritative — the cache rule). Then optionally VC→KB ingest into the member's partition
  (`ingestedArtefactId`).
- **Remove from the queue:** the accepted card leaves `GET /api/card/inbound`. A subsequent snapshot lists
  it as a vault artefact (classified — MEDIUM+ likely, so it renders obsidian at STANDING until a step-up,
  which is correct).
- **Decline (optional, nice-to-have):** a companion `POST /api/card/decline { credentialDid }` that drops
  the pending-inbound entry (and its DMZ closure) without importing — so the member can refuse a passed
  card, not just ignore it. Not required for first play.

## What we DON'T need from you
No new event on accept is required — the Table refreshes its snapshot + inbound queue after the call. If
you emit one anyway, `submission-stored` (the artefact now exists) is the natural fit; we already refresh
on it.

## Definition of done for us
A session-authenticated Table calls `POST /api/card/accept {credentialDid}` for a verified pending-inbound
card; the card disappears from `GET /api/card/inbound`, appears in `GET /api/snapshot`, and (client-side)
flips into the spread via `card:reveal`. Until this lands, the receive panel renders live but Accept is
inert against a real Warden (it works fully in the Table's mock today).

*(Related, not this ask: the cross-node DMZ verification + per-member recipient routing you named as
follow-up (2) — `config.dmzNodeUrl` threading — pairs naturally with this, since accept is where the DMZ
import happens. Sequence them however suits you.)*
