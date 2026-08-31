/**
 * Client-side game-state persistence — decks, the table arrangement, and theme. These are NOT Warden
 * concerns: a deck is a client-side saved query and the table arrangement is presentation, so by the
 * repo-boundary litmus test (would a different UI need it? no) they live in the browser, never in a
 * Hearthold endpoint (decision #4 revision, 2026-07-11). The encrypted-Archon-Vault, multi-device
 * version is a deferred enhancement, taken on only when multi-device / shared-table sync is real.
 *
 * `localStorage` is per-origin and synchronous — fine for P1 (single device). All reads fail soft:
 * a disabled/full store degrades to defaults rather than throwing.
 */
import type { Deck } from '@sevenfold/cardstock/deck';
import type { TableState } from '@sevenfold/cardstock/table-state';

export type Theme = 'hearth' | 'ledger' | 'dungeon';

const KEY = { decks: 'sf.decks', table: 'sf.tablestate', theme: 'sf.theme' } as const;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage disabled or full — non-fatal, the session just won't persist */
  }
}

// Seeded on first run so a fresh Table isn't empty (the former mock demo decks).
const SEED_DECKS: Deck[] = [
  { name: 'Library', spec: { kind: 'document' }, policy: { maxSensitivity: 1, defaultMode: 'ATTESTATION' } },
  { name: 'Travels 2026', spec: { kind: 'location', from: '2026-01-01', to: '2026-12-31' }, policy: { maxSensitivity: 2, defaultMode: 'SELECTIVE' } },
];

export function loadDecks(): Deck[] {
  const stored = read<Deck[]>(KEY.decks);
  if (stored) return stored;
  write(KEY.decks, SEED_DECKS);
  return SEED_DECKS;
}

/** Decks are discrete named artefacts — persisted immediately on every edit (not a behavioral log). */
export function saveDecks(decks: Deck[]): void {
  write(KEY.decks, decks);
}

export function loadTableState(): TableState | null {
  return read<TableState>(KEY.table);
}

/** The table arrangement — an explicit "Save Table" gesture / session-end snapshot (decision #8). */
export function saveTableState(state: TableState): void {
  write(KEY.table, state);
}

export function loadTheme(): Theme | null {
  const t = read<string>(KEY.theme);
  return t === 'hearth' || t === 'ledger' || t === 'dungeon' ? t : null;
}

export function saveTheme(theme: Theme): void {
  write(KEY.theme, theme);
}
