/**
 * The Communities view — renders KB spaces (who's in them) + the viewer-scoped spread grouped by partition.
 * Locks: it lists each community with its members, groups the (server-filtered) vault into shared / private /
 * unscoped-legacy, labels whose view it is (sessionDid), and states the honest sealed-at-rest footnote. It
 * must NEVER claim to compute visibility — it renders the vault as handed to it.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { VaultItem } from '@hearthold/control-types';

import { CommunitiesView } from './communities';
import type { CardFace, KbView } from './warden';

const nameOf = (d: string): string => ({ 'did:cid:alice': 'Alice', 'did:cid:bob': 'Bob' })[d] ?? d;

const SPACES: KbView[] = [
  { kbId: 'household', readGroup: 'g:hr', writeGroup: 'g:hw', readers: ['did:cid:alice', 'did:cid:bob'], writers: ['did:cid:alice'], policy: { read: 'factor1', write: 'factor2' }, governed: true },
];

const VAULT: VaultItem[] = [
  { id: 'art-shared', kind: 'document', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-08-13T00:00:00Z', scope: 'shared' },
  { id: 'art-priv', kind: 'location', sensitivity: 3, sensitivityName: 'HIGH', observedAt: '2026-08-13T00:00:00Z', scope: 'private' },
  { id: 'art-legacy', kind: 'book', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-08-13T00:00:00Z' }, // no scope
];
const faces: Record<string, CardFace> = {};

describe('CommunitiesView', () => {
  const html = renderToStaticMarkup(<CommunitiesView spaces={SPACES} vault={VAULT} faces={faces} sessionDid="did:cid:alice" nameOf={nameOf} />);

  test('lists each community with its members (roster-resolved) and governance', () => {
    expect(html).toContain('household');
    expect(html).toContain('Alice');
    expect(html).toContain('Bob');
    expect(html).toContain('governed');
  });

  test('groups the vault into shared / private / unscoped — legacy (absent scope) is NOT private', () => {
    expect(html).toContain('Shared pool');
    expect(html).toContain('Your private partition');
    expect(html).toContain('Unscoped'); // art-legacy lands here, not under private
  });

  test('labels whose view it is (the session DID), never implying client-side visibility computation', () => {
    expect(html).toContain('Viewing as');
    expect(html).toContain('Alice');
  });

  test('states the honest sealed-at-rest footnote (shared = shared-read, not member-key-sealed yet)', () => {
    expect(html.toLowerCase()).toContain('warden-sealed at rest');
  });

  test('empty communities → says so; single-Sovereign (no session) → not an error', () => {
    const bare = renderToStaticMarkup(<CommunitiesView spaces={[]} vault={[]} faces={faces} sessionDid={null} nameOf={nameOf} />);
    expect(bare).toContain('No communities on this node yet');
    expect(bare).toContain('Single-Sovereign node');
  });
});
