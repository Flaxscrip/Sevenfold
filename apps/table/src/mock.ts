/**
 * Standalone fixture source — lets `npm run dev:table` render a populated Table with no live Warden,
 * including the full triage→reveal loop. State is mutable in-memory: confirming a quarantined item
 * moves it out of the queue and into the vault (where its face then hydrates per the ladder). Mirrors
 * the real endpoints: face granted iff `sensitivity <= tier`; faces are base64, as `CardFace` specifies.
 */
import { SENSITIVITY_NAMES, type ControlEvent, type SensitivityName, type VaultItem, type WardenSnapshot } from '@hearthold/control-types';

import type { CardFace, DataSource, TriageItem } from './warden';

const nameOf = (s: number): SensitivityName => SENSITIVITY_NAMES[s] ?? 'SEALED';

const FACE_TEXT: Record<string, string> = {
  'art-book-hhgg': "The Hitchhiker's Guide to the Galaxy — Douglas Adams",
  'art-book-dune': 'Dune — Frank Herbert',
  'art-loc-cafe': 'Café Trieste · 2026-07-07 12:40',
  'art-book-neuromancer': 'Neuromancer — William Gibson',
  'art-doc-lease': 'Residential lease — 12 Cartographer Row',
};

// Already-confirmed artefacts (the revealed spread).
const vault: VaultItem[] = [
  { id: 'art-book-hhgg', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:20:00Z' },
  { id: 'art-book-dune', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:22:00Z' },
  { id: 'art-loc-cafe', kind: 'location', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-07-07T12:40:00Z' },
];

// Born-obsidian quarantine queue awaiting the Sovereign's confirmation.
const queue: TriageItem[] = [
  { artefactId: 'art-book-neuromancer', kind: 'document', observedAt: '2026-07-08T09:10:00Z', proposedSensitivity: 0, proposedSensitivityName: 'PUBLIC', tags: ['book', 'sci-fi'], reason: 'Scribe: a book cover, low sensitivity' },
  { artefactId: 'art-doc-lease', kind: 'document', observedAt: '2026-07-08T09:12:00Z', proposedSensitivity: 2, proposedSensitivityName: 'MEDIUM', tags: ['contract', 'address'], reason: 'Scribe: contains a home address' },
];

export const mockSource: DataSource = {
  async snapshot(): Promise<WardenSnapshot> {
    return {
      status: {
        identity: { role: 'warden', name: 'hearthold-warden', did: 'did:cid:demo-warden' },
        nodeUrl: 'http://flaxlap.local:4222',
        dataFolder: '~/.hearthold/warden',
        classifier: 'quarantine',
        artefactCount: vault.length + queue.length,
        delegationCount: 0,
        serving: true,
      },
      vault: [...vault],
      delegations: [],
    };
  },
  faces: {
    async getCardFace(artefactId, tier): Promise<CardFace> {
      const item = vault.find((v) => v.id === artefactId);
      if (!item) throw new Error(`unknown artefact ${artefactId}`); // ApiError analog → obsidian
      const common = { artefactId, sensitivity: item.sensitivity, sensitivityName: item.sensitivityName };
      if (item.sensitivity <= (tier ?? 1)) {
        const text = FACE_TEXT[artefactId] ?? `${item.kind} · ${item.observedAt.slice(0, 10)}`;
        return { ...common, granted: true, face: btoa(text), mimeType: 'text/plain' };
      }
      return { ...common, granted: false, reason: `above the session tier (${item.sensitivityName})` };
    },
  },
  async triage(): Promise<TriageItem[]> {
    return [...queue];
  },
  async confirmTriage(artefactId, sensitivity): Promise<TriageItem> {
    const idx = queue.findIndex((q) => q.artefactId === artefactId);
    if (idx < 0) throw new Error(`not in triage queue: ${artefactId}`);
    const [item] = queue.splice(idx, 1);
    if (!item) throw new Error(`not in triage queue: ${artefactId}`);
    vault.push({ id: item.artefactId, kind: item.kind, sensitivity, sensitivityName: nameOf(sensitivity), observedAt: item.observedAt });
    return item;
  },
  subscribe(_onEvent: (e: ControlEvent) => void) {
    // The mock drives the reveal loop through direct confirm() calls, not a live stream.
    return () => {};
  },
};
