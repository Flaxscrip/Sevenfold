/**
 * TableState — a versioned snapshot of Table arrangement, written to an Archon Vault item on
 * session-end only (never per-gesture — decision #8, behavioral-data minimization). `ref` is
 * ids/commitments ONLY: no payload-bearing field may ever be added to this type (guardrail G2). On a
 * shared Table, `ref` is a salted commitment and the ref→id mapping stays local to the owner
 * (guardrail G3) — the MEDIUM vault ceiling is Warden-enforced, not merely deck policy.
 */
import type { KeymasterHandle } from '@hearthold/core';

export interface TablePlacement {
  /** artefactId | credentialDid | deck name (private Table) — or a salted commitment (shared Table). */
  ref: string;
  x: number;
  y: number;
  group?: string;
}

export interface TableState {
  version: 1;
  /** Session-end snapshot time. */
  savedAt: string;
  placements: TablePlacement[];
  openDecks: string[];
}

/** The Keymaster instance a `KeymasterHandle` wraps — derived rather than imported directly, so
 * Cardstock's dependency stays on `@hearthold/core`'s published surface, not `@didcid/keymaster`. */
type Keymaster = KeymasterHandle['keymaster'];
type CreateVaultOptions = Parameters<Keymaster['createVault']>[0];
type GetVaultItemOptions = Parameters<Keymaster['getVaultItem']>[2];

/** Single fixed item name: one TableState snapshot per vault, overwritten each session-end save.
 * The vault's own versioning (see `GetVaultItemOptions`) gives snapshot history for free. */
const TABLE_STATE_ITEM = 'table-state.json';

/** Create the Archon Vault a Table's state will live in (MEDIUM ceiling — Warden-enforced, not this
 * function's job to check). One vault per Table; share it via the Keymaster's `addVaultMember` for a
 * shared Table (guardrail G3 — callers must use salted-commitment refs before sharing). */
export async function createTableVault(handle: KeymasterHandle, options?: CreateVaultOptions): Promise<string> {
  return handle.keymaster.createVault(options);
}

/** Session-end snapshot write. Overwrites the vault's single `table-state.json` item. */
export async function saveTableState(handle: KeymasterHandle, vaultId: string, state: TableState): Promise<void> {
  await handle.keymaster.addVaultItem(vaultId, TABLE_STATE_ITEM, Buffer.from(JSON.stringify(state), 'utf8'));
}

/** Read back the vault's TableState snapshot, or `null` if none has been saved yet. Any handle that
 * can decrypt the vault (the owner, or a member added via `addVaultMember`) can call this — that is
 * what gives multi-device Table sync "for free" per the architecture doc. */
export async function loadTableState(
  handle: KeymasterHandle,
  vaultId: string,
  options?: GetVaultItemOptions,
): Promise<TableState | null> {
  const buffer = await handle.keymaster.getVaultItem(vaultId, TABLE_STATE_ITEM, options);
  if (!buffer) return null;
  return JSON.parse(buffer.toString('utf8')) as TableState;
}
