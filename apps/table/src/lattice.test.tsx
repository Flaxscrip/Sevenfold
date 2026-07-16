/**
 * LatticePanel render check (P2 shell). Locks the shell's UI invariants: the full 64-vertex
 * constellation renders; lit/unlit is a function of the AxesSource; the "N/64 lit" readout is the ONLY
 * aggregate shown (never a score, spec §5); `card:reveal`-ignited vertices get the ignite class; and
 * the City Key forge is gated to readiness (a local ceremony, never an emitted key, spec §3).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { AxesSource } from '@sevenfold/cardstock/lattice';
import { APEX, AXIS_VERTICES, LATTICE_N } from '@sevenfold/cardstock/lattice';

import { LatticePanel } from './lattice';

/** A fixed AxesSource: ref `vN` lights vertex N; anything else is axes-free (null). */
const fixed: AxesSource = { vertexOf: (r) => (/^v(\d+)$/.test(r) ? Number(r.slice(1)) & 63 : null) };
const refsFor = (vertices: readonly number[]): string[] => vertices.map((v) => `v${v}`);

const render = (props: Parameters<typeof LatticePanel>[0]): string => renderToStaticMarkup(<LatticePanel {...props} />);

describe('LatticePanel', () => {
  test('renders all 64 vertices of the Q₆ lattice', () => {
    const html = render({ cardRefs: [], axes: fixed, ignited: new Set() });
    expect((html.match(/class="lat-v[^"]*"/g) ?? []).length).toBe(LATTICE_N);
  });

  test('lit/unlit is a pure function of the AxesSource', () => {
    const lit = [1, 2, 3];
    const html = render({ cardRefs: refsFor(lit), axes: fixed, ignited: new Set() });
    // exactly the touched vertices carry `lit`; the rest are `unlit`
    expect((html.match(/lat-v[^"]*\blit\b/g) ?? []).length).toBe(lit.length);
    expect((html.match(/lat-v[^"]*\bunlit\b/g) ?? []).length).toBe(LATTICE_N - lit.length);
  });

  test('the readout is the enumerable N/64 count — the only aggregate, never a score (§5)', () => {
    const html = render({ cardRefs: refsFor([5, 9, 40]), axes: fixed, ignited: new Set() });
    expect(html).toContain(`3/${LATTICE_N} lit`);
    // no scalar "score"/"rank"/"profile" surfaced anywhere in the panel
    expect(html.toLowerCase()).not.toMatch(/score|rank|profile/);
  });

  test('card:reveal-ignited vertices carry the ignite class (the reveal’s second audience)', () => {
    const html = render({ cardRefs: refsFor([7]), axes: fixed, ignited: new Set([7]) });
    expect(html).toMatch(/class="lat-v[^"]*\bignite\b[^"]*"/);
  });

  test('City Key forge is disabled until the six axis vertices + apex are all lit (local ceremony, §3)', () => {
    const notReady = render({ cardRefs: refsFor([...AXIS_VERTICES]), axes: fixed, ignited: new Set() }); // missing apex
    expect(notReady).toMatch(/lat-forge[^"]*"[^>]*disabled/);
    expect(notReady).toContain('to go');

    const ready = render({ cardRefs: refsFor([...AXIS_VERTICES, APEX]), axes: fixed, ignited: new Set() });
    expect(ready).toContain('Forge the City Key');
    expect(ready).not.toMatch(/lat-forge[^"]*"[^>]*disabled/);
    // the shell renders the ceremony button but emits no key — there is no vertex/key value in the markup
    expect(ready).not.toMatch(/key["']?\s*[:=]/i);
  });
});
