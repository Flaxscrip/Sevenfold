/**
 * The Lattice — the Sovereign's Personal Spellweb (P2 shell, Fable `Sevenfold-Lattice-shell-spec.md`).
 *
 * A LOCAL self-rendering of progression: the 64 vertices of the Q₆ lattice, each lit if a card in the
 * collection touches it. It **discloses nothing** (spec §0) — no vertex, axes, or key ever leaves this
 * component; there is no network path here at all. The pact-gated input — which vertex a card lights —
 * is read through the `AxesSource` seam (mock today; swap when the pact lands, spec §7).
 *
 * `never a score` (spec §5): the only aggregate shown is the enumerable "N/64 lit" count. The City Key
 * forge is capped at a LOCAL ceremony — render the ritual, never emit the key (spec §3).
 */
import { useMemo, useState } from 'react';
import {
  APEX,
  AXIS_VERTICES,
  cityKeyRemaining,
  isApexReady,
  isCityKeyForgeReady,
  isLatticeWalkerReady,
  LATTICE_N,
  LATTICE_WALKER_THRESHOLD,
  latticeEdges,
  latticeLayout,
  litCount,
  litVertices,
  type AxesSource,
} from '@sevenfold/cardstock/lattice';

export function LatticePanel({
  cardRefs,
  axes,
  ignited,
}: {
  cardRefs: readonly string[];
  axes: AxesSource;
  ignited: ReadonlySet<number>; // vertices lit THIS session via card:reveal — drives the ignite pulse
}): React.JSX.Element {
  const layout = useMemo(() => latticeLayout(), []);
  const edges = useMemo(() => latticeEdges(), []);
  const lit = useMemo(() => litVertices(cardRefs, axes), [cardRefs, axes]);
  const n = litCount(lit);
  const forgeReady = isCityKeyForgeReady(lit);
  const remaining = cityKeyRemaining(lit);
  // The City Key forge is a purely LOCAL ceremony — a visual that marks the moment. No bus event, no
  // egress: the κ/seal/registration are pact-gated (spec §3). `ceremony` never leaves this component.
  const [ceremony, setCeremony] = useState(false);

  return (
    <aside className="lattice">
      <div className="lattice-head">
        <h2>The Lattice</h2>
        {/* enumerable count of distinct vertices touched — never a score (spec §5) */}
        <span className="lat-count">
          {n}/{LATTICE_N} lit
        </span>
      </div>

      <svg className={`lat-web ${ceremony ? 'blaze' : ''}`} viewBox="0 0 640 640" role="img" aria-label={`${n} of ${LATTICE_N} vertices lit`}>
        {edges.map((e) => {
          const a = layout[e.a]!; // edges reference valid 0..63 vertices; layout is dense
          const b = layout[e.b]!;
          const on = lit.has(e.a) && lit.has(e.b);
          return <line key={`${e.a}-${e.b}`} className={`lat-edge ${on ? 'on' : ''}`.trim()} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
        })}
        {layout.map((p) => {
          const on = lit.has(p.v);
          const cls = ['lat-v', on ? 'lit' : 'unlit', p.v === APEX ? 'apex' : '', ignited.has(p.v) ? 'ignite' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <circle key={p.v} className={cls} cx={p.x} cy={p.y} r={p.v === APEX ? 9 : 6} data-v={p.v}>
              <title>
                vertex {p.v}
                {on ? ' · lit' : ''}
              </title>
            </circle>
          );
        })}
      </svg>

      {/* Lattice Marks — progress toward the two Concept-§6 achievements. Claimed via the same Warden
          claim→issue path as every Mark once real axes land (spec §7); the shell shows readiness only,
          it never auto-issues off mock axes. */}
      <div className="lat-marks">
        <span className={`lat-mark ${isLatticeWalkerReady(lit) ? 'ready' : ''}`.trim()}>
          Lattice Walker · {Math.min(n, LATTICE_WALKER_THRESHOLD)}/{LATTICE_WALKER_THRESHOLD}
        </span>
        <span className={`lat-mark ${isApexReady(lit) ? 'ready' : ''}`.trim()}>Apex · {isApexReady(lit) ? 'lit' : 'dark'}</span>
      </div>

      {/* City Key forge — LOCAL ceremony only; render the ritual, never emit the key (spec §3). */}
      <button className={`lat-forge ${forgeReady ? 'ready' : ''}`.trim()} disabled={!forgeReady} onClick={() => setCeremony(true)}>
        {forgeReady ? 'Forge the City Key ✦' : `City Key — ${remaining} ${remaining === 1 ? 'vertex' : 'vertices'} to go`}
      </button>
      {ceremony && (
        <div className="lat-ceremony" role="status">
          ✦ The constellation blazes. <em>Forge-ready — awaiting the City Key pact.</em> No key is emitted; the seal and
          registration are pact-gated.
        </div>
      )}
    </aside>
  );
}

// Re-export the axis-vertex constant for callers that want to annotate the forge path.
export { AXIS_VERTICES };
