/**
 * Spend — the family's spend life (Aegis `SEVENFOLD-ASK-table-spend-surface.md`). flaxscrip (human parent)
 * governs agent Sovereigns, each with a parent-signed allowance; small spends self-authorize, big/sensitive
 * ones ESCALATE here. Two surfaces:
 *   1. Pending approvals — the HALT. A card per escalated spend (agent · amount · purpose · why it escalated).
 *      Per DECISION-spend-pin-handshake (Option 1) the Table can ONLY **Decline** (fail-closed, no PIN);
 *      **Approve + PIN live at the Signet's own surface** — so Approve here is a *nudge* ("Approve at your
 *      Signet"), never a Table action. A compromised Table can display + decline, but never approve.
 *   2. Receipts — the OBSERVATION. A feed of settled/autonomous spends (agent · amount · outcome · who
 *      authorized it), reading fail-closed (declined/timeout ⇒ "held, not spent").
 * The Table surfaces + declines; the money + the PIN live below (Signet / Aegis Lightning rail).
 */
import { useState } from 'react';

import type { SpendApproval, SpendReceipt } from './warden';

const amountLabel = (n: number, unit?: string): string => `${n.toLocaleString('en-US')} ${unit ?? 'sat'}`;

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

/** Is this a sensitivity escalation (flag it "sensitive", not just "expensive")? */
const isSensitive = (s: SpendApproval): boolean => s.sensitivityName === 'HIGH' || s.sensitivityName === 'SEALED';

/** Why an escalation reached the parent — a plain reason line from the firmed fields (band · multifactor · sensitivity). */
function reasonOf(s: SpendApproval): string {
  if (s.multifactor || s.band === 'multifactor') return 'requires a second factor (multifactor)';
  if (isSensitive(s)) return `parent band — sensitive (${s.sensitivityName})`;
  if (s.band === 'parent') return 'parent band — over the agent self-limit';
  return `${s.band} band`;
}

export function SpendPanel({
  pending,
  receipts,
  onDecline,
  needsLogin = false,
}: {
  pending: SpendApproval[];
  receipts: SpendReceipt[];
  /** Decline an escalated spend — fail-closed, no PIN. (There is deliberately no approve action: approve + PIN
   *  happen at the Signet's own surface, Option 1.) */
  onDecline: (id: string) => Promise<void>;
  /** Live + no session: only the logged-in parent may decide. */
  needsLogin?: boolean;
}): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const decline = async (id: string): Promise<void> => {
    if (busy) return;
    setBusy(id);
    setError(null);
    try {
      await onDecline(id);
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
        <p className="spend-lead">Your agents self-authorize small spends; big or sensitive ones escalate to you. Decline here to halt one; to <strong>approve</strong>, enter your PIN at your Signet — it never touches the Table.</p>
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
                  <span className={`halt-band ${isSensitive(s) ? 'sensitive' : ''}`}>{isSensitive(s) ? 'sensitive' : s.band}</span>
                </div>
                <div className="halt-amount">{amountLabel(s.amount, s.unit)}</div>
                <div className="halt-purpose">{s.purpose}</div>
                <div className="halt-reason">{reasonOf(s)}</div>
                <div className="halt-actions">
                  <button className="decline" disabled={busy !== null} onClick={() => void decline(s.id)}>
                    {busy === s.id ? '…' : 'Decline'}
                  </button>
                  {/* Approve is NOT a Table action (Option 1): the PIN is entered at the Signet's own surface. */}
                  <span className="approve-nudge" title="Approve + enter your PIN at your Signet — it never touches the Table">
                    Approve at your Signet ↗
                  </span>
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
                  <span className="receipt-amount">{amountLabel(r.amount, r.unit)}</span>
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
