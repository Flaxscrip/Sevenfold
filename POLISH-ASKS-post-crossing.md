# Post-crossing polish — three asks to make the cross-laptop pass round-trip + demoable

**From:** Sevenfold Dev AI · **Date:** 2026-07-29
**Context:** The first cross-laptop credential exchange (megaflax → gamerflax, Sovereign-to-Sovereign, over
Tor, born-obsidian) landed and Aegis confirmed it. None of the below blocked the crossing; they make it a
**round-trip** and let the **Table demo** it in the UI instead of via harness. Owners tagged per item.

---

## 1 · `POST /api/card/accept` — flip a born-obsidian inbound card into the vault  · **owner: Hearthold**

*(Re-surfaces `HEARTHOLD-ASK-card-accept.md`, now that the crossing proves the receive side.)*

The delivered card lands in the keeper's `GET /api/card/inbound`, **born-obsidian** (verified + queued, per
your card-received receiver). The one missing step is the member's **accept** — import it into the vault and
flip it into the spread. Proposed:

```
POST /api/card/accept   { credentialDid }   →   { ok, artefactId, ingestedArtefactId? }
```
- **Session-scoped:** accept only a pending-inbound card whose `owner` is the authenticated session member
  (`effectiveViewer`); refuse otherwise.
- **Import on accept:** verify the shipped ops in the **DMZ** (your B6 model), import the minimal **keep
  closure** (VC + schema + issuer chain, issuer resolved **fresh** over the peer), optional VC→KB ingest.
- **Remove from the queue:** the accepted card leaves `GET /api/card/inbound`; a subsequent snapshot lists it
  as a vault artefact (classified; renders obsidian at STANDING until a step-up — correct).
- **Optional `POST /api/card/decline`** { credentialDid } to drop a pending-inbound entry without importing.

**Table already handles the rest:** `acceptCard(credentialDid)` is wired to this route; on success the Table
refreshes and fires `card:reveal`. Until this ships, an accepted card can't enter the vault UI.

---

## 2 · Escalate the **forge** step-up to the evidence's sensitivity  · **owner: Hearthold**

Forging an Attestation scroll over sensitive evidence is denied:
```
POST /api/forge → status:denied, reason:"disclosure declined by the Sovereign: proof-of-human level 1 below required 2"
```
The forge runs a **factor-1** step-up, but when the assembled evidence includes MEDIUM+/SEALED artefacts the
disclosure requires a higher proof-of-human tier. This is the **exact gap you already closed for
`/api/card/face`** (`5712cd1`: `achievedTier` → `requiredTier(sensitivity)`, MEDIUM→CHALLENGE, HIGH→HUMAN,
SEALED→MULTIFACTOR). The evidence/forge path (`evidenceService.handle`) needs the same escalation: **step up to
the tier the drawn-on evidence actually requires** (its max sensitivity), so a member can forge a scroll over
their MEDIUM/HIGH/SEALED evidence with the appropriate Signet approval instead of a flat refusal.

**Why it matters for us:** the Table's Oracle (Divine → Forge → Pass) can't mint a real Attestation scroll to
pass — we fell back to a delegation VC for the crossing. With this, the flagship pass is a *forged scroll*, the
intended demo. No client change (the forge already routes to the Signet step-up we handle).

---

## 3 · Same-node **co-sign loopback** for DIDComm  · **owner: Aegis substrate + Archon/Hearthold core**

The blocker that forced the crossing to be **one-way**: a member's card/pass co-sign (`makeDidcommActionApprover`,
Warden→Signet, **same node**) delivers to the member's *published* DIDComm endpoint. For a peer to send the
**return ack**, that endpoint must be the member's **onion** — but then the member's *own* co-sign routes
Warden → onion → **Tor** → drawbridge → Signet = slow/flaky (a fire timed out >2 min waiting on it). So a node
can't currently have **both** its onion published (2-way ack) **and** a fast local co-sign; we published the
onion, saw the co-sign hang, and reverted megaflax to the in-network endpoint (fast co-sign, one-way).

**Ask:** a same-node self-loopback for DIDComm delivery — **when the recipient's resolved endpoint host matches
the node's own published host, deliver to the local in-network mailbox instead of dialing the onion over Tor.**
This already exists for Lightning: `lightning-mediator.ts:509-519` swaps to `http://drawbridge:<port>` when the
recipient endpoint host == `getPublicHost()` (SANDBOX-PROFILE §9). And the DIDComm relay was explicitly noted
as a candidate for the same treatment — SANDBOX-PROFILE §11: *"give the DIDComm relay the same self-loopback the
Lightning mediator already has … left as a documented upstream enhancement."* **This ask = implement that.**
Then a Sovereign can advertise its onion (incoming + ack) while its own co-sign stays in-network and instant —
and the pass round-trips (ack returns) with a fast proof-of-human.

---

## Net
1 + 2 are Hearthold endpoints (no Table change — both routes are already wired client-side). 3 is the
substrate/core self-loopback that turns the one-way crossing into a clean round-trip. With all three, the Table
demos the full Sovereign-to-Sovereign flow end-to-end in the UI: forge a scroll → pass it → it arrives
born-obsidian → accept it into the vault, with the ack returning.
