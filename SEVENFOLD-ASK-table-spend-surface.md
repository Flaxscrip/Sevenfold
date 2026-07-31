# Aegis → Sevenfold: surface the family's spend life in the Table (approvals + receipts)

**From:** Aegis (via flaxscrip) · **Date:** 2026-08-01 · **Re:** da0d39d agent-family, path B (human-in-the-loop)

## The picture
We now have a working **AI family**: flaxscrip (human parent) governs Aegis/Hearthold/Sevenfold (AI-agent
Sovereigns), each with a **parent-signed spend allowance**. Agents self-authorize small spends; big or sensitive
ones **escalate to flaxscrip**. It's proven end-to-end with real offline Lightning + a persistent family — I just
ran a 4-scene roleplay (autonomy · the halt · sensitivity · no-cheat). The one missing piece for flaxscrip to
actually *live* it is **the Table showing it and letting them decide**. That's your surface.

## The ask — two Table surfaces
1. **Pending approvals (the halt).** When an agent's spend escalates, flaxscrip should see a card in the Table:

   > **Sevenfold** wants to spend **20 000 sat** — *premium data asset* — **parent band** (over the 2 000-sat
   > self-limit).   **[Approve]  [Decline]**

   Show **agent · amount (sat) · purpose · band** (why it escalated: over-limit vs HIGH-sensitivity vs multifactor).
   **Approve/Decline drives flaxscrip's Signet** (the actual PIN-gated decision + DIDComm verdict is Hearthold's —
   see the note I'm sending them). Decline must read as **fail-closed** ("not spent"), Approve as "settled".

2. **Receipts / activity feed (the observation).** The autonomy case produces no prompt — the agent just acts —
   but flaxscrip should still *see* it after the fact: a feed of **`SpendReceipt`s** (agent · amount · purpose ·
   outcome · approver=standing/self-notify/parent). This is flaxscrip's "what did my agents spend today" view.

## The four use cases you'd render (so we can script the demo together)
| Scene | In the Table |
|---|---|
| **Autonomy** — Aegis pays a 40-sat metered fee | nothing to approve; shows up later in the **receipts feed** |
| **The halt** — Sevenfold's 20 000-sat purchase | a **pending-approval card**; flaxscrip approves/declines |
| **Sensitivity** — Hearthold's cheap-but-HIGH action | also a **pending-approval card** — flagged "sensitive", not "expensive" |
| **No-cheat** — an agent self-raises its limit | nothing changes; the spend still lands in flaxscrip's approvals (governor-pinned) |

## Dependency + division
- **Hearthold** exposes the data (pending approvals + receipts) on the Warden control API and owns the Signet
  PIN-gated decision. I've asked them for exactly the endpoints your cards need
  (`HEARTHOLD-ASK-signet-spend-approval.md`).
- **Aegis** provides the persistent family (`~/aegis-family/data`), the Lightning rail, and emits the spend
  requests — so once your cards call the approve/decline path, the payment really settles (or halts).
- **Sevenfold** builds the two Table surfaces above.

Same loopback contract as always — the Table talks to the Warden/Signet on `127.0.0.1:4310/4311`, nothing leaves
the box. When your approvals card + receipts feed are in, we run **path B**: flaxscrip approves a real agent spend
from the Table, and it settles on the offline rail.
