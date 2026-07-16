/**
 * The Card — a typed view over one `VaultItem`. The card IS the data; the frame IS the metadata.
 *
 * Guardrail G1 is enforced here and ONLY here: veracity reaches the DOM through `displayVeracity()`,
 * never `veracityOf()` directly. A SEALED card (`display === null`) suppresses its veracity border,
 * royal marker, and any axes pips — it shows seal state and nothing else. Axes pips are omitted
 * entirely in P1 (axes-free until the PrivacyMage pact).
 *
 * A face has three states, all handled as obsidian-or-content: granted (render), refused
 * (`granted:false` → obsidian, the Warden declined for this tier), or absent (not loaded / errored →
 * obsidian). The face is never cached here — it lives only in React state for the current render.
 */
import { displayVeracity, veracityOf, type Sensitivity } from '@sevenfold/cardstock/veracity';
import type { VaultItem } from '@hearthold/control-types';

import type { CardFace } from './warden';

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

function GrantedFace({ face }: { face: CardFace & { granted: true } }): React.JSX.Element {
  // Faces arrive base64. Images render as a data URI; anything else decodes to text for display.
  if (face.mimeType.startsWith('image/')) {
    return (
      <div className="face">
        <img className="face-img" alt="card face" src={`data:${face.mimeType};base64,${face.face}`} />
      </div>
    );
  }
  let text: string;
  try {
    // Faces are UTF-8 bytes, base64-encoded — decode base64 → bytes → UTF-8 (atob alone is Latin-1
    // and mangles accents/dashes/non-ASCII).
    const bytes = Uint8Array.from(atob(face.face), (c) => c.charCodeAt(0));
    text = new TextDecoder().decode(bytes);
  } catch {
    text = '(unreadable face)';
  }
  return (
    <div className="face">
      <div className="face-content">{text}</div>
    </div>
  );
}

export function Card({ item, face, revealing }: { item: VaultItem; face?: CardFace; revealing?: boolean }): React.JSX.Element {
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

  return (
    <div className={`card ${verClass} ${revealing ? 'revealing' : ''}`.trim()}>
      <div className={`frame ${frameClass}`}>
        <div className="type-line">
          <span className="kind">{item.kind}</span>
          <span className="sens">{item.sensitivityName}</span>
        </div>

        {sealed ? (
          <ObsidianFace label="Sealed — hidden until the ladder clears (MULTIFACTOR)" />
        ) : face?.granted ? (
          <GrantedFace face={face} />
        ) : (
          <ObsidianFace label={face && !face.granted ? face.reason : 'Face not shown'} />
        )}

        <div className="foot">
          <span className="foot-tags">
            {/* Veracity badge suppressed on sealed cards (G1). Royal marker omitted — always false in P1. */}
            {!sealed && <span className={`badge b-${display.tier}`}>{display.tier}</span>}
            {/* scope (partition origin, shared/private) — plumbed from VaultItem.scope (Phase 0).
                Provisional text tag; the `scope` semantic token's visual awaits Fable's countersign.
                Suppressed on obsidian (G1-conservative) until the G1×scope interaction is spec'd. */}
            {!sealed && item.scope && <span className={`scope-tag scope-${item.scope}`}>{item.scope}</span>}
          </span>
          <span className={`seal ${sealed ? '' : 'ok'}`} title="Warden seal" />
        </div>

        <div className="ribbon">observed {item.observedAt.slice(0, 10)}</div>
      </div>
    </div>
  );
}
