/**
 * Kernel event bus — spec only in P0, no implementation (P0-BRIEF.md item 5). Local-only, no network
 * transport of its own. Binding from the brief: these nine event names, and the invariant that every
 * payload carries ids + cleared metadata only, never plaintext. The payload shapes below are a first
 * draft, not yet decided — exact fields are open design to settle when the bus is implemented (P1).
 */
export const CARDSTOCK_EVENT_NAMES = [
  'card:reveal',
  'card:seal',
  'card:move',
  'cards:adjacent',
  'deck:change',
  'query:divine',
  'scroll:forge',
  'scroll:burn',
  'story:open',
] as const;

export type CardstockEventName = (typeof CARDSTOCK_EVENT_NAMES)[number];

export interface CardstockEventMap {
  'card:reveal': { cardId: string };
  'card:seal': { cardId: string };
  'card:move': { cardId: string; x: number; y: number };
  'cards:adjacent': { cardIds: [string, string] };
  'deck:change': { deckName: string };
  'query:divine': { query: string };
  'scroll:forge': { attestationId: string };
  'scroll:burn': { attestationId: string };
  'story:open': { storyDid: string };
}
