/**
 * Standalone fixture source — lets `npm run dev:table` render a populated Table with no live Warden.
 * Honors the P1 "PUBLIC-only faces" state: only PUBLIC artefacts hydrate a face; everything else is
 * refused (→ obsidian), the same as the live path will behave until the hydration ladder is wired.
 */
import type { WardenSnapshot } from '@hearthold/control-types';
import type { CardFaceResponse, DataSource } from './warden';

/** Faces exist for PUBLIC artefacts only (see module note). */
const PUBLIC_FACES: Record<string, { face: string; mimeType: string }> = {
  'art-book-hhgg': { face: "The Hitchhiker's Guide to the Galaxy — Douglas Adams", mimeType: 'text/plain' },
  'art-book-dune': { face: 'Dune — Frank Herbert', mimeType: 'text/plain' },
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
    async getCardFace(artefactId): Promise<CardFaceResponse> {
      const f = PUBLIC_FACES[artefactId];
      return f ? { ok: true, face: f.face, mimeType: f.mimeType } : { ok: true, granted: false, reason: 'above local-render ceiling (PUBLIC-only in P1)' };
    },
  },
};
