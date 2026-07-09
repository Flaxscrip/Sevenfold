/** Cardstock — Sevenfold's card kernel. Public surface. */

// Re-exported so browser consumers (the Table) can name the `Sensitivity` type without importing
// `@hearthold/core` directly (which carries Node-only runtime). Type-only — erased, no coupling.
export type { Sensitivity } from '@hearthold/core';

export * from './veracity.js';
export * from './deck.js';
export * from './deck-store.js';
export * from './table-state.js';
export * from './events.js';
export * from './bus.js';
