/**
 * Setup — Emissaries. The authorization surface "above the Table": before an Emissary (a witness) may submit
 * observations into the vault, the Sovereign must DELEGATE submission authority to it. That delegation is the
 * PVM gate — the Warden refuses an un-delegated Emissary. Authorizing is a Sovereign act: it co-signs at the
 * Signet (PIN), so this panel only exists meaningfully for a logged-in member.
 *
 * PER-PATH: each data path is its own Emissary, authorized SEPARATELY — the text Emissary (delegated for the
 * text kinds) and the image Emissary (delegated only for `image`). A compromised path can't reach another. Each
 * is auto-discovered from its own `/api/status`; the authorized set is the Warden's own `snapshot().delegations`.
 */
import { useState } from 'react';

import type { DelegationRecord, EmissaryPathInfo } from './warden';

const shortDid = (did: string): string => (did.length > 26 ? `${did.slice(0, 16)}…${did.slice(-6)}` : did);

export function SetupPanel({
  emissaries,
  delegations,
  onAuthorize,
  needsLogin = false,
}: {
  /** Each Emissary path (text, image), with its live identity (or null if its daemon isn't reachable). */
  emissaries: EmissaryPathInfo[];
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
          until you <strong>authorize</strong> it: a delegation you co-sign at your Signet. Each path (text, image)
          is its own Emissary, authorized <strong>separately</strong> — so a compromised path can't reach another.
        </p>
      </div>

      {needsLogin ? (
        <p className="setup-gate">Log in as a member to authorize an Emissary — delegating is a Sovereign act.</p>
      ) : (
        <>
          <div className="setup-block">
            <h3>Paths</h3>
            {emissaries.map((e) => (
              <div className="emissary-row" key={e.path}>
                <span className="emissary-path-label">{e.label}</span>
                {e.status ? (
                  <>
                    <span className="emissary-did" title={e.status.identity.did}>
                      ◈ {shortDid(e.status.identity.did)}
                    </span>
                    <span className="emissary-kinds">{e.kinds.join(' · ')}</span>
                    {isAuthorized(e.status.identity.did) ? (
                      <span className="authz-badge on">✓ authorized</span>
                    ) : (
                      <button className="authorize-btn" disabled={busy !== null} onClick={() => void authorize(e.status!.identity.did)}>
                        {busy === e.status.identity.did ? 'Approve on your Signet…' : 'Authorize'}
                      </button>
                    )}
                  </>
                ) : (
                  <span className="emissary-none">not reachable — Aegis provisions this path's daemon</span>
                )}
              </div>
            ))}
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
