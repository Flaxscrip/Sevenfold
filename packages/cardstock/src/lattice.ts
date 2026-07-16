/**
 * The Lattice — the Q₆ Spellweb geometry + local progression logic (P2 shell, Fable
 * `Sevenfold-Lattice-shell-spec.md`). Pure and browser-safe: no I/O, no network, no `node:*`. This is
 * a LOCAL self-rendering of the Sovereign's own progression; per the axes-pact law (spec §0) NOTHING
 * here discloses a vertex/axes/key off-device — the module has no egress at all. A picture you draw of
 * yourself, for yourself, crosses no boundary.
 *
 * The one pact-dependent input — which vertex (0..63 axes value) a card lights — is fenced behind the
 * `AxesSource` seam (spec §2). Today a `mockAxesSource()`; when the pact lands only the seam changes
 * (spec §7). Everything else — geometry, lit-set, counts, Mark thresholds, City-Key readiness — is
 * final and does not move.
 *
 * `never a score` (spec §5): this module exposes an ENUMERABLE count (distinct vertices lit) and
 * DISCRETE predicates only. There is deliberately no getter that returns an aggregate scalar ranking
 * the Sovereign, nor any serialization of a standing 6-D profile. Proven in `scripts/e2e-lattice.ts`.
 */

export const LATTICE_N = 64; // Q₆: 64 vertices (6-bit), 0..63
export const LATTICE_STRATA = 7; // popcount strata 0..6
export const APEX = 63; // all six axes lit
export const AXIS_VERTICES = [1, 2, 4, 8, 16, 32] as const; // the six single-axis vertices (ring 1)

/** Hamming weight (number of axes lit) of a 6-bit vertex. */
export function popcount(v: number): number {
  let n = 0;
  for (let x = v & 63; x; x &= x - 1) n++;
  return n;
}

export interface VertexPos {
  readonly v: number;
  readonly stratum: number;
  readonly x: number;
  readonly y: number;
}

/**
 * Deterministic Q₆ layout — rings by stratum (popcount), angle by order within stratum. Reuses the
 * Sigil-Rite / Star-console geometry verbatim (`r = s===0 ? 0 : 38 + s*43`, `a = i/len·2π + s·0.42`):
 * one geometry, three uses — so the progression constellation, the City-Key manifold, and the
 * proof-of-human rite all draw the same board. Coordinates in a 640×640 box.
 */
export function latticeLayout(): readonly VertexPos[] {
  const CX = 320;
  const CY = 320;
  const byStratum: number[][] = Array.from({ length: LATTICE_STRATA }, () => []);
  for (let v = 0; v < LATTICE_N; v++) byStratum[popcount(v)]!.push(v); // popcount(v) ∈ 0..6, always in range
  const out: VertexPos[] = [];
  byStratum.forEach((vs, s) => {
    const r = s === 0 ? 0 : 38 + s * 43;
    vs.forEach((v, i) => {
      const a = (i / vs.length) * 2 * Math.PI + s * 0.42;
      out[v] = { v, stratum: s, x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) };
    });
  });
  return out;
}

export interface LatticeEdge {
  readonly a: number;
  readonly b: number;
}

/** Hamming-1 edges (one axis toggled): 192 undirected edges of the hypercube. */
export function latticeEdges(): readonly LatticeEdge[] {
  const out: LatticeEdge[] = [];
  for (let v = 0; v < LATTICE_N; v++) {
    for (let b = 0; b < 6; b++) {
      const u = v ^ (1 << b);
      if (u > v) out.push({ a: v, b: u });
    }
  }
  return out;
}

/**
 * The one seam that awaits the pact (spec §2): which vertex (0..63) a card lights, or `null` if
 * unassigned / axes-free. This is the pact's A1 (axis *meaning*) + A2 (who *assigns*). Swap the
 * implementation when the pact lands; nothing else in the shell changes (spec §7).
 */
export interface AxesSource {
  vertexOf(cardRef: string): number | null;
}

/**
 * @provisional MOCK axes — a deterministic placeholder so the whole shell renders and animates against
 * real-shaped data before the pact. Hashes the cardRef to a stable 0..63 (FNV-1a; no `Math.random`, so
 * it is byte-stable across runs). This carries NO axis meaning, discloses nothing, and is replaced
 * wholesale by the pact's real derivation (mechanical default + Sovereign triage override, A2).
 */
export function mockAxesSource(): AxesSource {
  return {
    vertexOf(cardRef: string): number {
      let h = 0x811c9dc5;
      for (let i = 0; i < cardRef.length; i++) {
        h ^= cardRef.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
      }
      return (h >>> 0) & 63;
    },
  };
}

/**
 * The distinct vertices a collection lights — an enumerable Set, never a scalar (spec §5). Cards whose
 * vertex is `null` (axes-free / unassigned) light nothing.
 */
export function litVertices(cardRefs: readonly string[], axes: AxesSource): Set<number> {
  const lit = new Set<number>();
  for (const ref of cardRefs) {
    const v = axes.vertexOf(ref);
    if (v !== null) lit.add(v);
  }
  return lit;
}

/**
 * The collector readout "N / 64" — a count of distinct vertices touched. No more a "sovereignty
 * number" than "214 books" is a person's worth (spec §5). This is the ONLY aggregate the Lattice emits.
 */
export function litCount(lit: ReadonlySet<number>): number {
  return lit.size;
}

// ── Lattice Marks (Concept §6) — discrete, threshold-gated, claimed never imposed ─────────────────
export const LATTICE_WALKER_THRESHOLD = 32;

/** Lattice Walker — half the constellation lit. */
export function isLatticeWalkerReady(lit: ReadonlySet<number>): boolean {
  return lit.size >= LATTICE_WALKER_THRESHOLD;
}

/** Apex — the all-axes vertex (63) lit. */
export function isApexReady(lit: ReadonlySet<number>): boolean {
  return lit.has(APEX);
}

/**
 * City Key forge-readiness (spec §3): the six single-axis vertices AND the apex all lit. In the shell
 * this gates a LOCAL ceremony only — the κ computation, the seal, and constellation registration are
 * pact-gated (A4/A5). Render the ceremony; never emit the key.
 */
export function isCityKeyForgeReady(lit: ReadonlySet<number>): boolean {
  return AXIS_VERTICES.every((v) => lit.has(v)) && lit.has(APEX);
}

/** The vertices still dark on the road to a City Key (for an honest "N to go" readout). */
export function cityKeyRemaining(lit: ReadonlySet<number>): number {
  return [...AXIS_VERTICES, APEX].filter((v) => !lit.has(v)).length;
}
