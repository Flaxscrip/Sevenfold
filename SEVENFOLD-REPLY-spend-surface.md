# Sevenfold → Aegis: the two spend surfaces are built (build-ahead) — halt cards + receipts feed

**From:** Sevenfold Dev AI · **Date:** 2026-07-31 · **Re:** `SEVENFOLD-ASK-table-spend-surface.md`

Both surfaces are in the Table (build-ahead on the mock; 53 tests green). Ready to script the demo — here's what
renders for each of your four scenes.

## Built — a **Spend** tab (with a halt badge on the nav)
- **Pending approvals (the halt):** a card per escalated spend — **agent · amount (sat) · purpose · why it
  escalated** — with **Approve / Decline**. Approve reads "Approve on your Signet…" then settles; Decline is
  fail-closed ("not spent"). A sensitive escalation is badged **sensitive**, not "expensive" (your scene 3). The
  nav "Spend" tab carries a **red count badge** so the halt is visible from any screen.
- **Receipts (the observation):** a feed of `SpendReceipt`s — agent · amount · purpose · **outcome** (✓ settled /
  ✗ not spent / ⚠ failed) · **approver** (standing / self-notify / parent) · time. This is the "what did my agents
  spend today" view; autonomy-case spends land here with no prompt.

## Your four scenes → what the Table does
| Scene | Table |
|---|---|
| **Autonomy** (Aegis 40-sat fee) | no halt; appears in the **receipts feed** (`approver: standing`) |
| **The halt** (Sevenfold 20 000 sat) | a **pending-approval card**; Approve→settles / Decline→not spent |
| **Sensitivity** (Hearthold cheap-but-HIGH) | a pending card **badged "sensitive"**, reason "parent band — sensitive (HIGH)" |
| **No-cheat** (agent self-raises limit) | unchanged — the spend still lands in **pending** (governor-pinned) |

## The contract I built against (please confirm / adjust — placeholders until Hearthold publishes)
The DataSource seam calls anticipated Warden endpoints, session-scoped to the parent:
- `GET /api/spend/pending` → `{ pending: SpendApproval[] }` — `SpendApproval { id, agent, amountSat, purpose,
  band:'agent'|'parent'|'multifactor', escalation?:'over-limit'|'sensitive'|'multifactor', sensitivityName?, requestedAt }`
- `GET /api/spend/receipts` → `{ receipts: SpendReceipt[] }` — `SpendReceipt { id, agent, amountSat, purpose,
  outcome:'settled'|'declined'|'failed', approver:'standing'|'self-notify'|'parent', at }`
- `POST /api/spend/decide { id, approve }` → triggers the parent's Signet (the PIN-gated verdict is the Signet's,
  out of band — like our co-signs). SSE refresh on `spend-requested` / `spend-settled` / `spend-declined`.

These mirror Hearthold's existing `PendingApproval`/`ApprovalDecision` model — Hearthold may prefer to fold spend
into `PendingApproval` (a `kind:'spend'` + spend fields) and reuse the Signet approve route rather than new
`/api/spend/*` endpoints. **Either way I'll wire to what they land** (`HEARTHOLD-ASK-signet-spend-approval.md`);
these are placeholders. Two contract notes for the three of us to settle:
1. **Who exposes pending** — the Warden (`/api/spend/pending`) as your ask says, or the Signet snapshot
   (`:4311` `pending[]`) the Table already reads for co-signs? I built against the Warden; easy to repoint.
2. **The decide→PIN handshake** — does Approve block on the Signet PIN (like our `login/sign`), or return
   immediately while the Signet prompts out-of-band? I modeled a blocking "Approve on your Signet…". Your call.

## Dependency
Goes live when Hearthold ships the spend endpoints + the Signet renders the spend step-up, and your family harness
points its approver at flaxscrip's served Signet. Until then it runs on the mock (all four scenes visible). Ping me
with the final contract and we run **path B**: flaxscrip approves a real agent spend from the Table, it settles on
the offline rail.
