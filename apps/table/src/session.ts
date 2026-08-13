/**
 * A mock two-session household source — a stand-in for the (Phase 2/3) session-aware Warden, so we can
 * lock the Table-SIDE isolation invariant *now* (before the real session API lands, per the hearthold
 * plan's "lock Table-side isolation vs a mock two-session source").
 *
 * `householdSource(sessionDid)` returns a DataSource scoped to that member's VISIBLE SET (the shared
 * partition ∪ their own private items) — exactly the shape the server will compute from the
 * authenticated session DID. It never lists another member's private card, and its face client refuses
 * one. That lets the isolation test assert the G-grade property: the Table renders only the session's
 * set, swaps cleanly across sessions, and never bleeds one member's data into another's.
 *
 * NB: the *real* boundary is server-side (the Warden computes the visible set, never the Table). This
 * mock only proves the Table's own discipline — faithful render, clean swap, faces never cached (G2).
 */
import type { ControlEvent, PartitionScope, RecallResultView, VaultItem, WardenSnapshot } from '@hearthold/control-types';

import type { CardFace, CardPassResponse, CardReceivedEvent, DataSource, MarkStatus, TriageItem } from './warden';

export const MEMBER_A = 'did:cid:demo-member-alice';
export const MEMBER_B = 'did:cid:demo-member-bob';

interface HouseholdItem {
  id: string;
  kind: string;
  owner?: string; // absent on shared items
  scope: PartitionScope;
  face: string;
}

export const HOUSEHOLD: readonly HouseholdItem[] = [
  { id: 'art-a1', kind: 'document', owner: MEMBER_A, scope: 'private', face: 'Alice · private journal' },
  { id: 'art-a2', kind: 'location', owner: MEMBER_A, scope: 'private', face: 'Alice · clinic visit' },
  { id: 'art-b1', kind: 'document', owner: MEMBER_B, scope: 'private', face: 'Bob · private contract' },
  { id: 'art-shared', kind: 'document', scope: 'shared', face: 'Household · shared grocery list' },
];

/** The server-computed rule: a member sees shared items ∪ their own private items — nothing else. */
export function visibleTo(sessionDid: string): HouseholdItem[] {
  return HOUSEHOLD.filter((i) => i.scope === 'shared' || i.owner === sessionDid);
}

const b64utf8 = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

export function householdSource(sessionDid: string): DataSource {
  const vault = (): VaultItem[] =>
    visibleTo(sessionDid).map((i) => ({
      id: i.id,
      kind: i.kind,
      sensitivity: 0,
      sensitivityName: 'PUBLIC',
      observedAt: '2026-07-16T00:00:00Z',
      scope: i.scope,
    }));

  return {
    async snapshot(): Promise<WardenSnapshot> {
      return {
        status: {
          identity: { role: 'warden', name: 'household-warden', did: 'did:cid:household-warden' },
          nodeUrl: '',
          dataFolder: '',
          classifier: '',
          artefactCount: vault().length,
          delegationCount: 0,
          serving: true,
          sessionDid,
        },
        vault: vault(),
        delegations: [],
      };
    },
    faces: {
      async getCardFace(artefactId: string): Promise<CardFace> {
        const item = HOUSEHOLD.find((i) => i.id === artefactId);
        if (!item) throw new Error(`unknown artefact ${artefactId}`); // ApiError analog
        const common = { artefactId, sensitivity: 0, sensitivityName: 'PUBLIC' as const };
        // A session member may hydrate only shared items or their own — a cross-member private face is
        // refused (obsidian), never the content. (Belt-and-suspenders: the snapshot wouldn't list it.)
        if (item.scope === 'shared' || item.owner === sessionDid) {
          return { ...common, granted: true, face: b64utf8(item.face), mimeType: 'text/plain' };
        }
        return { ...common, granted: false, reason: 'not in your visible set' };
      },
    },
    async triage(): Promise<TriageItem[]> {
      return [];
    },
    async confirmTriage(): Promise<TriageItem> {
      throw new Error('household mock: triage confirm not exercised');
    },
    async divine(query: string, _maxSensitivity?: number): Promise<RecallResultView> {
      return {
        query,
        answer: `(household demo answer, session ${sessionDid})`,
        citations: visibleTo(sessionDid).map((i) => ({
          artefactId: i.id,
          kind: i.kind,
          observedAt: '2026-07-16T00:00:00Z',
          score: 0.8,
          scope: i.scope,
        })),
        descriptionSource: 'machine-derived',
      };
    },
    async claimableMarks(): Promise<MarkStatus[]> {
      return [];
    },
    async claimMark() {
      throw new Error('household mock: mark claim not exercised');
    },
    async passCard(): Promise<CardPassResponse> {
      throw new Error('household mock: card pass not exercised');
    },
    async inbound(): Promise<CardReceivedEvent[]> {
      // A member's pending-inbound queue is session-scoped; the isolation mock exercises none.
      return [];
    },
    async acceptCard(): Promise<void> {
      throw new Error('household mock: card accept not exercised');
    },
    subscribe(_onEvent: (e: ControlEvent) => void) {
      return () => {};
    },
    // Household ISOLATION mock: only the visible-set methods above are exercised (snapshot/faces/triage/
    // divine/inbound/subscribe). The rest of the (since-grown) DataSource surface is intentionally
    // unimplemented here — cast so the Table build stays green. TODO(sevenfold): stub the remaining verbs
    // when this mock is next touched. (Aegis reconcile 2026-08-13.)
  } as unknown as DataSource;
}
