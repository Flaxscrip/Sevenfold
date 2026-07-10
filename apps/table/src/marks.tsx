/**
 * MarksPanel — achievements as Warden-issued VCs (P1 §5, "Marks go production"). A Mark is *claimed*,
 * never imposed: the Table shows progress toward each candidate, and when the count crosses its
 * threshold the Sovereign may claim it. The **Warden re-counts** on claim (never trusts a client
 * count) and issues the credential — axes-free until the axes pact lands. *Never a score:* this is a
 * discrete, earned credential, not an aggregate number.
 */
import type { MarkCandidate, MarkClaimResult, MarkStatus } from './warden';

export function MarksPanel({
  candidates,
  statuses,
  issued,
  onClaim,
}: {
  candidates: MarkCandidate[];
  statuses: MarkStatus[];
  issued: Record<string, MarkClaimResult>;
  onClaim: (candidate: MarkCandidate) => void;
}): React.JSX.Element {
  return (
    <aside className="marks">
      <h2>Marks</h2>
      {candidates.map((c) => {
        const status = statuses.find((s) => s.markName === c.markName);
        const count = status?.count ?? 0;
        const claimed = issued[c.markName];
        const pct = Math.min(100, Math.round((count / c.threshold) * 100));
        return (
          <div key={c.markName} className={`mark ${claimed?.issued ? 'earned' : ''}`}>
            <div className="mark-head">
              <span className="mark-name">{c.markName}</span>
              <span className="mark-count">
                {count}/{c.threshold}
              </span>
            </div>
            <div className="mark-meter">
              <div className="mark-fill" style={{ width: `${pct}%` }} />
            </div>
            {claimed?.issued ? (
              <div className="mark-earned" title={claimed.credentialDid}>
                ✦ earned — Warden-issued
              </div>
            ) : status?.claimable ? (
              <button className="mark-claim" onClick={() => onClaim(c)}>
                Claim {c.markName}
              </button>
            ) : (
              <div className="mark-locked">{c.threshold - count} more to claim</div>
            )}
          </div>
        );
      })}
    </aside>
  );
}
