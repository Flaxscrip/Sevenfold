/**
 * e2e: TableState round-trip through a real Archon Vault (P0-BRIEF.md item 4).
 *
 * Saves a snapshot from one identity ("device A"), adds a second identity as a vault member
 * ("device B"), and reads the same snapshot back through the second handle — proving multi-device
 * Table sync works the way the architecture doc describes: riding Archon Vaults, `add_vault_member`
 * is what makes a second device (or a shared Table) able to decrypt the same state.
 *
 * Live (needs the Archon node). Run:  npm run e2e:table-state
 */
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { loadConfig, openKeymaster, ensureIdentity } from '@hearthold/core';
import { createTableVault, saveTableState, loadTableState, type TableState } from '@sevenfold/cardstock';

const assert = (cond: boolean, msg: string): void => {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  process.stdout.write(`  ✓ ${msg}\n`);
};

const deepEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

async function main(): Promise<void> {
  // Isolated dataRoot: this run's identities/wallets must not collide with a real Hearthold agent's
  // persistent wallets under the default ~/.hearthold.
  const dataRoot = await mkdtemp(join(tmpdir(), 'sevenfold-e2e-table-state-'));
  try {
    // Registry hygiene (hearthold/REGISTRY-HYGIENE-BRIEF.md): pin `local`, never the default hyperswarm.
    // An isolated data root is NOT an isolated registry — every createId/createAsset on hyperswarm
    // gossips to mainnet forever. `HEARTHOLD_REGISTRY=local` flows to openKeymaster's `defaultRegistry`,
    // governing BOTH the identities and the vault asset this test creates. Born local, promoted never.
    const config = loadConfig({ ...process.env, HEARTHOLD_DATA_ROOT: dataRoot, HEARTHOLD_REGISTRY: 'local' });
    assert(config.registry === 'local', 'registry pinned to local — this test must never write mainnet');
    const pass = 'sevenfold-e2e-table-state';

    const deviceA = await openKeymaster('sovereign', config, pass); // owns the Table, writes the snapshot
    const deviceB = await openKeymaster('verifier', config, pass); // a second device, added as a member
    await ensureIdentity(deviceA, config);
    const idB = await ensureIdentity(deviceB, config);

    process.stdout.write('▸ Create the Table vault and check an empty read\n');
    const vaultId = await createTableVault(deviceA);
    assert((await loadTableState(deviceA, vaultId)) === null, 'a vault with no snapshot yet loads as null');

    process.stdout.write('\n▸ Save a session-end snapshot from device A\n');
    const state: TableState = {
      version: 1,
      savedAt: new Date().toISOString(),
      placements: [
        { ref: 'artefact-shelf-scan-1', x: 120, y: 40 },
        { ref: 'deck:Library', x: 300, y: 40, group: 'library' },
      ],
      openDecks: ['Library'],
    };
    await saveTableState(deviceA, vaultId, state);
    assert(deepEqual(await loadTableState(deviceA, vaultId), state), 'device A reads back exactly what it saved');

    process.stdout.write('\n▸ Add device B as a vault member and read the same snapshot back\n');
    await deviceA.keymaster.addVaultMember(vaultId, idB.did);
    assert(deepEqual(await loadTableState(deviceB, vaultId), state), "device B (a second identity) reads device A's snapshot");

    process.stdout.write('\n▸ A later save overwrites the single table-state.json item, not appends\n');
    const revised: TableState = { ...state, savedAt: new Date().toISOString(), openDecks: ['Library', 'Travels 2026'] };
    await saveTableState(deviceA, vaultId, revised);
    assert(deepEqual(await loadTableState(deviceB, vaultId), revised), 'device B sees the revised snapshot, not a duplicate');

    process.stdout.write('\n✓ TableState: session-end snapshot round-trips through an Archon Vault across two identities\n');
  } finally {
    await rm(dataRoot, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  process.stderr.write(`e2e-table-state: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
