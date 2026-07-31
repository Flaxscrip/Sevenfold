/**
 * InboundCard — a card passed from another Sovereign's node, born fully obsidian (G1) until the member
 * accepts it. Hearthold verifies the delivery in a DMZ and queues it pending-inbound
 * (`GET /api/card/inbound`); NOTHING is imported into the vault until accept. So the receive surface shows
 * only provenance — who sent it, when, and whether the DMZ verified it — never the content, which stays
 * sealed until accept classifies and reveals it.
 *
 * Distinct from the local triage queue: triage is your OWN Emissary's observations awaiting a sensitivity;
 * this is a counterparty passing you a card. Same born-obsidian discipline, different origin.
 *
 * Accept is gated on `verified`: a delivery whose provenance the DMZ could not verify is not acceptable
 * (`verified` is provenance + validity, NOT safety — but an unverified one shouldn't enter the vault).
 */
import { useState } from 'react';

import type { CardReceivedEvent } from './warden';

const shortDid = (did: string): string => (did.length > 24 ? `${did.slice(0, 14)}…${did.slice(-6)}` : did);

export function InboundCard({
  evt,
  onAccept,
  onDecline,
}: {
  evt: CardReceivedEvent;
  onAccept: () => void;
  /** Fail-closed: nothing enters the vault; the card leaves the queue. Always available (even unverified). */
  onDecline?: () => void;
}): React.JSX.Element {
  const [busy, setBusy] = useState(false);

  return (
    <div className="card inbound">
      <div className="frame s-sealed">
        <div className="type-line">
          <span className="kind">passed card</span>
          <span className="sens">obsidian</span>
        </div>

        <div className="face obsidian" title="Passed from another Sovereign — sealed until you accept">
          <span className="obsidian-mark">◆</span>
        </div>

        <div className="inbound-meta">
          <div className="from" title={evt.from}>
            from {shortDid(evt.from)}
          </div>
          <div className="arrived">arrived {evt.receivedAt.slice(0, 16).replace('T', ' ')}</div>
          <div className={`provenance ${evt.verified ? 'verified' : 'unverified'}`}>
            {evt.verified ? '✓ verified in DMZ' : '⚠ unverified provenance'}
          </div>
          {/* contentReadable (Hearthold `2b717d5`, present iff verified) — does accepting yield the claims,
              or only a chain-verified provenance reference (issuer + type)? A cross-node card is provenance
              unless the sender shipped a recipient-sealed rendering / forged it for us. Never the claims here. */}
          {evt.verified && (
            <div className={`readability ${evt.contentReadable ? 'readable' : 'provenance-only'}`}>
              {evt.contentReadable ? '◆ readable — claims included' : '◇ provenance only — issuer + type'}
            </div>
          )}
        </div>

        <div className="inbound-controls">
          {onDecline && (
            <button
              className="decline"
              disabled={busy}
              title="Decline — fail-closed; nothing enters your vault"
              onClick={() => {
                setBusy(true);
                onDecline();
              }}
            >
              Decline
            </button>
          )}
          <button
            className="accept"
            disabled={busy || !evt.verified}
            title={
              !evt.verified
                ? 'Provenance not verified; not acceptable'
                : evt.contentReadable
                  ? 'Accept — import into your vault with its claims'
                  : 'Accept — import a provenance reference (issuer + type; no claims) into your vault'
            }
            onClick={() => {
              setBusy(true);
              onAccept();
            }}
          >
            Accept
          </button>
        </div>

        <div className="foot">
          <span className="seal unsealed" title="Pending accept" />
        </div>
      </div>
    </div>
  );
}
