/**
 * The Family Constellation — the Sovereign's spatial, near-real-time watch over the family's attenuated
 * authority (the invocation dashboard's LineagePane + FlowPane, rendered as a night sky instead of lists).
 *
 * It is a PURE VIEW over data the Table already holds: the delegation `forest` (LineageNode[]) becomes
 * the stars + edges, the A2A `flow` (FlowEvent[]) becomes the pulses, and `onRevoke(vcDid)` is the one
 * governance action (a hop cut fails closed at next use and collapses its subtree). No new backend, no
 * new DataSource call — it reads the same live state as `FamilyDashboard` (Hearthold's brief: a pure UI
 * over the shipped watch — envelope + authority only, never content).
 *
 * Live-honesty: pulses fire only from NEW flow events (diffed across renders) — the constellation moves
 * because the family actually acted, never on a canned loop. In the mock, `subscribeWatch` appends real
 * FlowEvents on a timer, so `dev:table` breathes through the exact same flow-diff path as production.
 */
import { useEffect, useMemo, useRef, useState } from 'react';

import type { FlowEvent, LineageNode } from './warden';

// ── Geometry (viewBox) ──────────────────────────────────────────────────────
const VB_W = 1000;
const VB_H = 720;
const CX = VB_W * 0.42;
const CY = VB_H * 0.5;
const RING_BASE = 232; // radius of ring 1 (the Sovereign's direct delegates)
const RING_GAP = 150; // added radius per attenuation depth

/** A star in the sky — an agent (or the Sovereign) holding authority. */
export interface ConstellationNode {
  did: string;
  name: string;
  ring: number; // 0 = Sovereign (centre); 1 = direct delegates; deeper = more attenuated
  angle: number; // radians
  x: number;
  y: number;
  revoked: boolean;
  isSovereign: boolean;
  self: boolean; // this is Sevenfold (you)
  held: number; // how many live hops this agent holds
}

/** A delegation edge — an authority hop, issuer → holder, width narrowing with depth. */
export interface ConstellationEdge {
  fromDid: string;
  toDid: string;
  vcDid: string; // the hop's credential — the revoke target
  counter: number; // attenuation depth (0 = root)
  revoked: boolean;
}

export interface ConstellationModel {
  nodes: ConstellationNode[];
  edges: ConstellationEdge[];
  sovereignDid: string | null;
}

const polar = (r: number, a: number): { x: number; y: number } => ({ x: CX + r * Math.cos(a), y: CY + r * Math.sin(a) });

/**
 * Derive the sky from the live lineage forest — PURE (unit-tested). The Sovereign (the common `issuer`
 * of the roots) sits at the centre; every `holder` becomes a star ringed by its hop's `counter`
 * (attenuation depth); each node yields an `issuer → holder` edge. An agent that holds several hops is
 * placed once, at its shallowest ring. Revoked hops mark both the edge and (fail-closed) the holder.
 */
