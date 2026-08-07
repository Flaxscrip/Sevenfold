/**
 * The Oracle — Divination → Forge → Pass, reconciled to Hearthold's INVOCATION upgrade (2026-08-07).
 *
 * A **Divination** is a free, local recall answer (browser/HTTP `POST /api/recall`): an unsealed *draft* card —
 * dashed frame, no seal, machine-derived, never leaves the house. Forging it is now a capability **invocation** the
 * keyless browser cannot run itself: it goes through the delegated **Emissary's invoke-shim** (`POST :4312/api/invoke`),
 * which holds the wallet + a Sovereign-issued scope VC and runs the DIDComm ceremony (challenge → present → invoke).
 * The Warden mints an evidence VC and **burns the single-use txn at forge time** — there is no separate "present"
 * step anymore. The forged evidence can then be **passed** to a peer (`POST /api/card/pass`). A MEDIUM+/SEALED
 * disclosure routes a consent request to the owner's Signet, so forging can block on "approve at your Signet" and
 * can be **denied** (the Warden's reason is shown, never a crash).
 */
import { useState } from 'react';

import { ScopeTag } from './cards';
import type { CardPassAck, ForgedEvidence, RecallResultView } from './warden';

/** The send-side state for passing forged evidence to a peer Sovereign. The co-sign fires server-side at the
 *  member's Signet during `passing`, so this doubles as the "approve on your Signet" moment. */
export type PassStatus =
  | { phase: 'passing' }
  | { phase: 'done'; ack: CardPassAck }
  | { phase: 'error'; message: string };

/** Forge is a blocking invocation through the Emissary: in-flight (`invoking`) or refused (`denied` + the Warden's
 *  reason — e.g. `consent declined at the Signet`, `no discharge channel`, a revoked/ceiling refusal). */
export type ForgeStatus = { phase: 'invoking' } | { phase: 'denied'; reason: string };

const shortDid = (did: string): string => (did.length > 26 ? `${did.slice(0, 16)}…${did.slice(-6)}` : did);

export function DivinationCard({
  draft,
  onForge,
  onDeepen,
  deepening,
  forgeReady = true,
  forgeStatus,
}: {
  draft: RecallResultView;
  /** Forge the draft into evidence via the Emissary invocation. Pass a `recipientDid` to forge FOR a peer
   *  (binds the audience caveat so THEY can read it once passed); omit for a self-forge. */
  onForge: (recipientDid?: string) => void;
  /** Re-run the recall over MEDIUM+ content — a real step-up to the member's Signet (live+logged-in, or mock). */
  onDeepen?: () => void;
  deepening?: boolean;
  /** False when no delegated Emissary can invoke yet — the Forge control becomes a "delegate in Setup" onboarding. */
  forgeReady?: boolean;
  /** In-flight or denied state of a forge invocation. */
  forgeStatus?: ForgeStatus | null;
}): React.JSX.Element {
  // "Forge FOR a peer" — bind the evidence to their DID so THEY can read it once passed. Blank ⇒ forge for self.
  const [forgeFor, setForgeFor] = useState('');
  const forRecipient = forgeFor.trim() !== '';
  const invoking = forgeStatus?.phase === 'invoking';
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
                {/* citation partition origin from RecallCitationView.scope (Phase 0) — same scope token as the frame. */}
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
            {forgeReady ? (
              <>
                {/* Forge FOR a peer: bind the evidence to their DID so they can READ it when passed (else a pass
                    hands over provenance only). The invocation runs through the Emissary; consent is at the Signet. */}
                <input
                  className="forge-recipient"
                  placeholder="forge for a peer (optional) — did:cid:…"
                  value={forgeFor}
                  onChange={(e) => setForgeFor(e.target.value)}
                  disabled={invoking}
                  title="Bind the evidence to a peer so THEY can read it once passed. Blank = forge for yourself."
                />
                <button className="forge" disabled={invoking} onClick={() => onForge(forRecipient ? forgeFor.trim() : undefined)}>
                  {invoking ? 'Forging… approve on your Signet' : forRecipient ? 'Forge for peer →' : 'Forge scroll →'}
                </button>
              </>
            ) : (
              // No delegated Emissary can invoke yet — the keyless Table can't sign a capability invocation itself.
              <div className="forge-gate" title="Forging is a wallet-bound capability invocation; the Table drives it through a delegated Emissary.">
                Delegate an Emissary in <b>Setup</b> to forge — the Table can't sign an invocation itself.
              </div>
            )}
          </div>
          {forgeStatus?.phase === 'denied' && <div className="forge-denied">✗ {forgeStatus.reason}</div>}
        </div>
      </div>
    </div>
  );
}

export function ScrollCard({
  forged,
  onPass,
  pass,
}: {
  forged: ForgedEvidence;
  /** Pass this forged evidence to a peer Sovereign (the Warden delivers over DIDComm; co-sign at the member's Signet).
   *  `readable` hands over the claims (a bigger disclosure the co-sign names); false hands over provenance only. */
  onPass: (toDid: string, readable: boolean) => void;
  pass: PassStatus | null;
}): React.JSX.Element {
  const [toDid, setToDid] = useState('');
  // Provenance (default) vs readable — readable ships a recipient-sealed rendering of the claims (a bigger disclosure).
  const [readable, setReadable] = useState(false);
  const canPass = !!forged.credentialDid && pass?.phase !== 'passing';
  return (
    <div className="card scroll">
      <div className="frame s-scroll">
        <div className="type-line">
          <span className="kind">attestation</span>
          <span className="trust minted">minted</span>
        </div>
        <div className="scroll-claim">{forged.claim}</div>
        <div className="scroll-evidence">
          {forged.kind} · evidence graph
          <div className="root" title={forged.credentialDid}>{shortDid(forged.credentialDid)}</div>
        </div>
        <div className="scroll-terms">
          {/* The single-use burn moved: the invocation txn is spent at forge time. The minted VC itself expires shortly. */}
          <span>single-use · txn burned at forge</span>
          {forged.recipientDid && <span>sealed for {shortDid(forged.recipientDid)}</span>}
        </div>

        {/* Pass to a peer Sovereign — "sent ≠ gone": the sender keeps the evidence. Passing shares; it does not hand away. */}
        <div className="scroll-pass">
          <input
            className="peer-did"
            placeholder="peer Sovereign DID (did:cid:…)"
            value={toDid}
            onChange={(e) => setToDid(e.target.value)}
            disabled={pass?.phase === 'passing'}
          />
          {/* Pass as: provenance (default, verifiable proof only) vs readable (seal the claims to the peer — the co-sign names it). */}
          <label className={`readable-toggle ${readable ? 'on' : ''}`} title="Readable seals your claim text to the peer (the co-sign names it). Provenance hands over verifiable proof only — issuer + type, no claims.">
            <input
              type="checkbox"
              checked={readable}
              onChange={(e) => setReadable(e.target.checked)}
              disabled={pass?.phase === 'passing'}
            />
            {readable ? 'readable (claims disclosed)' : 'provenance only'}
          </label>
          <button
            className="pass"
            disabled={!canPass || toDid.trim() === ''}
            title="Pass this evidence to a peer Sovereign (co-sign at your Signet)"
            onClick={() => onPass(toDid.trim(), readable)}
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
