/**
 * The Invocation Dashboard — the Sovereign's governance pane (Aegis `AEGIS-HANDOFF-invocation-dashboard.md`).
 *
 * flaxscrip sits here and watches the AI family (aegis / sevenfold / hearthold) pass ATTENUATED authority to each
 * other — each hop only narrowing the last — and governs it: **decline** any pending co-sign, **revoke** any hop
 * (fail-closed at the next use), and watch the **live A2A message-flow**.
 *
 * Three panes buildable today (single-hop): pending co-signs, the capability chain, and the flow view. The live
 * MULTI-HOP lineage tree + the SSE-driven flow are Hearthold §5 — the shells here extend to them without a rewrite.
 *
 * PRIVACY CONTRACT (the flow view): the **envelope is ALWAYS shown** (who→who, kind, authority, co-sign status); the
 * **content** appears ONLY when a `readable` pass was co-signed to the Sovereign (the backend attaches the rendering,
 * so we gate on `content` being present) — otherwise the words stay sealed: "🔒 encrypted to <recipient>".
 *
 * APPROVE POSTURE = Option 1 (flaxscrip's call, consistent with spend): the Table shows the pending + lets you
 * DECLINE (fail-closed, no PIN); APPROVE + PIN live at the Signet's own surface. A compromised Table can never grant
 * authority — so there is deliberately no Table approve button, only an "approve at your Signet" nudge.
 */
import { useState } from 'react';

import type { A2AEnvelope, CapabilityRecord, CoSignApproval } from './warden';

const shortDid = (s: string): string => (s.startsWith('did:cid:') && s.length > 22 ? `${s.slice(0, 15)}…${s.slice(-5)}` : s);
/** Prefer a friendly name; shorten a bare DID for display. */
const agent = (s: string): string => shortDid(s);