export function buildConstellation(forest: LineageNode[], nameOf: (did: string) => string, selfDid?: string): ConstellationModel {
  const roots = forest;
  const sovereignDid = roots.find((r) => r.issuer)?.issuer ?? null;

  const nodes = new Map<string, ConstellationNode>();
  const edges: ConstellationEdge[] = [];

  if (sovereignDid) {
    nodes.set(sovereignDid, {
      did: sovereignDid,
      name: nameOf(sovereignDid),
      ring: 0,
      angle: 0,
      x: CX,
      y: CY,
      revoked: false,
      isSovereign: true,
      self: false,
      held: 0,
    });
  }

  // Assign each root an angle around ring 1; children fan out around their parent's angle.
  const place = (node: LineageNode, angle: number): void => {
    const ring = node.counter + 1;
    const r = RING_BASE + (ring - 1) * RING_GAP;
    const { x, y } = polar(r, angle);
    const existing = nodes.get(node.holder);
    if (!existing || ring < existing.ring) {
      nodes.set(node.holder, {
        did: node.holder,
        name: node.holderName ?? nameOf(node.holder),
        ring,
        angle,
        x,
        y,
        revoked: node.revoked === true,
        isSovereign: false,
        self: selfDid ? node.holder === selfDid : false,
        held: (existing?.held ?? 0) + (node.revoked ? 0 : 1),
      });
    } else if (!node.revoked) {
      existing.held += 1;
    }
    const issuerDid = node.issuer ?? sovereignDid ?? node.holder;
    edges.push({ fromDid: issuerDid, toDid: node.holder, vcDid: node.vcDid, counter: node.counter, revoked: node.revoked === true });

    // Children fan within a shrinking arc centred on this node's angle, PLUS a per-hop spiral rotation
    // so a mostly-linear delegation chain curves around the centre (a constellation, not a straight ray
    // that shoots off-canvas).
    const kids = node.children ?? [];
    const spread = Math.min(Math.PI / 2, 0.5 + kids.length * 0.18);
    const SPIRAL = 0.85;
    kids.forEach((kid, i) => {
      const frac = kids.length === 1 ? 0 : i / (kids.length - 1) - 0.5;
      place(kid, angle + SPIRAL + frac * spread);
    });
  };

  roots.forEach((root, i) => {
    const a = roots.length === 1 ? -Math.PI / 2 : (i / roots.length) * 2 * Math.PI - Math.PI / 2;
    place(root, a);
  });

  // Auto-fit: scale + translate every node so the whole sky fits the viewBox and centres, whatever the
  // topology (a linear chain, a wide star). Never zoom IN past natural size (cap at 1); leave room below
  // for the two-line labels.
  const list = [...nodes.values()];
  if (list.length > 1) {
    const PAD = 70;
    const LABEL_H = 34; // extra room under the lowest node for its name/role text
    const xs = list.map((n) => n.x);
    const ys = list.map((n) => n.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys) + LABEL_H;
    const bw = Math.max(1, maxX - minX);
    const bh = Math.max(1, maxY - minY);
    const scale = Math.min(1, (VB_W - 2 * PAD) / bw, (VB_H - 2 * PAD) / bh);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    for (const n of list) {
      n.x = CX + (n.x - cx) * scale;
      n.y = CY + (n.y - cy) * scale;
    }
  }

  return { nodes: list, edges, sovereignDid };
}

/** A gently-curved path between two points (a slight bow so parallel edges separate). */
function edgePath(a: { x: number; y: number }, b: { x: number; y: number }): string {
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return `M ${a.x} ${a.y} Q ${mx - dy * 0.08} ${my + dx * 0.08} ${b.x} ${b.y}`;
}

// A flow event's visual identity: message/card-pass = cyan, delegate = violet, invocation = gold; a
// denied outcome always reads red (and bounces back — ∧ can't climb: attenuated authority never widens).
function pulseColorVar(e: FlowEvent): string {
  if (e.decision === 'denied') return 'var(--con-red)';
  if (e.kind === 'card-pass' || e.kind === 'message') return 'var(--con-cyan)';
  if (e.kind === 'delegate') return 'var(--con-violet)';
  return 'var(--con-gold)';
}

const flowKey = (e: FlowEvent): string => `${e.ts}|${e.from}|${e.to}|${e.kind}`;

interface TipState {
  x: number;
  y: number;
  node?: ConstellationNode;
  edge?: ConstellationEdge & { fromName: string; toName: string };
}

