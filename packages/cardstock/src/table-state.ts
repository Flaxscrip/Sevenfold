/**
 * TableState — a versioned snapshot of Table arrangement, written to an Archon Vault item on
 * session-end only (never per-gesture — decision #8, behavioral-data minimization). `ref` is
 * ids/commitments ONLY: no payload-bearing field may ever be added to this type (guardrail G2). On a
 * shared Table, `ref` is a salted commitment and the ref→id mapping stays local to the owner
 * (guardrail G3) — the MEDIUM vault ceiling is Warden-enforced, not merely deck policy.
 */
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