function CoSignPane({ coSigns, onDecline }: { coSigns: CoSignApproval[]; onDecline: (id: string) => Promise<void> }): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const decline = async (id: string): Promise<void> => {
    if (busy) return;
    setBusy(id);
    try {
      await onDecline(id);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="dash-block cosign-block">
      <h3>
        Pending co-signs <span className="dash-count">{coSigns.length}</span>
      </h3>
      <p className="dash-sub">An agent is asking to pass a card or disclose under a capability. You decide — approve at your Signet, or decline here.</p>
      {coSigns.length === 0 ? (
        <p className="dash-empty">Nothing waiting.</p>
      ) : (
        <div className="cosign-list">
          {coSigns.map((c) => (
            <div className="cosign-row" key={c.id}>
              <div className="envelope">
                <span className="hop">
                  <b>{agent(c.from)}</b> <span className="arrow" aria-hidden="true">→</span> <b>{agent(c.to)}</b>
                </span>
                <span className={`kind-tag k-${c.kind}`}>{c.kind}</span>
                <span className={`read-tag ${c.readable ? 'readable' : 'prov'}`}>{c.readable ? 'readable' : 'provenance'}</span>
              </div>
              {c.summary && <div className="cosign-summary">{c.summary}</div>}
              {c.capabilityDid && <div className="cosign-cap" title={c.capabilityDid}>under {shortDid(c.capabilityDid)}</div>}
              <div className="cosign-controls">
                <button className="decline" disabled={busy === c.id} onClick={() => void decline(c.id)}>
                  {busy === c.id ? 'Declining…' : 'Decline'}
                </button>
                {/* Option 1: no Table approve — PIN lives at the Signet. */}
                <span className="approve-nudge" title="Approve + PIN happen at your Signet — never the Table">Approve at your Signet ↗</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const COSIGN_LABEL: Record<A2AEnvelope['coSign'], string> = {
  pending: '⧖ awaiting co-sign',
  approved: '✓ co-signed',
  denied: '✗ denied',
  none: 'no co-sign',
};

function A2AFlowPane({ flow }: { flow: A2AEnvelope[] }): React.JSX.Element {
  return (
    <div className="dash-block flow-block">
      <h3>Live message flow</h3>
      <p className="dash-sub">
        Who's talking to whom, under what authority. The <em>envelope</em> is always visible; the <em>words</em> only when a
        readable pass was co-signed to you.
      </p>
      {flow.length === 0 ? (
        <p className="dash-empty">
          No traffic yet. <span className="pending-note">The live stream arrives with Hearthold's watch backend (§5).</span>
        </p>
      ) : (
        <ul className="flow-list">
          {flow.map((e) => (
            <li className={`flow-env cs-${e.coSign}`} key={e.id}>
              <span className="flow-time">{e.at.slice(11, 16)}</span>
              <span className="flow-hop">
                <b>{agent(e.from)}</b> <span className="arrow" aria-hidden="true">→</span> <b>{agent(e.to)}</b>
              </span>
              <span className={`kind-tag k-${e.kind}`}>{e.kind}</span>
              <span className={`cosign-status s-${e.coSign}`}>{COSIGN_LABEL[e.coSign]}</span>
              {/* Privacy contract: content shows ONLY when present (backend attaches it iff readable && co-signed). */}
              <div className="flow-content">
                {e.content ? <span className="disclosed">{e.content}</span> : <span className="sealed">🔒 encrypted to {agent(e.to)}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CapabilitiesPane({ capabilities, onRevoke }: { capabilities: CapabilityRecord[]; onRevoke: (credentialDid: string) => Promise<void> }): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const revoke = async (did: string): Promise<void> => {
    if (busy) return;
    setBusy(did);
    try {
      await onRevoke(did);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="dash-block caps-block">
      <h3>
        Capability chain <span className="dash-count">{capabilities.length}</span>
      </h3>
      <p className="dash-sub">Authority the family holds — each hop narrower than its parent. Revoke any hop; it fails closed at the next use.</p>
      {capabilities.length === 0 ? (
        <p className="dash-empty">No capabilities granted.</p>
      ) : (
        <ul className="caps-list">
          {capabilities.map((c) => (
            <li className={`cap-row st-${c.state} ${c.parent ? 'child' : 'root'}`} key={c.credentialDid}>
              <div className="cap-holder">
                <b>{agent(c.holderName ?? c.holder)}</b>
                {c.parent && (
                  <span className="attenuated" title="a narrowed hop of its parent capability">
                    ⤷ attenuated
                  </span>
                )}
              </div>
              <div className="cap-scope">
                <span className="cap-ops">{c.operations.join(', ')}</span>
                {c.resources.length > 0 && (
                  <>
                    {' on '}
                    <span className="cap-res">{c.resources.join(', ')}</span>
                  </>
                )}
                <span className="cap-ceiling" title="the highest sensitivity this hop may disclose">≤ {c.ceiling}</span>
                {c.expires && <span className="cap-exp">until {c.expires.slice(0, 10)}</span>}
              </div>
              <div className="cap-foot">
                <span className={`state-badge b-${c.state}`}>{c.state}</span>
                {c.state === 'active' && (
                  <button className="revoke-btn" disabled={busy === c.credentialDid} onClick={() => void revoke(c.credentialDid)}>
                    {busy === c.credentialDid ? 'Revoking…' : 'Revoke'}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function FamilyDashboard({
  capabilities,
  coSigns,
  flow,
  onRevoke,
  onDeclineCoSign,
}: {
  capabilities: CapabilityRecord[];
  coSigns: CoSignApproval[];
  flow: A2AEnvelope[];
  onRevoke: (credentialDid: string) => Promise<void>;
  onDeclineCoSign: (id: string) => Promise<void>;
}): React.JSX.Element {
  return (
    <section className="family-dash">
      <div className="dash-head">
        <h2>Family · Invocations</h2>
        <p className="dash-lead">
          Watch the family pass authority hop by hop — each one narrower than the last — and govern it live: decline a pass,
          revoke a hop, read only what's been disclosed to you.
        </p>
      </div>
      <div className="dash-grid">
        <CoSignPane coSigns={coSigns} onDecline={onDeclineCoSign} />
        <A2AFlowPane flow={flow} />
        <CapabilitiesPane capabilities={capabilities} onRevoke={onRevoke} />
      </div>
    </section>
  );
}
