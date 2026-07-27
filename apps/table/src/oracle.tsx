/**
 * The Oracle — Divination → Forge → Burn (P1 §5), the crafting ladder.
 *
 * A **Divination** is a free, local recall answer: an unsealed *draft* card — dashed frame, no seal,
 * machine-derived, never leaves the house. Forging it pays the ritual cost (step-up per sensitivity)
 * to mint an **Attestation scroll**: a single-use, expiring credential that **burns on play**. Weak
 * scrolls expose weak evidence, which is the motivation to witness more. Scrolls burn; decks remain.
 */
import { useState } from 'react';

import { ScopeTag } from './cards';
import type { CardPassAck, ProofRecord, RecallResultView, PresentResponse } from './warden';

/** The send-side state for passing a scroll to a peer Sovereign. The co-sign fires server-side at the
 *  member's Signet during `passing`, so this doubles as the "approve on your Signet" moment. */
export type PassStatus =
  | { phase: 'passing' }
  | { phase: 'done'; ack: CardPassAck }
  | { phase: 'error'; message: string };

export function DivinationCard({
  draft,
  onForge,
  onDeepen,
  deepening,
}: {
  draft: RecallResultView;
  onForge: () => void;
  /** Re-run the recall over MEDIUM+ content — a real step-up to the member's Signet (live+logged-in, or mock). */
  onDeepen?: () => void;
  deepening?: boolean;
}): React.JSX.Element {
  return (
    <div className="card v-draft draft">
      <div className="frame s-draft">
        <div className="type-line">
          <span className="kind">divination</span>
          <span className="sens">draft</span>
        </div>
        <div className="draft-answer">{draft.answer}</div>
        <div className="draft-cites">
          <div className="cites-head">cites {draft.citations.length} observation{draft.citations.length === 1 ? '' : 's'}</div>
          <ul>
            {draft.citations.map((c) => (
              <li key={c.artefactId}>
                {c.kind} · {c.observedAt.slice(0, 10)} · {c.score.toFixed(2)}{' '}
                {/* citation partition origin from RecallCitationView.scope (Phase 0) — same scope
                    token as the card frame, so private-vs-shared reads identically everywhere. */}
                {c.scope && <ScopeTag scope={c.scope} />}
              </li>
            ))}
          </ul>
        </div>
        <div className="draft-foot">
          <span className="machine">machine-derived · never leaves the house</span>
          <div className="draft-actions">
            {/* Recall defaults to ≤LOW (Hearthold's recall ceiling); deepen to draw on MEDIUM+ under a step-up. */}
            {onDeepen && (
              <button className="deepen" disabled={deepening} onClick={onDeepen} title="Search MEDIUM+ notes — approve a step-up on your Signet">
                {deepening ? 'Approve on your Signet…' : 'Divine deeper ⭘'}
              </button>
            )}
            <button className="forge" onClick={onForge}>
              Forge scroll →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ScrollCard({
  scroll,
  onPresent,
  presented,
  burned,
  onPass,
  pass,
}: {
  scroll: ProofRecord;
  onPresent: () => void;
  presented: PresentResponse | null;
  /** Sticky: once presented-and-verified, the scroll stays spent even as replays are refused. */
  burned: boolean;
  /** Pass this scroll to a peer Sovereign (the Warden delivers over DIDComm; co-sign at the member's Signet). */
  onPass: (toDid: string) => void;
  pass: PassStatus | null;
}): React.JSX.Element {
  const evidence = scroll.evidence?.[0];
  const [toDid, setToDid] = useState('');
  // Only a granted scroll (one with a real credential) can be passed; block a re-submit while in flight.
  const canPass = !!scroll.credentialDid && pass?.phase !== 'passing';
  return (
    <div className={`card scroll ${burned ? 'burned' : ''}`}>
      <div className="frame s-scroll">
        <div className="type-line">
          <span className="kind">attestation</span>
          <span className={`trust ${scroll.trustClass}`}>{scroll.trustClass}</span>
        </div>
        <div className="scroll-claim">{scroll.claim}</div>
        {evidence && (
          <div className="scroll-evidence">
            {evidence.count} {evidence.kind} obs · witnessed by {evidence.witnessedBy.length}
            <div className="root">{evidence.merkleRoot}</div>
          </div>
        )}
        <div className="scroll-terms">
          <span>single-use · burns on play</span>
          {scroll.validUntil && <span>valid until {new Date(scroll.validUntil).toLocaleTimeString()}</span>}
        </div>

        {presented?.verified ? (
          <div className="burn-banner">✓ verified once — this scroll is now spent</div>
        ) : presented ? (
          <div className="burn-banner refused">✗ {presented.reason}</div>
        ) : null}

        <div className="scroll-foot">
          <button className="present" onClick={onPresent}>
            {presented ? 'Present again' : 'Present to verifier'}
          </button>
        </div>

        {/* Pass to a peer Sovereign — "sent ≠ gone": the sender keeps the scroll (encrypt-for-sender), so
            Present stays available after a pass. Passing shares; it does not hand away. */}
        <div className="scroll-pass">
          <input
            className="peer-did"
            placeholder="peer Sovereign DID (did:cid:…)"
            value={toDid}
            onChange={(e) => setToDid(e.target.value)}
            disabled={pass?.phase === 'passing'}
          />
          <button
            className="pass"
            disabled={!canPass || toDid.trim() === ''}
            title={scroll.credentialDid ? 'Pass this scroll to a peer Sovereign (co-sign at your Signet)' : 'Only a granted scroll can be passed'}
            onClick={() => onPass(toDid.trim())}
          >
            Pass to peer →
          </button>
        </div>
        {pass?.phase === 'passing' && <div className="pass-banner">passing… approve on your Signet</div>}
        {pass?.phase === 'done' &&
          (pass.ack.accepted ? (
            <div className="pass-banner ok">✓ delivered — the peer's Table holds it (pending their accept)</div>
          ) : (
            <div className="pass-banner refused">✗ not delivered: {pass.ack.reason ?? 'the peer declined'}</div>
          ))}
        {pass?.phase === 'error' && <div className="pass-banner refused">✗ {pass.message}</div>}
      </div>
    </div>
  );
}
