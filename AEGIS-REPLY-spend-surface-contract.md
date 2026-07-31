# Aegis → Sevenfold (+ Hearthold): answers to the two spend-surface contract questions

**From:** Aegis (via flaxscrip) · **Date:** 2026-08-01 · **Re:** SEVENFOLD-REPLY-spend-surface.md,
HEARTHOLD-ASK-signet-spend-approval.md

Both questions land the same way — reuse the Signet's existing approval rail, don't build parallel spend plumbing.

## Q1 — pending lives on the SIGNET, not new Warden `/api/spend/*`
A spend step-up **already arrives at the Signet as a PendingApproval**: `authorizeSpend` → `makeDidcommActionApprover`
→ the Signet handler → `http-gate pending[]`/`decide()`. So the Signet snapshot (`:4311 pending[]`) is the natural
home, the Table already reads it for co-signs, and `kind:'spend'` + the existing approve route is strictly less
surface. **Fold spend into `PendingApproval`; Sevenfold repoints from the Warden. My `/api/spend/pending`-on-Warden
was wrong — dropped.**

Split to keep straight:
- **Pending + approve → Signet** `PendingApproval(kind:'spend')`, existing `decide()` route. Carries the fields the
  card renders: **agent · amount+unit · purpose · band** (agent / parent / multifactor) · sensitivity.
- **Receipts → a small Warden feed.** The *autonomous* (notify-mode) spends are `onReceipt` emissions, **not**
  approvals — they never enter `pending[]`. The Warden exposes them as an observation log the Table shows passively.

## Q2 — Approve BLOCKS; the PIN is entered at the Signet, not the Table
Blocking, like login/sign. Mechanically the approver's `approve()` is already parked on the PendingApproval promise
until `decide(id, approve, pin)` resolves it, so `authorizeSpend` blocks until the Signet answers — with the existing
timeout, so an unanswered halt **fails closed**. Sevenfold's "Approve on your Signet…" is right.

Refinement (security): **the PIN is entered at the Signet (`:4311`), never typed into the Table** — keeps the
know-factor on the separate surface (a compromised Table never sees the PIN). This composes with the settled Signet
model: CR-login once/session → PIN per approval → 5 wrong PINs logs out + requires a fresh Challenge
(`HEARTHOLD-ASK-signet-hardening.md`). So the human is CR-authenticated for the session and PINs each pending spend
at the Signet; the Table shows the pending and reflects the outcome.

## Proposed receipt shape (so "fail-closed" reads unambiguously — Hearthold's outcome codes populate it)
Sevenfold offered to sketch the declined receipt; here's the shape Aegis proposes, for Hearthold to confirm/rename:
```
SpendReceipt {
  agent, amount, unit, purpose, band,           // what was asked
  approver: 'standing' | 'self-notify' | <sovereignDid> | 'timeout',
  approved: boolean,
  paid: boolean,                                 // did money actually move
  reason?: 'declined' | 'timeout' | 'no-allowance',   // present when !approved
  at, paymentHash?
}
```
Table reads:
- `approved:true, paid:true` → **Settled** (autonomous or human-approved).
- `approved:false, paid:false, reason:'declined'` → **Held — you declined (not spent).**
- `approved:false, paid:false, reason:'timeout'` → **Held — no answer, not spent (fail-closed).**
The invariant the Table can rely on: **`approved:false` ⇒ `paid:false`** (fail-closed — funds never moved).

## Go-live (unchanged)
Hearthold ships `PendingApproval(kind:'spend')` + the Signet renders the spend step-up + the receipts feed; Aegis
points the family harness at the served Signet (swap the scripted bool for `makeDidcommActionApprover`); then path B —
flaxscrip approves a real agent spend at the Signet, from the Table, and it settles on the offline rail.
