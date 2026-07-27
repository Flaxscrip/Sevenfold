/**
 * TriageCard — a quarantined artefact, born fully obsidian (G1: no veracity border, no royal marker,
 * no pips; seal is dashed/pending). Triage IS the reveal: the Sovereign accepts the Scribe's proposed
 * sensitivity or overrides it, and confirming flips the card into the vault. Overriding *down* past
 * the Warden's threshold is itself the human confirmation the security model requires.
 */
import { useState } from 'react';
import { SENSITIVITY_NAMES } from '@hearthold/control-types';

import type { TriageItem } from './warden';

export function TriageCard({
  item,
  onConfirm,
  pending,
}: {
  item: TriageItem;
  onConfirm: (sensitivity: number) => void;
  /** The confirm is in flight — a declassification co-signs at the owner's Signet (blocks). */
  pending?: boolean;
}): React.JSX.Element {
  const [sensitivity, setSensitivity] = useState<number>(item.proposedSensitivity);

  return (
    <div className="card triage">
      <div className="frame s-sealed">
        <div className="type-line">
          <span className="kind">{item.kind}</span>
          <span className="sens">obsidian</span>
        </div>

        <div className="face obsidian" title="Born obsidian — awaiting confirmation">
          <span className="obsidian-mark">◆</span>
        </div>

        <div className="triage-meta">
          <div className="reason">{item.reason}</div>
          {item.tags.length > 0 && (
            <div className="tags">
              {item.tags.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="triage-controls">
          <label>
            reveal as
            <select value={sensitivity} onChange={(e) => setSensitivity(Number(e.target.value))} disabled={pending}>
              {SENSITIVITY_NAMES.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                  {i === item.proposedSensitivity ? ' (Scribe)' : ''}
                </option>
              ))}
            </select>
          </label>
          <button className="confirm" disabled={pending} onClick={() => onConfirm(sensitivity)}>
            {pending ? 'Approve on your Signet…' : 'Confirm'}
          </button>
        </div>

        <div className="foot">
          <span className="seal unsealed" title="Pending confirmation" />
        </div>
      </div>
    </div>
  );
}
