/**
 * Deck — a saved query with a disclosure policy, not a copy of data (P0-BRIEF.md item 2). Deck policy
 * is client convenience only — it can tighten disclosure but never widen what the Warden's
 * `decideRelease()` allows.
 *
 * This module is **pure and browser-safe**: the `Deck` type plus query helpers (`deckMatches`,
 * `deckMeters`). The file-backed `DeckStore` (which needs `node:fs`) lives in `./deck-store.ts` so the
 * browser Table can import deck logic without dragging Node built-ins into its bundle.
 */
import type { DisclosureMode, EvidenceClaimSpec, Sensitivity, WitnessKind } from '@hearthold/core';

// Re-exported (type-only, erased) so browser consumers name these off `@sevenfold/cardstock/deck`
// without importing `@hearthold/core` (Node-only runtime) directly.
export type { DisclosureMode, EvidenceClaimSpec, Sensitivity, WitnessKind } from '@hearthold/core';

export interface Deck {
  name: string;
  spec: EvidenceClaimSpec;
  policy: {
    maxSensitivity: Sensitivity;
    defaultMode: DisclosureMode;
  };
  /** Display order — artefactIds. */
  order?: string[];
  theme?: string;
}

/** The minimal structural view of a vault card a deck query filters on (kind + observation time). */
export interface DeckCard {
  kind: string;
  observedAt: string;
}

/** Whether a card satisfies a deck's saved query: matching kind, within the optional time window. */
export function deckMatches(spec: Pick<EvidenceClaimSpec, 'kind' | 'from' | 'to'>, card: DeckCard): boolean {
  if (card.kind !== spec.kind) return false;
  // ISO-8601 timestamps compare correctly lexicographically.
  if (spec.from !== undefined && card.observedAt < spec.from) return false;
  if (spec.to !== undefined && card.observedAt > spec.to) return false;
  return true;
}

export interface DeckMeter {
  /** How many cards in the collection match this deck's query. */
  count: number;
}

/** The collector meter for a deck: the count of matching cards (over whatever set is passed in). */
export function deckMeters(deck: Deck, cards: readonly DeckCard[]): DeckMeter {
  return { count: cards.reduce((n, c) => (deckMatches(deck.spec, c) ? n + 1 : n), 0) };
}
