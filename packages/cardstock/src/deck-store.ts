/**
 * DeckStore — the file-backed store for Decks. Node-only (`node:fs`), kept out of `deck.ts` so deck
 * logic stays browser-safe. Same minimal pattern as Hearthold's `VaultStore` — a single JSON file
 * (`decks.json`) in the client's data folder — except `put` upserts by `name`, since Decks are
 * user-curated and named, not an append-only log. Holds no artefact payloads: only saved queries and
 * policy, consistent with the kernel's "no plaintext at rest" invariant.
 *
 * In the Sovereign's Table this runs Warden-side (the Warden holds the wallet and the filesystem); the
 * browser Table reaches deck persistence through a Warden control endpoint, never this class directly.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { Deck } from './deck.js';

export class DeckStore {
  private readonly file: string;

  constructor(private readonly dataFolder: string) {
    this.file = join(dataFolder, 'decks.json');
  }

  private async readAll(): Promise<Deck[]> {
    try {
      return JSON.parse(await readFile(this.file, 'utf8')) as Deck[];
    } catch {
      return [];
    }
  }

  async put(deck: Deck): Promise<void> {
    await mkdir(this.dataFolder, { recursive: true });
    const all = await this.readAll();
    const idx = all.findIndex((d) => d.name === deck.name);
    if (idx >= 0) all[idx] = deck;
    else all.push(deck);
    await writeFile(this.file, JSON.stringify(all, null, 2), 'utf8');
  }

  async get(name: string): Promise<Deck | undefined> {
    return (await this.readAll()).find((d) => d.name === name);
  }

  async remove(name: string): Promise<void> {
    await mkdir(this.dataFolder, { recursive: true });
    const all = await this.readAll();
    await writeFile(this.file, JSON.stringify(all.filter((d) => d.name !== name), null, 2), 'utf8');
  }

  async list(): Promise<Deck[]> {
    return this.readAll();
  }
}
