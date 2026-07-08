/**
 * The Card — a typed view over one `VaultItem`. The card IS the data; the frame IS the metadata.
 *
 * Guardrail G1 is enforced here and ONLY here: veracity reaches the DOM through `displayVeracity()`,
 * never `veracityOf()` directly. A SEALED card (`display === null`) suppresses its veracity border,
 * royal marker, and any axes pips — it shows seal state and nothing else. Axes pips are omitted
 * entirely in P1 (axes-free until the PrivacyMage pact).
 */
import { displayVeracity, veracityOf, type Sensitivity } from '@sevenfold/cardstock/veracity';
import type { VaultItem } from '@hearthold/control-types';

import { isFaceGranted, type CardFaceResponse } from './warden';

const SENS_CLASS: Record<string, string> = {
  PUBLIC: 's-public',
  LOW: 's-low',
  MEDIUM: 's-medium',
  HIGH: 's-high',
  SEALED: 's-sealed',
};

function ObsidianFace({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="face obsidian" title={label}>
      <span className="obsidian-mark">◆</span>
    </div>
  );
}

export function Card({ item, face }: { item: VaultItem; face?: CardFaceResponse }): React.JSX.Element {
  // Scaffold: no evidence-group / tag signals in `VaultItem` yet, so veracity computes to `common`.
  // Richer inputs (classification tags, cross-witness counts) arrive with the enrichment path.
  const veracity = veracityOf({});
  // VaultItem.sensitivity is 0..4 on the wire (typed `number`); it IS a Sensitivity that lost its
  // brand crossing JSON. Narrow at this edge — the one boundary cast.
  const display = displayVeracity(item.sensitivity as Sensitivity, veracity); // null ⟺ SEALED (G1)
  const sealed = display === null;

  // Fail-safe to obsidian if a sensitivity name is ever unrecognized (born-obsidian default).
  const frameClass = SENS_CLASS[item.sensitivityName] ?? 's-sealed';
  const verClass = sealed ? '' : `v-${display.tier}`;

  const granted = face !== undefined && isFaceGranted(face);

  return (
    <div className={`card ${verClass}`.trim()}>
      <div className={`frame ${frameClass}`}>
        <div className="type-line">
          <span className="kind">{item.kind}</span>
          <span className="sens">{item.sensitivityName}</span>
        </div>

        {sealed ? (
          <ObsidianFace label="Sealed — hidden until the ladder clears" />
        ) : granted ? (
          <div className="face">
            <div className="face-content">{face.face}</div>
          </div>
        ) : (
          <ObsidianFace label={face && !isFaceGranted(face) && face.ok ? face.reason : 'Face not shown'} />
        )}

        <div className="foot">
          {/* Veracity badge suppressed on sealed cards (G1). Royal marker omitted — always false in P1. */}
          {!sealed && <span className={`badge b-${display.tier}`}>{display.tier}</span>}
          <span className={`seal ${sealed ? '' : 'ok'}`} title="Warden seal" />
        </div>

        <div className="ribbon">observed {item.observedAt.slice(0, 10)}</div>
      </div>
    </div>
  );
}
