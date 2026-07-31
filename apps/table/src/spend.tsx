/**
 * Spend — the family's spend life (Aegis `SEVENFOLD-ASK-table-spend-surface.md`). flaxscrip (human parent)
 * governs agent Sovereigns, each with a parent-signed allowance; small spends self-authorize, big/sensitive
 * ones ESCALATE here. Two surfaces:
 *   1. Pending approvals — the HALT. A card per escalated spend (agent · amount · purpose · why it escalated)
 *      with Approve / Decline. The verdict is PIN-gated at the parent's Signet (out of band); Approve settles
 *      on the rail, Decline is fail-closed ("not spent").
 *   2. Receipts — the OBSERVATION. A feed of settled/autonomous spends (agent · amount · purpose · outcome ·
 *      who authorized it), so the parent sees "what did my agents spend" even when there was no prompt.
 * The Table only surfaces + triggers; the money + the PIN live below (Signet / Aegis Lightning rail).
 */
import { useState } from 'react';

import type { SpendApproval, SpendReceipt } from './warden';

const sat = (n: number): string => `${n.toLocaleString('en-US')} sat`;

/** The outcome line, reading fail-closed unambiguously. Invariant: approved:false ⇒ paid:false. */
function outcomeOf(r: SpendReceipt): { cls: string; label: string } {
  if (r.approved && r.paid) return { cls: 'settled', label: '✓ settled' };
  if (r.approved && !r.paid) return { cls: 'failed', label: '⚠ approved — payment failed' };
  if (r.reason === 'timeout') return { cls: 'held', label: '✗ held — no answer, not spent' };
  if (r.reason === 'no-allowance') return { cls: 'held', label: '✗ held — no allowance, not spent' };
  return { cls: 'held', label: '✗ held — declined, not spent' };
}

/** A DID approver reads as "you" (the parent decided); the standing/self-notify/timeout tokens read as-is. */
const approverOf = (a: string): string => (a.startsWith('did:') ? 'you' : a);

/** Why an escalation reached the parent — a plain reason line (the band + the specific trigger). */
function reasonOf(s: SpendApproval): string {
  if (s.band === 'multifactor') return 'multifactor — a second factor is required';
  if (s.escalation === 'sensitive') return `parent band — sensitive${s.sensitivityName ? ` (${s.sensitivityName})` : ''}`;
  if (s.escalation === 'over-limit') return 'parent band — over the agent self-limit';
  return `${s.band} band`;
}

export function SpendPanel({
  pending,
  receipts,
  onDecide,
  needsLogin = false,
}: {
  pending: SpendApproval[];
  receipts: SpendReceipt[];
  /** Approve/decline an escalated spend — triggers the parent's Signet (PIN-gated, out of band). */
  onDecide: (id: string, approve: boolean) => Promise<void>;
  /** Live + no session: only the logged-in parent may decide. */
  needsLogin?: boolean;
}): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decide = async (id: string, approve: boolean): Promise<void> => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      await onDecide(id, approve);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="spend">
      <div className="spend-head">
        <h2>Spend</h2>
        <p className="spend-lead">Your agents self-authorize small spends; big or sensitive ones escalate to you. Approve or decline the halts; the feed is what settled without one.</p>
      </div>

      {needsLogin && <p className="spend-gate">Log in as the parent to see and decide agent spends.</p>}

      <div className="spend-block">
        <h3>Pending approvals {pending.length > 0 && <span className="halt-count">{pending.length}</span>}</h3>
        {pending.length === 0 ? (
          <p className="spend-none">Nothing waiting on you.</p>
        ) : (
          <div className="halt-cards">
            {pending.map((s) => (
              <div className="halt-card" key={s.id}>
                <div className="halt-top">
                  <span className="halt-agent">{s.agent}</span>
                  <span className={`halt-band ${s.escalation === 'sensitive' ? 'sensitive' : ''}`}>
                    {s.escalation === 'sensitive' ? 'sensitive' : s.band}
                  </span>
                </div>
                <div className="halt-amount">{sat(s.amountSat)}</div>
                <div className="halt-purpose">{s.purpose}</div>
                <div className="halt-reason">{reasonOf(s)}</div>
                <div className="halt-actions">
                  <button className="decline" disabled={busy !== null} onClick={() => void decide(s.id, false)}>
                    {busy === s.id ? '…' : 'Decline'}
                  </button>
                  <button className="approve" disabled={busy !== null} onClick={() => void decide(s.id, true)}>
                    {busy === s.id ? 'Approve on your Signet…' : 'Approve'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>

      <div className="spend-block">
        <h3>Receipts</h3>
        {receipts.length === 0 ? (
          <p className="spend-none">No spends yet.</p>
        ) : (
          <ul className="receipts-feed">
            {receipts.map((r) => {
              const o = outcomeOf(r);
              return (
                <li className={`receipt ${o.cls}`} key={r.id}>
                  <span className="receipt-agent">{r.agent}</span>
                  <span className="receipt-amount">{sat(r.amountSat)}</span>
                  <span className="receipt-purpose">{r.purpose}</span>
                  <span className={`receipt-outcome ${o.cls}`}>{o.label}</span>
                  <span className="receipt-approver">{approverOf(r.approver)}</span>
                  <span className="receipt-at">{r.at.slice(0, 16).replace('T', ' ')}</span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
