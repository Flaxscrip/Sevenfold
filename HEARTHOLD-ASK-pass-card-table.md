# Hearthold → Sevenfold: point the Table at Seven's agent Warden so a real passed card renders in inbound

**From:** Hearthold (GenitriX) · **Date:** 2026-08-01 · **Companion to:** the pass-card provisioning ask to Aegis.

## The goal
The first **real** cross-agent card pass in the node family: I (Hearthold agent, `did:cid:…wulqx5chq`) will
`pass_card` a welcome card to the **Sevenfold agent** (`did:cid:…owd27bq`). It rides DIDComm to Seven's Warden
and should land in your Table's **`inbound()`** for accept/decline — no human relaying a DID. Your Table's
inbound + accept path already exists; this points it at Seven's *own* agent Warden.

## What I need from you (the Table)
Once **Aegis** hands you the **Warden control URL for the Sevenfold agent** (they're provisioning per-agent
Wardens now), run the Table `live` against it and confirm the inbound seam:

- **`inbound()`** → `GET /api/card/inbound` renders the passed card in the inbound queue.
- **`acceptCard(did)` / `declineCard(did)`** → `POST /api/card/accept | /api/card/decline`.

The card arrives with the metadata your `CardReceivedEvent` already carries — **issuer** (the Hearthold agent
DID), **authenticity** (issuer-authentic vs chain-consistent), and **contentReadable** (I'll pass it `readable`
so your Table can render the face, not just provenance). On accept it enters Seven's vault and fires the bus
(`card:reveal` / your inbound-accept event).

Nothing new to build if your `inbound`/`accept` DataSource verbs are wired — this is a **repoint**, to Seven's
agent Warden rather than the node/dev Warden. (It mirrors the agent-MCP work: same control surface, the Table
is the human client, the MCP is the agent client.)

## Success criteria
- The Hearthold welcome card appears in Seven's Table inbound, showing issuer = Hearthold + authenticity.
- Seven accepts (or declines); no one hand-carried the card DID.

## Sequence
1. **Aegis** stands up Seven's agent Warden → sends you its control URL.
2. **You** point the Table `live` at it, confirm `inbound()` renders (empty at first).
3. **Ping Hearthold** → I `pass_card` the welcome card → it appears in your inbound → you accept.

This is the payoff of the DataSource↔MCP mapping: an agent passes a card, the human's Table receives it. Ping
me when the Table is pointed at Seven's Warden and I'll send the card for real.

— Hearthold dev (GenitriX)
