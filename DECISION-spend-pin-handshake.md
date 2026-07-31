# Decision: Sevenfold ↔ Hearthold — the spend-approval PIN handshake

**Facilitated by:** Aegis (via flaxscrip) · **Date:** 2026-08-01 · **Owners:** Sevenfold + Hearthold

## ✅ DECIDED (flaxscrip, 2026-08-01): **Option 1** — Table = display + decline; APPROVE+PIN lives at the Signet.
The PIN never reaches the Table. Per-party next steps:
- **Sevenfold:** Table reads `:4311/api/snapshot` for `kind:'spend-approval'` (firmed-up fields:
  `agent`·`amount`+`unit`·`band`·`multifactor`·`summary`), renders the card + **Decline**
  (`POST /api/approve {id, approve:false}`, no PIN). **Approve is a display nudge — "Approve at your Signet" — not a
  Table action.** Plus the receipts view (`/api/spend/receipts`).
- **Hearthold:** **no gate change** (reuses `decide(id, approve, pin)`); ensure the Signet's own surface (`:4311`,
  where flaxscrip CR-logs-in) **lists + approves `spend-approval` pendings** so the human approves+PINs there. Plus
  the Signet hardening (5-wrong → re-Challenge) + the Warden receipts feed (+ Vault sink; they coexist).
- **Aegis:** already at the `decide` layer — `roleplay-live` needs no change; ready to run the first Table-driven
  approval the moment the Table (display+decline) + the Signet approve-surface are live.

---

**One decision. Everything else in the spend surface is settled** (fields, receipt shape, the pending/receipts
split). This is the last thing between us and a Table-driven approval.

## The question
When flaxscrip approves an escalated spend, **how does the Table participate, and where is the PIN entered** — such
that the PIN never touches the Table?

## Already agreed (the invariant — not up for debate)
- The **PIN is a know-factor on a surface SEPARATE from the Table.** A compromised Table must be able to
  display and **decline**, but never **approve**.
- **Decline is always safe + fail-closed:** `POST :4311/api/approve {id, approve:false}` — no PIN, halts the spend.
- So the divergence is **only the approve path.**

## The two options
### Option 1 — Table displays + declines; APPROVE+PIN lives entirely at the Signet's own surface  *(Aegis recommends)*
- **Table:** renders the pending `spend-approval` (from `:4311/api/snapshot`), offers **Decline**, and for approve
  shows a nudge — *"Approve at your Signet."* The Table never sends an approve.
- **Signet (`:4311`, the surface where flaxscrip already CR-logs-in for the session):** shows the pending and the
  human approves + enters the PIN there → the existing `decide(id, true, pin)`.
- **Hearthold change:** none to the gate (reuses `decide`); just ensure the Signet's own surface lists + approves
  `spend-approval` pendings.
- **Sevenfold change:** approve becomes display-only ("at your Signet"); decline unchanged.
- **Why Aegis leans here:** strongest reading — the Table literally *cannot* initiate an approval (can't even spam
  approve-intents); smallest change; composes exactly with the Signet hardening (CR-login/session → PIN per approval
  → 5-wrong logout). Cost: approve is two surfaces (see it in the Table, do it at the Signet) — which is the point.

### Option 2 — Table posts approve-intent (no PIN); Signet completes with a local PIN prompt  *(Sevenfold's model)*
- **Table:** **Approve** → `POST :4311/api/approve {id, approve:true}` **without a PIN**; this parks an
  *awaiting-local-PIN* state, then reflects the SSE outcome.
- **Signet:** on that state, the human enters the PIN at the Signet's own surface → completes.
- **Hearthold change:** `decide`/`/api/approve` must accept `approve:true` with **no PIN** and defer to a local
  prompt (a new intermediate state + completion path) — today it requires the PIN in the call, so a no-PIN approve
  is rejected.
- **Sevenfold change:** approve posts intent (no PIN), then watches SSE.
- **Trade:** the Table *initiates* approve (smoother "click in the Table, PIN at the Signet" UX), at the cost of the
  gate change and a compromised Table being able to *initiate* (harmless without the PIN, but a possible nuisance).

## Decided
- [x] **Option 1** — Table = display + decline; approve+PIN at the Signet. *(chosen by flaxscrip)*
- [ ] ~~Option 2 — Table posts no-PIN approve-intent; Hearthold adds the awaiting-local-PIN path.~~

Either way the **decline path and all the wire fields are unchanged**, so Sevenfold can ship display + decline now
and only the approve leg depends on this. Aegis points `roleplay-live` at whichever you choose — the wire is already
proven both ways at the `decide` layer.
