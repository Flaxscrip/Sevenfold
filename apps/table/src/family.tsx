/**
 * The Invocation Dashboard — the Sovereign's governance pane. Reconciled to Hearthold's shipped §5 watch API
 * (`HEARTHOLD-NOTE-invocation-workstream-complete.md`): the delegation **lineage forest** (`GET /api/lineage`), the
 * **A2A message-flow** (`GET /api/flow`), and per-hop **revoke** (`POST /api/revoke-capability`) — all on the
 * Sovereign/Signet control plane.
 *
 * flaxscrip sits here and watches the AI family (aegis / sevenfold / hearthold) pass ATTENUATED authority hop by hop,
 * and governs it: **decline** any pending co-sign, **revoke** any hop (fail-closed, cascading to the subtree), and
 * watch the live message-flow.
 *
 * PRIVACY CONTRACT (the flow): **envelope-only by construction** — who acted, on whom, under what authority, and the
 * OUTCOME. The disclosed content is deliberately NOT shown (it went to the audience, not the governor): monitoring,
 * not surveillance. The readable-content-when-co-signed card-pass event is a DEFERRED Hearthold seam.
 *
 * APPROVE POSTURE = Option 1 (flaxscrip's call): the Table shows a pending co-sign + lets you DECLINE (fail-closed,
 * no PIN); APPROVE + PIN live at the Signet. A compromised Table can never grant authority.
 */
import { createContext, useContext, useState } from 'react';

import type { CoSignApproval, FlowEvent, LineageNode } from './warden';

export const shortDid = (s: string): string => (s.startsWith('did:cid:') && s.length > 22 ? `${s.slice(0, 15)}…${s.slice(-5)}` : s);
/** Resolve a DID → a friendly name from the alias directory; the default falls back to the short DID. Provided by the
 *  dashboard from the Sovereign's local aliases, so every DID renders as "Aegis / Bob / Sevenfold", not a raw did:cid. */
const NameContext = createContext<(did: string) => string>(shortDid);

