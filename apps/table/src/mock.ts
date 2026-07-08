/**
 * Standalone fixture source — lets `npm run dev:table` render a populated Table with no live Warden.
 * Mirrors the real endpoint's ladder: a request at tier T clears an artefact iff `sensitivity <= T`
 * (STANDING=1 clears PUBLIC/LOW, CHALLENGE=2 MEDIUM, HUMAN=3 HIGH, MULTIFACTOR=4 SEALED). Faces are
 * base64, exactly as `CardFace` specifies. Everything above the tier comes back refused (→ obsidian).
 */
import type { WardenSnapshot } from '@hearthold/control-types';

import type { CardFace, DataSource } from './warden';

const FACE_TEXT: Record<string, string> = {
  'art-book-hhgg': "The Hitchhiker's Guide to the Galaxy — Douglas Adams",
  'art-book-dune': 'Dune — Frank Herbert',
  'art-loc-cafe': 'Café Trieste · 2026-07-07 12:40',
  'art-doc-lease': 'Residential lease — 12 Cartographer Row',
};

export const mockSnapshot: WardenSnapshot = {
  status: {
    identity: { role: 'warden', name: 'hearthold-warden', did: 'did:cid:demo-warden' },
    nodeUrl: 'http://flaxlap.local:4222',
    dataFolder: '~/.hearthold/warden',
    classifier: 'quarantine',
    artefactCount: 5,
    delegationCount: 0,
    serving: true,
  },
  vault: [
    { id: 'art-book-hhgg', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:20:00Z' },
    { id: 'art-book-dune', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:22:00Z' },
    { id: 'art-loc-cafe', kind: 'location', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-07-07T12:40:00Z' },
    { id: 'art-doc-lease', kind: 'document', sensitivity: 2, sensitivityName: 'MEDIUM', observedAt: '2026-07-05T09:00:00Z' },
    { id: 'art-seal-x', kind: 'document', sensitivity: 4, sensitivityName: 'SEALED', observedAt: '2026-07-08T08:00:00Z' },
  ],
  delegations: [],
};

export const mockSource: DataSource = {
  async snapshot() {
    return mockSnapshot;
  },
  faces: {
    async getCardFace(artefactId, tier): Promise<CardFace> {
      const item = mockSnapshot.vault.find((v) => v.id === artefactId);
      if (!item) throw new Error(`unknown artefact ${artefactId}`); // ApiError analog → obsidian
      const common = { artefactId, sensitivity: item.sensitivity, sensitivityName: item.sensitivityName };
      if (item.sensitivity <= (tier ?? 1)) {
        const text = FACE_TEXT[artefactId] ?? `${item.kind} · ${item.observedAt.slice(0, 10)}`;
        return { ...common, granted: true, face: btoa(text), mimeType: 'text/plain' };
      }
      return { ...common, granted: false, reason: `above the session tier (${item.sensitivityName})` };
    },
  },
};
