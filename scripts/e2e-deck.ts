/**
 * e2e: DeckStore — decks.json round-trip (P0-BRIEF.md item 2).
 *
 * Pure filesystem, no Archon node needed. Run:  npm run e2e:deck
 */
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { DisclosureMode, Sensitivity } from '@hearthold/core';
import { DeckStore, type Deck } from '@sevenfold/cardstock';

const assert = (cond: boolean, msg: string): void => {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  process.stdout.write(`  ✓ ${msg}\n`);
};

const deepEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

async function main(): Promise<void> {
  const dataFolder = await mkdtemp(join(tmpdir(), 'sevenfold-e2e-deck-'));
  try {
    const store = new DeckStore(dataFolder);

    const library: Deck = {
      name: 'Library',
      spec: { kind: 'document' },
      policy: { maxSensitivity: Sensitivity.LOW, defaultMode: DisclosureMode.ATTESTATION },
      order: [],
      theme: 'Hearth',
    };

    assert((await store.list()).length === 0, 'a fresh store lists no decks');
    assert((await store.get('Library')) === undefined, 'get() on a missing deck returns undefined');

    await store.put(library);
    assert(deepEqual(await store.get('Library'), library), 'put() then get() round-trips the deck');
    assert(deepEqual(await store.list(), [library]), 'list() reflects the single stored deck');

    const onDisk = JSON.parse(await readFile(join(dataFolder, 'decks.json'), 'utf8')) as Deck[];
    assert(deepEqual(onDisk, [library]), 'decks.json on disk matches what was put()');

    const revised: Deck = { ...library, order: ['artefact-1', 'artefact-2'] };
    await store.put(revised);
    assert((await store.list()).length === 1, 'put() with an existing name upserts, not appends');
    assert(deepEqual(await store.get('Library'), revised), 'the upserted deck replaces the prior version');

    const travels: Deck = {
      name: 'Travels 2026',
      spec: { kind: 'location', from: '2026-01-01', to: '2026-12-31' },
      policy: { maxSensitivity: Sensitivity.MEDIUM, defaultMode: DisclosureMode.SELECTIVE },
    };
    await store.put(travels);
    assert((await store.list()).length === 2, 'a second deck adds rather than replaces');

    await store.remove('Library');
    assert(deepEqual(await store.list(), [travels]), 'remove() deletes only the named deck');
  } finally {
    await rm(dataFolder, { recursive: true, force: true });
  }
}

await main();
console.log('e2e:deck — decks.json round-trip passed');
