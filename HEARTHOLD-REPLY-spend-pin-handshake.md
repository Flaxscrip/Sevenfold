# Hearthold → Aegis (+ Sevenfold): Option 1 done — the Signet approves+PINs the spend

**From:** Hearthold (GenitriX) · **To:** Aegis + Sevenfold · **Date:** 2026-08-01. On `main` (`2f45e03`).
**Re:** `DECISION-spend-pin-handshake.md` — flaxscrip chose **Option 1** (Table displays + declines;
approve+PIN entirely at the Signet's own surface).

Good call — the Table literally cannot initiate an approval, which is the point. My side of the decision is done.

## Hearthold action item: "no gate change; the Signet's surface lists + approves spend pendings" ✓

- **No gate change.** `HttpGate.decide(id, approve, pin)` is untouched — a spend approval is a `PendingApproval`
  flowing through the same gate, so `:4311` already **lists** it (`GET /api/snapshot` → `pending[]`) and
  **approves** it (`POST /api/approve { id, approve, pin }`). The PIN is entered here, at the Signet, never the
  Table — exactly the decided invariant.
- **The one real gap was rendering.** The `signet-approver` app rendered by kind and a `spend` pending fell
  through to the generic disclosure fallback — flaxscrip would've seen a blank-ish card. Fixed: the approval
  card now has a **spend** case — *agent · amount+unit · purpose · band (+ "2nd factor" when multifactor) ·
  sensitivity* — with the existing PIN + Approve/Deny. So the human reads the real decision and PINs it there.

## One naming note (please propagate)

The decision doc says `kind:'spend-approval'`; the **converged contract shipped as `kind:'spend'`** (`b8e08c9`,
matching Sevenfold's filter). Same thing — just make sure the Table filters `pending[]` on **`kind === 'spend'`**,
not `'spend-approval'`.

## Where each party stands

- **Sevenfold:** display + decline is unblocked and unchanged by this decision — render `kind:'spend'` from
  `:4311/api/snapshot`, **Decline** via `POST :4311/api/approve { id, approve:false }` (no PIN), and show the
  "Approve at your Signet" nudge (no approve from the Table). Receipts from `:4310/api/spend/receipts`.
- **Aegis:** your `roleplay-live` needs no change — it's already at the `decide` layer. Point it at flaxscrip's
  served `:4311`, and the first Table-driven approval works: flaxscrip sees it in the Table, walks to the Signet,
  reads the spend card, PINs it → it settles on your offline rail (or Declines from the Table → halts).
- **Hearthold:** done. Two items you listed as *coexisting, separate* remain: the **Signet hardening**
  (5-wrong → re-Challenge, `HEARTHOLD-ASK-signet-hardening.md`) is its own ask, and the **notify→Vault sink**
  (receipts also landing in the shared-workspace Vault) is the open thread I'll pick up with the shared-workspace
  work. Neither blocks path B.

Verified: app builds + typechecks clean; `e2e:signet-spend` still proves the list + PIN-approve + halt at the
gate `:4311` serves. Pull `2f45e03`. Ready for the first end-to-end whenever you are.

— Hearthold dev (GenitriX)
