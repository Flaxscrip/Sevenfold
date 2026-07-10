/**
 * Standalone fixture source — lets `npm run dev:table` render a populated Table with no live Warden,
 * including the full triage→reveal loop. State is mutable in-memory: confirming a quarantined item
 * moves it out of the queue and into the vault (where its face then hydrates per the ladder). Mirrors
 * the real endpoints: face granted iff `sensitivity <= tier`; faces are base64, as `CardFace` specifies.
 */
import { SENSITIVITY_NAMES, type ControlEvent, type SensitivityName, type VaultItem, type WardenSnapshot } from '@hearthold/control-types';
import type { Deck } from '@sevenfold/cardstock/deck';

import type { CardFace, DataSource, MarkClaimResult, MarkStatus, PresentResponse, ProofRecord, RecallResultView, TriageItem } from './warden';

const nameOf = (s: number): SensitivityName => SENSITIVITY_NAMES[s] ?? 'SEALED';
// UTF-8-safe base64 (btoa alone throws on non-Latin-1 chars like em-dashes), matching how the real
// Warden encodes face bytes.
const b64utf8 = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

const FACE_TEXT: Record<string, string> = {
  'art-book-hhgg': "The Hitchhiker's Guide to the Galaxy — Douglas Adams",
  'art-book-dune': 'Dune — Frank Herbert',
  'art-loc-cafe': 'Café Trieste · 2026-07-07 12:40',
  'art-loc-home': 'Home · 48 Rue de la Clef',
  'art-book-neuromancer': 'Neuromancer — William Gibson',
  'art-doc-lease': 'Residential lease — 12 Cartographer Row',
};

// Already-confirmed artefacts (the revealed spread) — spanning the sensitivity ladder so the Table
// shows, at a glance: revealed PUBLIC/LOW faces, a tier-gated MEDIUM (obsidian face at STANDING), and
// a SEALED card that shows only its seal (G1).
const vault: VaultItem[] = [
  { id: 'art-book-hhgg', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:20:00Z' },
  { id: 'art-book-dune', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:22:00Z' },
  { id: 'art-loc-cafe', kind: 'location', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-07-07T12:40:00Z' },
  { id: 'art-loc-home', kind: 'location', sensitivity: 2, sensitivityName: 'MEDIUM', observedAt: '2026-07-01T08:05:00Z' },
  { id: 'art-web-private', kind: 'browsing', sensitivity: 4, sensitivityName: 'SEALED', observedAt: '2026-07-08T07:30:00Z' },
];

// Scrolls that have been presented once — a single-use txn refuses any replay (the burn).
const spent = new Set<string>();

// Saved decks (numeric sensitivity + string mode are assignable to the branded types directly).
const decks: Deck[] = [
  { name: 'Library', spec: { kind: 'document' }, policy: { maxSensitivity: 1, defaultMode: 'ATTESTATION' } },
  { name: 'Travels 2026', spec: { kind: 'location', from: '2026-01-01', to: '2026-12-31' }, policy: { maxSensitivity: 2, defaultMode: 'SELECTIVE' } },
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
        return { ...common, granted: true, face: b64utf8(text), mimeType: 'text/plain' };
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
  async listDecks(): Promise<Deck[]> {
    return decks.map((d) => ({ ...d }));
  },
  async saveDeck(deck): Promise<void> {
    const idx = decks.findIndex((d) => d.name === deck.name);
    if (idx >= 0) decks[idx] = deck;
    else decks.push(deck);
  },
  async removeDeck(name): Promise<void> {
    const idx = decks.findIndex((d) => d.name === name);
    if (idx >= 0) decks.splice(idx, 1);
  },
  async divine(query): Promise<RecallResultView> {
    const citations = vault
      .filter((v) => v.kind === 'location')
      .map((v) => ({ artefactId: v.id, kind: v.kind, observedAt: v.observedAt, score: 0.9 }));
    return {
      query,
      answer:
        'Your location trail places you at Café Trieste around 12:40 on 2026-07-07 — the most likely lunch that day. Fallible; a merchant receipt would strengthen it.',
      citations,
      descriptionSource: 'machine-derived',
    };
  },
  async forge(input): Promise<ProofRecord> {
    const now = new Date();
    const until = new Date(now.getTime() + 10 * 60_000);
    return {
      id: `proof-${now.getTime()}`,
      claim: input.claim,
      kind: input.kind,
      status: 'granted',
      credentialDid: `did:cid:scroll-${now.getTime()}`,
      evidence: [
        {
          kind: input.kind,
          observedFrom: input.from ?? '',
          observedTo: input.to ?? '',
          count: vault.filter((v) => v.kind === input.kind).length,
          witnessedBy: ['did:cid:phone-familiar'],
          merkleRoot: 'sha256:9f2c…(demo)',
        },
      ],
      validUntil: until.toISOString(),
      approved: false,
      trustClass: 'witnessed',
      at: now.toISOString(),
    };
  },
  async present(scroll): Promise<PresentResponse> {
    const id = scroll.credentialDid ?? scroll.id;
    if (spent.has(id)) return { verified: false, reason: 'already spent — single-use scroll, burned on play' };
    spent.add(id);
    return { verified: true };
  },
  async claimableMarks(candidates): Promise<MarkStatus[]> {
    // Re-count over the current vault (grows as triage confirms) — the Warden never trusts a client count.
    return candidates.map((c) => {
      const count = vault.filter((v) => !c.spec.kind || v.kind === c.spec.kind).length;
      return { markName: c.markName, count, threshold: c.threshold, claimable: count >= c.threshold };
    });
  },
  async claimMark(candidate): Promise<MarkClaimResult> {
    const count = vault.filter((v) => !candidate.spec.kind || v.kind === candidate.spec.kind).length;
    const base = { markName: candidate.markName, count, threshold: candidate.threshold };
    return count >= candidate.threshold ? { issued: true, ...base, credentialDid: `did:cid:mark-${candidate.markName.toLowerCase()}` } : { issued: false, ...base };
  },
  subscribe(_onEvent: (e: ControlEvent) => void) {
    // The mock drives the reveal loop through direct confirm() calls, not a live stream.
    return () => {};
  },
};
