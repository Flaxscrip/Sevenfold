/**
 * e2e: the Lattice shell kernel — Q₆ geometry + local progression logic (Lattice-shell spec §3/§5/§6).
 *
 * Pure — no Archon node needed. Run:  npm run e2e:lattice
 *
 * Proves the geometry (64 vertices, popcount strata, 192 hamming-1 edges) and the progression logic
 * (lit-set, enumerable count, Mark thresholds, City-Key readiness) are final; and asserts the binding
 * `never a score` discipline (spec §5): the module exposes an enumerable count + discrete predicates
 * only, NO aggregate-scalar / full-vector / profile getter reachable as an export.
 */
import * as lattice from '@sevenfold/cardstock/lattice';

const {
  APEX,
  AXIS_VERTICES,
  LATTICE_N,
  LATTICE_STRATA,
  LATTICE_WALKER_THRESHOLD,
  cityKeyRemaining,
  isApexReady,
  isCityKeyForgeReady,
  isLatticeWalkerReady,
  latticeEdges,
  latticeLayout,
  litCount,
  litVertices,
  mockAxesSource,
  popcount,
} = lattice;

const assert = (cond: boolean, msg: string): void => {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  process.stdout.write(`  ✓ ${msg}\n`);
};

function main(): void {
  // ── Geometry ────────────────────────────────────────────────────────────────
  const layout = latticeLayout();
  assert(layout.length === LATTICE_N && LATTICE_N === 64, 'L1 layout has 64 vertices (Q₆)');
  assert(layout.every((p, i) => p.v === i), 'L2 layout is indexed by vertex value 0..63');

  // strata sizes are the binomial row C(6,k): 1,6,15,20,15,6,1
  const strata = Array.from({ length: LATTICE_STRATA }, () => 0);
  for (let v = 0; v < LATTICE_N; v++) strata[popcount(v)]++;
  assert(JSON.stringify(strata) === JSON.stringify([1, 6, 15, 20, 15, 6, 1]), 'L3 popcount strata are C(6,k) = 1,6,15,20,15,6,1');
  assert(layout[0].stratum === 0 && popcount(APEX) === 6, 'L4 vertex 0 is the origin stratum; apex 63 has all six axes');

  const edges = latticeEdges();
  assert(edges.length === 192, 'L5 hamming-1 edges = 192 (64·6/2)');
  assert(edges.every((e) => popcount(e.a ^ e.b) === 1 && e.a < e.b), 'L6 every edge toggles exactly one axis, listed once');

  // ── The mock axes seam (§2) — deterministic, in-range ────────────────────────
  const axes = mockAxesSource();
  assert([...'abcdefghij'].every((c) => { const v = axes.vertexOf(c)!; return v >= 0 && v <= 63; }), 'L7 mockAxesSource maps every ref into 0..63');
  assert(axes.vertexOf('art-shared') === axes.vertexOf('art-shared'), 'L8 mock axes are deterministic (byte-stable, same ref → same vertex)');

  // ── Progression logic (§3) ───────────────────────────────────────────────────
  const empty = litVertices([], axes);
  assert(litCount(empty) === 0 && !isLatticeWalkerReady(empty) && !isApexReady(empty), 'L9 empty collection lights nothing; no Marks ready');

  // Hand-built AxesSource so thresholds are exact, not hostage to the mock hash.
  const fixed = (m: Record<string, number>): lattice.AxesSource => ({ vertexOf: (r) => (r in m ? m[r] : null) });
  const walkRefs = Array.from({ length: 32 }, (_, i) => `c${i}`);
  const litWalk = litVertices(walkRefs, fixed(Object.fromEntries(walkRefs.map((r, i) => [r, i]))));
  assert(litCount(litWalk) === 32, 'L10 32 distinct vertices → count 32');
  assert(isLatticeWalkerReady(litWalk) && LATTICE_WALKER_THRESHOLD === 32, 'L11 Lattice Walker ready at 32 vertices lit');

  const litApex = litVertices(['x'], fixed({ x: APEX }));
  assert(isApexReady(litApex), 'L12 Apex Mark ready when vertex 63 is lit');

  // City Key: the six single-axis vertices AND the apex, all lit (§3)
  const cityRefs = [...AXIS_VERTICES, APEX].map((v) => `k${v}`);
  const cityMap = Object.fromEntries(cityRefs.map((r, i) => [r, [...AXIS_VERTICES, APEX][i]]));
  const litCity = litVertices(cityRefs, fixed(cityMap));
  assert(isCityKeyForgeReady(litCity) && cityKeyRemaining(litCity) === 0, 'L13 City Key forge-ready when all six axis vertices + apex lit');
  const minusOne = litVertices(cityRefs.slice(1), fixed(cityMap));
  assert(!isCityKeyForgeReady(minusOne) && cityKeyRemaining(minusOne) === 1, 'L14 one vertex short → not forge-ready, 1 to go');

  // ── `never a score` discipline (§5) — structural, asserted like the token contract ───────────────
  const exportNames = Object.keys(lattice);
  const forbidden = exportNames.filter((n) => /score|profile|rank|fullvector|axesprofile|vector/i.test(n));
  assert(forbidden.length === 0, `L15 never a score: no aggregate-scalar/profile/vector getter exported (found: ${forbidden.join(', ') || 'none'})`);
  assert(litVertices(['a', 'b'], axes) instanceof Set, 'L16 progression is an enumerable Set of vertices, not a scalar');
  assert(typeof litCount(empty) === 'number' && litCount(empty) <= LATTICE_N, 'L17 the only aggregate is the enumerable N/64 count, bounded by 64');

  process.stdout.write('\nLattice shell kernel: all vectors pass.\n');
}

main();