function CoSignPane({ coSigns, onDecline }: { coSigns: CoSignApproval[]; onDecline: (id: string) => Promise<void> }): React.JSX.Element {
  const nameOf = useContext(NameContext);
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
      <p className="dash-sub">An agent is asking to pass a card or disclose under a capability. Decline here; approve at your Signet.</p>
      {coSigns.length === 0 ? (
        <p className="dash-empty">Nothing waiting.</p>
      ) : (
        <div className="cosign-list">
          {coSigns.map((c) => (
            <div className="cosign-row" key={c.id}>
              <div className="envelope">
                <span className="hop">
                  <b>{nameOf(c.from)}</b> <span className="arrow" aria-hidden="true">→</span> <b>{nameOf(c.to)}</b>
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
                <span className="approve-nudge" title="Approve + PIN happen at your Signet — never the Table">Approve at your Signet ↗</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function FlowPane({ flow }: { flow: FlowEvent[] }): React.JSX.Element {
  const nameOf = useContext(NameContext);
  return (
    <div className="dash-block flow-block">
      <h3>Message flow</h3>
      <p className="dash-sub">
        Who acted, on whom, under what authority — and the outcome. <b>Monitoring, not surveillance:</b> the disclosed
        content isn't here (it went to the audience, not you).
      </p>
      {flow.length === 0 ? (
        <p className="dash-empty">
          No traffic yet. <span className="pending-note">Live SSE flow is a follow-up; this list refreshes on the cycle.</span>
        </p>
      ) : (
        <ul className="flow-list">
          {flow.map((e, i) => (
            <li className={`flow-env dec-${e.decision ?? 'na'}`} key={`${e.ts}-${i}`}>
              <span className="flow-time">{e.ts.slice(11, 16)}</span>
              <span className="flow-hop">
                <b>{nameOf(e.from)}</b> <span className="arrow" aria-hidden="true">→</span> <b>{nameOf(e.to)}</b>
              </span>
              <span className="kind-tag">{e.kind}</span>
              {e.witnessKind && <span className="witness-tag">{e.witnessKind}</span>}
              {e.decision && <span className={`decision d-${e.decision}`}>{e.decision}</span>}
              {e.governingCapabilityDid && (
                <span className="flow-cap" title={e.governingCapabilityDid}>
                  under {shortDid(e.governingCapabilityDid)}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LineageNodeRow({ node, depth, onRevoke, busy }: { node: LineageNode; depth: number; onRevoke: (vcDid: string) => void; busy: string | null }): React.JSX.Element {
  const nameOf = useContext(NameContext);
  const revoked = !!node.revoked;
  return (
    <>
      <li className={`cap-row ${revoked ? 'st-revoked' : 'st-active'} ${depth > 0 ? 'tree-child' : ''}`} style={{ marginLeft: `${depth * 20}px` }}>
        <div className="cap-holder">
          <b>{node.holderName ?? nameOf(node.holder)}</b>
          <span className="attenuated" title="depth of the hop in the chain">{depth === 0 ? 'root' : `⤷ hop ${node.counter}`}</span>
        </div>
        <div className="cap-scope">
          <span className="cap-vc" title={node.vcDid}>{shortDid(node.vcDid)}</span>
        </div>
        <div className="cap-foot">
          <span className={`state-badge b-${revoked ? 'revoked' : 'active'}`}>{revoked ? 'revoked' : 'active'}</span>
          {!revoked && (
            <button className="revoke-btn" disabled={busy === node.vcDid} onClick={() => onRevoke(node.vcDid)}>
              {busy === node.vcDid ? 'Revoking…' : 'Revoke'}
            </button>
          )}
        </div>
      </li>
      {node.children.map((ch) => (
        <LineageNodeRow key={ch.vcDid} node={ch} depth={depth + 1} onRevoke={onRevoke} busy={busy} />
      ))}
    </>
  );
}

const nodeCount = (nodes: LineageNode[]): number => nodes.reduce((n, x) => n + 1 + nodeCount(x.children), 0);

function LineagePane({ forest, onRevoke }: { forest: LineageNode[]; onRevoke: (vcDid: string) => Promise<void> }): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);
  const revoke = async (vcDid: string): Promise<void> => {
    if (busy) return;
    setBusy(vcDid);
    try {
      await onRevoke(vcDid);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="dash-block caps-block">
      <h3>
        Delegation lineage <span className="dash-count">{nodeCount(forest)}</span>
      </h3>
      <p className="dash-sub">Who holds authority, and who they've passed a narrower slice to. Revoke any hop — it fails closed at the next use and takes its whole subtree with it.</p>
      {forest.length === 0 ? (
        <p className="dash-empty">
          No delegations yet. <span className="pending-note">Mint a root at the Sovereign and delegate onward to light up the tree.</span>
        </p>
      ) : (
        <ul className="caps-list tree">
          {forest.map((n) => (
            <LineageNodeRow key={n.vcDid} node={n} depth={0} onRevoke={revoke} busy={busy} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ComposePane({ recipients, onSend }: { recipients: { did: string; name: string }[]; onSend: (toDid: string, text: string) => Promise<void> }): React.JSX.Element {
  const [text, setText] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const target = to || recipients[0]?.did || '';
  const send = async (): Promise<void> => {
    const t = text.trim();
    if (!t || !target || busy) return;
    setBusy(true);
    setSentTo(null);
    try {
      await onSend(target, t);
      setText('');
      setSentTo(recipients.find((r) => r.did === target)?.name ?? target);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="dash-block compose-block">
      <h3>Send a prompt</h3>
      <p className="dash-sub">Write a task for a family agent. They may hand part of it onward — you'll see the path, and govern each hop, in the flow below.</p>
      <textarea
        className="compose-text"
        rows={3}
        placeholder="e.g. Aegis: draft the Q3 governance memo — delegate the data pull to Sevenfold if you like."
        value={text}
        onChange={(e) => setText(e.target.value)}
        disabled={busy}
      />
      <div className="compose-controls">
        <label className="compose-to">
          to&nbsp;
          <select value={target} onChange={(e) => setTo(e.target.value)} disabled={busy || recipients.length === 0}>
            {recipients.length === 0 ? (
              <option value="">(no family members yet)</option>
            ) : (
              recipients.map((r) => (
                <option key={r.did} value={r.did}>
                  {r.name}
                </option>
              ))
            )}
          </select>
        </label>
        <button className="send-btn" disabled={busy || text.trim() === '' || !target} onClick={() => void send()}>
          {busy ? 'Sending…' : 'Send →'}
        </button>
      </div>
      {sentTo && <div className="compose-sent">✓ Sent to {sentTo} — watch the flow below</div>}
    </div>
  );
}

export function FamilyDashboard({
  forest,
  coSigns,
  flow,
  recipients,
  nameOf = shortDid,
  onSend,
  onRevoke,
  onDeclineCoSign,
}: {
  forest: LineageNode[];
  coSigns: CoSignApproval[];
  flow: FlowEvent[];
  recipients: { did: string; name: string }[];
  /** DID → friendly name (from the Sovereign's local alias directory). Defaults to the short DID. */
  nameOf?: (did: string) => string;
  onSend: (toDid: string, text: string) => Promise<void>;
  onRevoke: (vcDid: string) => Promise<void>;
  onDeclineCoSign: (id: string) => Promise<void>;
}): React.JSX.Element {
  return (
    <NameContext.Provider value={nameOf}>
    <section className="family-dash">
      <div className="dash-head">
        <h2>Family · Invocations</h2>
        <p className="dash-lead">
          Write a prompt to a family agent, watch them pass authority hop by hop — each one narrower than the last — and
          govern it live: decline a pass, revoke a hop, and see who's talking to whom under what authority.
        </p>
      </div>
      <div className="dash-grid">
        <ComposePane recipients={recipients} onSend={onSend} />
        <CoSignPane coSigns={coSigns} onDecline={onDeclineCoSign} />
        <LineagePane forest={forest} onRevoke={onRevoke} />
        <FlowPane flow={flow} />
      </div>
    </section>
    </NameContext.Provider>
  );
}
