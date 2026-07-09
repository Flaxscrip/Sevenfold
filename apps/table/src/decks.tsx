/**
 * DecksPanel — decks are saved queries with a disclosure policy (a "Library" deck, a "Travels 2026"
 * deck), not copies of data. Selecting a deck filters the spread to its matching cards; the meter is
 * the collector count (how many cards match). Deck policy can only tighten disclosure, never widen it
 * — the Warden enforces the real ceiling regardless of what a deck says.
 */
import { useState } from 'react';
import { SENSITIVITY_NAMES, type VaultItem } from '@hearthold/control-types';
import { deckMeters, type Deck, type DisclosureMode, type WitnessKind } from '@sevenfold/cardstock/deck';

const KINDS: WitnessKind[] = ['event', 'location', 'activity', 'browsing', 'document'];
const MODES: DisclosureMode[] = ['ATTESTATION', 'SELECTIVE', 'REDACTED', 'FULL'];

export function DecksPanel({
  decks,
  vault,
  selected,
  onSelect,
  onCreate,
  onDelete,
}: {
  decks: Deck[];
  vault: VaultItem[];
  selected: string | null;
  onSelect: (name: string | null) => void;
  onCreate: (deck: Deck) => void;
  onDelete: (name: string) => void;
}): React.JSX.Element {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WitnessKind>('document');
  const [maxSensitivity, setMaxSensitivity] = useState<number>(1);
  const [defaultMode, setDefaultMode] = useState<DisclosureMode>('ATTESTATION');

  const submit = (): void => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onCreate({ name: trimmed, spec: { kind }, policy: { maxSensitivity: maxSensitivity as Deck['policy']['maxSensitivity'], defaultMode } });
    setName('');
  };

  return (
    <aside className="decks">
      <h2>Decks</h2>

      <button className={`deck-chip all ${selected === null ? 'active' : ''}`} onClick={() => onSelect(null)}>
        All cards <span className="count">{vault.length}</span>
      </button>

      {decks.map((deck) => {
        const { count } = deckMeters(deck, vault);
        return (
          <div key={deck.name} className={`deck-chip ${selected === deck.name ? 'active' : ''}`}>
            <button className="deck-open" onClick={() => onSelect(deck.name)}>
              <span className="deck-name">{deck.name}</span>
              <span className="deck-spec">{deck.spec.kind}</span>
              <span className="count">{count}</span>
            </button>
            <div className="deck-policy">
              <span className="chip">≤ {SENSITIVITY_NAMES[deck.policy.maxSensitivity] ?? '?'}</span>
              <span className="chip">{deck.policy.defaultMode}</span>
              <button className="deck-del" title="Delete deck" onClick={() => onDelete(deck.name)}>
                ✕
              </button>
            </div>
          </div>
        );
      })}

      <form
        className="deck-new"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input placeholder="New deck name" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="deck-new-row">
          <select value={kind} onChange={(e) => setKind(e.target.value as WitnessKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select value={maxSensitivity} onChange={(e) => setMaxSensitivity(Number(e.target.value))}>
            {SENSITIVITY_NAMES.map((n, i) => (
              <option key={n} value={i}>
                ≤ {n}
              </option>
            ))}
          </select>
          <select value={defaultMode} onChange={(e) => setDefaultMode(e.target.value as DisclosureMode)}>
            {MODES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <button type="submit" className="deck-create">
          Save deck
        </button>
      </form>
    </aside>
  );
}
