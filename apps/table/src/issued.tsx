/**
 * The Issued Ledger — "cards you've issued", the second half of the credential lifecycle. Compose mints a
 * card (`POST /api/issue`); here the Sovereign sees every credential they've asserted and can **revoke** one
 * (`POST /api/revoke` → keymaster `revokeCredential`), fail-closed at the next verification. Mint → hold →
 * pass → revoke: the card's whole life, in the issuer's hands. (Distinct from revoking a delegation *hop* in
 * the Constellation — this retires a minted credential.)
 */
import { useState } from 'react';

import { shortDid } from './family';
import type { IssuedCard } from './warden';

export function IssuedLedger({
  issued,
  onRevoke,
  nameOf,
}: {
  issued: IssuedCard[];
  onRevoke: (credentialDid: string) => Promise<void>;
  nameOf: (did: string) => string;
}): React.JSX.Element {
  const [busy, setBusy] = useState<string | null>(null);

  const revoke = async (credentialDid: string): Promise<void> => {
    setBusy(credentialDid);
    try {
      await onRevoke(credentialDid);
    } finally {
      setBusy(null);
    }
  };

  const active = issued.filter((c) => !c.revoked).length;

  return (
    <section className="issued-ledger">
      <div className="dash-head">
        <h2>
          Cards you’ve issued <span className="dash-count">{active}</span>
        </h2>
        <p className="dash-lead">
          Every credential you’ve minted. Revoke one and it fails closed at the next verification — the card’s
          whole life, in your hands.
        </p>
      </div>

      {issued.length === 0 ? (
        <p className="dash-empty">Nothing issued yet. Compose a card above and it lands here.</p>
      ) : (
        <ul className="issued-list">
          {issued.map((c) => (
            <li key={c.credentialDid} className={`issued-row ${c.revoked ? 'revoked' : ''}`.trim()}>
              <div className="issued-main">
                <span className="issued-type">{c.type ?? 'Credential'}</span>
                <span className="issued-arrow">→</span>
                <span className="issued-subj">{c.subjectName ?? nameOf(c.subjectDid)}</span>
              </div>
              <div className="issued-meta">
                <code className="issued-did" title={c.credentialDid}>
                  {c.credentialDid.length > 34 ? `${c.credentialDid.slice(0, 20)}…${c.credentialDid.slice(-6)}` : c.credentialDid}
                </code>
                <span className="issued-date">{c.issuedAt.slice(0, 10)}</span>
              </div>
              {c.revoked ? (
                <span className="issued-status revoked">✗ revoked</span>
              ) : (
                <button className="issued-revoke" disabled={busy === c.credentialDid} onClick={() => void revoke(c.credentialDid)}>
                  {busy === c.credentialDid ? 'Revoking…' : 'Revoke ↯'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
