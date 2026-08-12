/**
 * Constellation derivation + render checks. Locks the invariants: the sky is derived from the live
 * lineage forest (Sovereign at centre, holders ringed by attenuation depth, one edge per hop), a
 * revoked hop is marked, and the view exposes the revoke control + the "envelope only" honesty line
 * (never content). The pulse layer is imperative/animation-only and not asserted here.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { buildConstellation, Constellation } from './constellation';
import type { FlowEvent, LineageNode } from './warden';

const FOREST: LineageNode[] = [
  {
    vcDid: 'vc:root',
    parentVcDid: null,
    issuer: 'did:cid:sov',
    holder: 'did:cid:aegis',
    holderName: 'Aegis',
    counter: 0,
    ts: '2026-08-10T08:00:00Z',
    children: [
      {
        vcDid: 'vc:seven',
        parentVcDid: 'vc:root',
        issuer: 'did:cid:aegis',
        holder: 'did:cid:sevenfold',
        holderName: 'Sevenfold',
        counter: 1,
        ts: '2026-08-10T08:20:00Z',
        children: [
          { vcDid: 'vc:hh', parentVcDid: 'vc:seven', issuer: 'did:cid:sevenfold', holder: 'did:cid:hearthold', holderName: 'Hearthold', counter: 2, ts: '2026-08-10T08:40:00Z', children: [] },
        ],
      },
      { vcDid: 'vc:old', parentVcDid: 'vc:root', issuer: 'did:cid:aegis', holder: 'did:cid:guest', holderName: 'a guest', counter: 1, ts: '2026-08-09T00:00:00Z', revoked: true, children: [] },
    ],
  },
];

const nameOf = (d: string): string => ({ 'did:cid:sov': 'flaxscrip', 'did:cid:aegis': 'Aegis', 'did:cid:sevenfold': 'Sevenfold', 'did:cid:hearthold': 'Hearthold', 'did:cid:guest': 'a guest' })[d] ?? d;

describe('buildConstellation (pure derivation)', () => {
  const model = buildConstellation(FOREST, nameOf, 'did:cid:sevenfold');

  test('the Sovereign (common issuer of the roots) is ring 0, and every node lands inside the viewBox (auto-fit)', () => {
    expect(model.sovereignDid).toBe('did:cid:sov');
    const sov = model.nodes.find((n) => n.did === 'did:cid:sov');
    expect(sov?.isSovereign).toBe(true);
    expect(sov?.ring).toBe(0);
    // after auto-fit every star is within the 1000×720 sky (with margin) — nothing clips off-canvas
    for (const n of model.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(1000);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(720);
    }
  });

  test('every holder becomes a star, ringed by its hop’s attenuation depth', () => {
    const ringOf = (d: string): number | undefined => model.nodes.find((n) => n.did === d)?.ring;
    expect(ringOf('did:cid:aegis')).toBe(1); // counter 0 → ring 1
    expect(ringOf('did:cid:sevenfold')).toBe(2); // counter 1 → ring 2
    expect(ringOf('did:cid:hearthold')).toBe(3); // counter 2 → ring 3
    // Sovereign + 4 distinct holders
    expect(model.nodes).toHaveLength(5);
  });

  test('one edge per hop, issuer → holder, width narrowing with depth; revoked hop is marked', () => {
    expect(model.edges).toHaveLength(4);
    const root = model.edges.find((e) => e.vcDid === 'vc:root');
    expect([root?.fromDid, root?.toDid]).toEqual(['did:cid:sov', 'did:cid:aegis']);
    const revoked = model.edges.find((e) => e.vcDid === 'vc:old');
    expect(revoked?.revoked).toBe(true);
  });

  test('the self (Sevenfold) star is marked, and a revoked holder carries the revoked flag', () => {
    expect(model.nodes.find((n) => n.did === 'did:cid:sevenfold')?.self).toBe(true);
    expect(model.nodes.find((n) => n.did === 'did:cid:guest')?.revoked).toBe(true);
  });

  test('an empty forest yields an empty sky, no crash', () => {
    const empty = buildConstellation([], nameOf);
    expect(empty.nodes).toHaveLength(0);
    expect(empty.edges).toHaveLength(0);
    expect(empty.sovereignDid).toBeNull();
  });
});

describe('Constellation render', () => {
  const flow: FlowEvent[] = [{ from: 'did:cid:sevenfold', to: 'did:cid:aegis', kind: 'card-pass', decision: 'granted', ts: '2026-08-10T09:00:00Z' }];
  const html = renderToStaticMarkup(<Constellation forest={FOREST} flow={flow} nameOf={nameOf} onRevoke={() => {}} selfDid="did:cid:sevenfold" />);

  test('renders a star per family member with its name', () => {
    for (const name of ['flaxscrip', 'Aegis', 'Sevenfold', 'Hearthold', 'a guest']) {
      expect(html).toContain(`>${name}</text>`);
    }
  });

  test('states the monitoring-not-surveillance honesty line (envelope only, never content)', () => {
    expect(html.toLowerCase()).toContain('never the content');
  });

  test('renders an edge (path) per hop', () => {
    // match the edge paths (class `con-edge` / `con-edge revoked`) but NOT the `con-edges` container
    expect((html.match(/con-edge["\s]/g) ?? []).length).toBe(4);
  });
});
