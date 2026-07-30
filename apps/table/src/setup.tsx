/**
 * Setup — Emissaries. The authorization surface "above the Table": before an Emissary (the witness) may
 * submit observations into the vault, the Sovereign must DELEGATE submission authority to it. That
 * delegation is the PVM gate — the Warden refuses an un-delegated Emissary. Authorizing is a Sovereign act:
 * it co-signs at the Signet (PIN), so this panel only exists meaningfully for a logged-in member.
 *
 * The co-located Emissary daemon's DID is auto-discovered (`:4312/api/status`) so the common case is one
 * click ("Authorize this Emissary"); a manual DID field covers a remote/device Emissary enrolled later.
 * The list of authorized Emissaries is the Warden's own delegation record (`snapshot().delegations`).
 */
import { useState } from 'react';

import type { DelegationRecord, EmissaryStatus } from './warden';

const shortDid = (did: string): string => (did.length > 26 ? `${did.slice(0, 16)}…${did.slice(-6)}` : did);

export function SetupPanel({
  emissary,
  delegations,
  onAuthorize,
  needsLogin = false,
}: {
  /** The co-located Emissary daemon's identity, or null if `:4312` isn't reachable. */
  emissary: EmissaryStatus | null;
  /** The Warden's authorized Emissaries (its own delegation record). */
  delegations: DelegationRecord[];
  /** Delegate submission authority to an Emissary DID — blocks on the Sovereign's Signet co-sign. */
  onAuthorize: (emissaryDid: string) => Promise<void>;
  /** Live + no session: authorizing is a Sovereign act, so gate it behind login. */
  needsLogin?: boolean;
}): React.JSX.Element {
  const [manualDid, setManualDid] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAuthorized = (did: string): boolean => delegations.some((d) => d.subjectDid === did);

  const authorize = async (did: string): Promise<void> => {
    const d = did.trim();
    if (!d || busy) return;
    setBusy(d);
    setError(null);
    try {
      await onAuthorize(d);
      setManualDid('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="setup">
      <div className="setup-head">
        <h2>Emissaries</h2>
        <p className="setup-lead">
          An Emissary is a <em>witness</em> — it submits observations into your vault. Nothing it sends is accepted
          until you <strong>authorize</strong> it: a delegation you co-sign at your Signet. This is the gate; the
          Warden refuses an un-delegated Emissary.
        </p>
      </div>

      {needsLogin ? (
        <p className="setup-gate">Log in as a member to authorize an Emissary — delegating is a Sovereign act.</p>
      ) : (
        <>
          <div className="setup-block">
            <h3>This node's Emissary</h3>
            {emissary ? (
              <div className="emissary-row">
                <span className="emissary-did" title={emissary.identity.did}>
                  ◈ {shortDid(emissary.identity.did)}
                </span>
                {isAuthorized(emissary.identity.did) ? (
                  <span className="authz-badge on">✓ authorized</span>
                ) : (
                  <button className="authorize-btn" disabled={busy !== null} onClick={() => void authorize(emissary.identity.did)}>
                    {busy === emissary.identity.did ? 'Approve on your Signet…' : 'Authorize this Emissary'}
                  </button>
                )}
              </div>
            ) : (
              <p className="emissary-none">No Emissary daemon reachable (:4312). Aegis provisions it per node.</p>
            )}
          </div>

          <div className="setup-block">
            <h3>Authorize another (remote / device)</h3>
            <div className="authorize-manual">
              <input
                className="emissary-did-input"
                placeholder="Emissary DID (did:cid:…)"
                value={manualDid}
                onChange={(e) => setManualDid(e.target.value)}
                disabled={busy !== null}
              />
              <button className="authorize-btn" disabled={busy !== null || manualDid.trim() === ''} onClick={() => void authorize(manualDid)}>
                {busy === manualDid.trim() ? 'Approve on your Signet…' : 'Authorize + co-sign →'}
              </button>
            </div>
          </div>

          <div className="setup-block">
            <h3>Authorized ({delegations.length})</h3>
            {delegations.length === 0 ? (
              <p className="emissary-none">None yet — authorize an Emissary above to enable Contribute.</p>
            ) : (
              <ul className="authz-list">
                {delegations.map((d) => (
                  <li key={d.subjectDid} title={d.subjectDid}>
                    ◈ {shortDid(d.subjectDid)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
