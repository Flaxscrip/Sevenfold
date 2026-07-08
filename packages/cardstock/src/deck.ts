/**
 * Deck — a saved query with a disclosure policy, not a copy of data (P0-BRIEF.md item 2). Client-side
 * JSON, file-backed like Hearthold's `VaultStore` pattern (`decks.json`); no protocol change. Deck
 * policy is client convenience only — it can tighten disclosure but never widen what the Warden's
 * `decideRelease()` allows.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import type { DisclosureMode, EvidenceClaimSpec, Sensitivity } from '@hearthold/core';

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

/**
 * Minimal file-backed Deck store — same pattern as Hearthold's `VaultStore`, a single JSON file under
 * the client's data folder (`decks.json`). Unlike `VaultStore.put` (append-only, keyed by content
 * hash), Decks are user-curated and named, so `put` upserts by `name`. Holds no artefact payloads —
 * only saved queries and policy, consistent with the kernel's "no plaintext at rest" invariant.
 */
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