export function Constellation({
  forest,
  flow,
  nameOf,
  onRevoke,
  selfDid,
}: {
  forest: LineageNode[];
  flow: FlowEvent[];
  nameOf: (did: string) => string;
  onRevoke: (vcDid: string) => void | Promise<void>;
  selfDid?: string;
}): React.JSX.Element {
  const model = useMemo(() => buildConstellation(forest, nameOf, selfDid), [forest, nameOf, selfDid]);
  const byDid = useMemo(() => new Map(model.nodes.map((n) => [n.did, n])), [model]);

  const pulseLayer = useRef<SVGGElement | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Resolve a flow endpoint DID to a star. Invocations target the Warden (`to` = a warden/sovereign
  // DID not in the tree) — those climb toward the centre. Unknown senders are skipped (no phantom star).
  const resolveNode = useMemo(() => {
    return (did: string): ConstellationNode | null => {
      const n = byDid.get(did);
      if (n) return n;
      // an invocation's counterparty (the Warden) or the Sovereign's own DID → the centre
      if (model.sovereignDid && (did === model.sovereignDid || /warden|parent|sovereign/i.test(did))) {
        return byDid.get(model.sovereignDid) ?? null;
      }
      return null;
    };
  }, [byDid, model.sovereignDid]);

  // Fire a pulse dot along an edge. Refused pulses bounce back before arrival (authority can't climb).
  const firePulse = useRef<(from: ConstellationNode, to: ConstellationNode, color: string, refused: boolean) => void>(() => {});
  firePulse.current = (from, to, color, refused) => {
    const layer = pulseLayer.current;
    if (!layer || reduce) return;
    const NS = 'http://www.w3.org/2000/svg';
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', edgePath(from, to));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'none');
    layer.appendChild(path);
    const len = path.getTotalLength();
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('r', '4.5');
    dot.setAttribute('fill', color);
    dot.setAttribute('filter', 'url(#con-glow)');
    layer.appendChild(dot);
    const dur = refused ? 560 : 920;
    const start = performance.now();
    const step = (now: number): void => {
      let k = Math.min(1, (now - start) / dur);
      if (refused && k > 0.6) {
        k = 0.6 - (k - 0.6); // bounce back
        dot.setAttribute('fill', 'var(--con-red)');
      }
      const pt = path.getPointAtLength(len * k);
      dot.setAttribute('cx', String(pt.x));
      dot.setAttribute('cy', String(pt.y));
      dot.setAttribute('opacity', (1 - Math.abs(0.5 - k)).toFixed(2));
      if (now - start < dur) requestAnimationFrame(step);
      else {
        dot.remove();
        path.remove();
      }
    };
    requestAnimationFrame(step);
  };

  // Diff the flow list on each change; pulse only the genuinely-new events. On first mount, seed `seen`
  // with the current backlog WITHOUT firing (so we don't burst every historical event at once).
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(flow.map(flowKey));
      return;
    }
    for (const e of flow) {
      const key = flowKey(e);
      if (seen.current.has(key)) continue;
      seen.current.add(key);
      const from = resolveNode(e.from);
      const to = resolveNode(e.to);
      if (from && to && from !== to) firePulse.current(from, to, pulseColorVar(e), e.decision === 'denied');
    }
  }, [flow, resolveNode]);

  const stars = useMemo(
    () =>
      Array.from({ length: 90 }, (_, i) => ({
        cx: ((i * 137.5) % VB_W),
        cy: ((i * 89.3) % VB_H),
        r: (i % 5) * 0.28 + 0.3,
        o: ((i % 7) * 0.06 + 0.12).toFixed(2),
      })),
    [],
  );

  const moveTip = (e: React.MouseEvent, partial: Omit<TipState, 'x' | 'y'>): void => setTip({ x: e.clientX, y: e.clientY, ...partial });

  return (
    <section className="constellation">
      <div className="con-head">
        <div>
          <h2>Family Constellation</h2>
          <p className="con-sub">A near-real-time watch — family, messages, invocations. Monitoring, not surveillance: envelope + authority only, never the content.</p>
        </div>
      </div>

      <div className="con-stage">
        <svg className="con-sky" viewBox={`0 0 ${VB_W} ${VB_H}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={`Family constellation — ${model.nodes.length} members`}>
          <defs>
            <filter id="con-glow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" result="b" />
              <feMerge>
                <feMergeNode in="b" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="con-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--con-gold)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--con-gold)" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g className="con-stars">
            {stars.map((s, i) => (
              <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill="var(--con-star)" opacity={s.o} />
            ))}
          </g>

          <g className="con-edges">
            {model.edges.map((edge) => {
              const a = byDid.get(edge.fromDid);
              const b = byDid.get(edge.toDid);
              if (!a || !b) return null;
              const w = Math.max(1.1, 3.2 - edge.counter * 0.7);
              return (
                <path
                  key={edge.vcDid}
                  className={`con-edge ${edge.revoked ? 'revoked' : ''}`.trim()}
                  d={edgePath(a, b)}
                  strokeWidth={w}
                  onMouseMove={(e) => moveTip(e, { edge: { ...edge, fromName: a.name, toName: b.name } })}
                  onMouseLeave={() => setTip(null)}
                />
              );
            })}
          </g>

          <g className="con-pulses" ref={pulseLayer} />

          <g className="con-nodes">
            {model.nodes.map((n) => {
              const R = n.isSovereign ? 26 : n.revoked ? 11 : 18;
              return (
                <g
                  key={n.did}
                  transform={`translate(${n.x},${n.y})`}
                  className="con-node"
                  onMouseMove={(e) => moveTip(e, { node: n })}
                  onMouseLeave={() => setTip(null)}
                >
                  {n.isSovereign && <circle r={56} fill="url(#con-halo)" />}
                  <circle
                    r={R}
                    className={`con-core ${n.isSovereign ? 'sov' : n.self ? 'self' : ''}`.trim()}
                    opacity={n.revoked ? 0.35 : 1}
                    filter="url(#con-glow)"
                  />
                  {n.isSovereign && <circle r={R + 7} className="con-sov-ring" fill="none" />}
                  <text y={R + 18} textAnchor="middle" className="con-label">
                    {n.name}
                  </text>
                  {/* One role hint per special node — the human Sovereign is the viewer ("you" + Sovereign);
                      the self star is the Table itself (gold), labelled distinctly so it never reads as a
                      second "you". */}
                  {n.isSovereign ? (
                    <text y={R + 31} textAnchor="middle" className="con-role">
                      Sovereign
                    </text>
                  ) : n.self ? (
                    <text y={R + 31} textAnchor="middle" className="con-role">
                      the Table
                    </text>
                  ) : null}
                </g>
              );
            })}
          </g>
        </svg>

        <div className="con-legend">
          <div className="con-lrow"><span className="con-sw edge" /> delegation (authority)</div>
          <div className="con-lrow"><span className="con-sw dot cyan" /> message · card-pass</div>
          <div className="con-lrow"><span className="con-sw dot gold" /> invocation · granted</div>
          <div className="con-lrow"><span className="con-sw dot red" /> refused / revoked (∧ can’t climb)</div>
        </div>
      </div>

      {tip && (
        <div className="con-tip" style={{ left: tip.x + 14, top: tip.y + 14 }} role="tooltip">
          {tip.node && (
            <>
              <div className="con-tip-n">{tip.node.name}</div>
              <div className="con-tip-r">{tip.node.isSovereign ? 'Sovereign' : `attenuation depth ${tip.node.ring}`}{tip.node.self ? ' · you' : ''}</div>
              <div className="con-tip-did">{tip.node.did}</div>
              <div className="con-tip-meta">
                <span>{tip.node.held} live hop{tip.node.held === 1 ? '' : 's'}</span>
                {tip.node.revoked && <span className="con-refused">revoked</span>}
              </div>
            </>
          )}
          {tip.edge && (
            <>
              <div className="con-tip-n">{tip.edge.fromName} → {tip.edge.toName}</div>
              <div className="con-tip-r">delegation · hop {tip.edge.counter + 1}</div>
              <div className="con-tip-meta">
                <span>{tip.edge.revoked ? <span className="con-refused">revoked</span> : 'active'}</span>
              </div>
              {!tip.edge.revoked && (
                <button className="con-revoke" onMouseDown={() => void onRevoke(tip.edge!.vcDid)}>
                  Revoke this hop ↯
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
