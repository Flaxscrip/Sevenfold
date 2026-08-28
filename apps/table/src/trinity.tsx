/**
 * The Trinity view + the shared authority helpers — mirroring the Sovereign-Trinity model in the Table.
 *
 * THE PRINCIPLE (governs every render here): **unify the DOOR, never the AUTHORITY.** Every Sovereign — human
 * or AI — uses the same Table and the same challenge/response login (the login just hits *their own* Signet).
 * But an agent's self-approval is NEVER rendered as a human's proof-of-human co-sign. Same shape, different
 * authority, and the difference is read from the server (`SignetStatus.gateMode` / `controlAllowance` /
 * `requiredLevelFor`), never hand-asserted.
 *
 * This file owns:
 *  - `gateDescriptor(signet)` — the honest gate label for a Signet (human PIN vs agent self-approval), reused
 *    by the session badge (surface B) and the Trinity Signet card (surface A).
 *  - `signetPosture(signet)` — the THREE-state agent posture (root / child-bound / child-unbound-deny-default).
 *  - `tierForSensitivity(sensitivity)` — the 3-band Tier-2 ladder via the exported `requiredLevelFor`.
 *  - `TrinityView` — surface A: the Sovereign's Warden · Signet · Emissary, each up/down from `reach[]`.
 */
import type { SignetStatus, TrinityComposed, TrinityReach } from './warden';
import { requiredLevelFor, controlActionLabel } from './warden';

// ── Shared authority helpers (surfaces A, B, C) ──────────────────────────────────────────────────────

/** The gate a Signet authorizes with — proof-of-human (a person PINs) vs proof-of-agent (self-approval). The
 *  server is authoritative (`gateMode`); `mode: 'unknown'` when a Signet didn't report one (render honestly). */
export type GateMode = 'human' | 'agent' | 'unknown';
export interface GateDescriptor {
  mode: GateMode;
  /** Short label for a badge/chip. */
  label: string;
  /** The proof class — never conflate these two. */
  proof: 'proof-of-human' | 'proof-of-agent' | 'unknown';
}
export function gateDescriptor(signet: SignetStatus | undefined): GateDescriptor {
  if (signet?.gateMode === 'human') return { mode: 'human', label: 'proof-of-human · PIN', proof: 'proof-of-human' };
  if (signet?.gateMode === 'agent') return { mode: 'agent', label: 'proof-of-agent · self-approved', proof: 'proof-of-agent' };
  return { mode: 'unknown', label: 'gate unknown', proof: 'unknown' };
}

/** The THREE-state posture of an AGENT Signet's control-allowance (Hearthold countersign — don't collapse
 *  child-unbound into child-bound; unbound = deny-by-default is the current reality until an allowance lands). */
export type AgentPosture =
  | { kind: 'root'; text: string }
  | { kind: 'child-bound'; text: string; parentDid: string; actions: string[] }
  | { kind: 'child-unbound'; text: string; parentDid?: string };
export function signetPosture(signet: SignetStatus): AgentPosture | null {
  if (signet.gateMode !== 'agent') return null; // human Signet has no allowance posture
  const a = signet.controlAllowance;
  if (!a) return { kind: 'root', text: 'self-approves every act — root Sovereign (no parent)' };
  if (a.bound) {
    return {
      kind: 'child-bound',
      parentDid: a.parentDid ?? '(parent)',
      actions: (a.selfApprove ?? []).map((s) => controlActionLabel(s.action)),
      text: 'self-approves within a parent-signed allowance; escalates above it to the parent',
    };
  }
  return {
    kind: 'child-unbound',
    ...(a.parentDid ? { parentDid: a.parentDid } : {}),
    text: 'deny-by-default: self-approves nothing above standing; all control acts escalate to the parent',
  };
}

/** The Tier-2 assurance band for a sensitivity — read from the exported `requiredLevelFor` (0/1/2), NEVER
 *  hand-guessed. 0 = standing clears (no step-up affordance); 1 = agent self-approves OR human PIN (NOT
 *  human-only); 2 = the proof-of-human class (SEALED — an agent caps at level 1 and cannot self-satisfy). */
export interface Tier {
  level: 0 | 1 | 2;
  /** Whether a fresh approval is needed at all (level > 0). */
  needsApproval: boolean;
  /** True ONLY at level 2 — the class an agent self-approval can never satisfy. */
  humanOnly: boolean;
}
export function tierForSensitivity(sensitivity: number): Tier {
  const level = requiredLevelFor(sensitivity) as 0 | 1 | 2;
  return { level, needsApproval: level > 0, humanOnly: level >= 2 };
}

const shortDid = (d: string): string => (d.startsWith('did:cid:') && d.length > 20 ? `${d.slice(0, 14)}…${d.slice(-6)}` : d);

// ── Surface A: the Trinity view ──────────────────────────────────────────────────────────────────────

function RoleCard({
  role,
  reachable,
  didcommOnly,
  error,
  did,
  children,
}: {
  role: string;
  reachable: boolean;
  /** A THIRD outcome beyond up/down — DIDComm-only by design (an agent-signet). Checked BEFORE `reachable`:
   *  it's HEALTHY, never "down" (Hearthold PR #38 — rendering it down is the "healthy reported as failed" bug). */
  didcommOnly?: boolean;
  error?: string;
  did?: string;
  children?: React.ReactNode;
}): React.JSX.Element {
  const state = didcommOnly ? 'didcomm' : reachable ? 'up' : 'down';
  return (
    <div className={`tri-role ${state === 'down' ? 'down' : ''}`.trim()}>
      <div className="tri-role-head">
        <span className="tri-role-name">{role}</span>
        <span className={`tri-reach ${state}`}>{state === 'didcomm' ? '◈ DIDComm-only' : state === 'up' ? '● up' : '○ down'}</span>
      </div>
      {did && <div className="tri-role-did" title={did}>{shortDid(did)}</div>}
      {didcommOnly ? (
        <div className="tri-detail">
          <div className="tri-sub">serves over DIDComm — no HTTP status surface (posture read elsewhere)</div>
          {children}
        </div>
      ) : reachable ? (
        children
      ) : (
        <div className="tri-role-error">{error ?? 'no response'}</div>
      )}
    </div>
  );
}

function SignetCard({ signet, reach }: { signet: SignetStatus | undefined; reach: TrinityReach }): React.JSX.Element {
  const gate = gateDescriptor(signet);
  const posture = signet ? signetPosture(signet) : null;
  return (
    <RoleCard role="Signet" reachable={reach.reachable} didcommOnly={reach.didcommOnly} error={reach.error} did={reach.did}>
      <div className={`tri-gate gate-${gate.mode}`}>{gate.label}</div>
      {signet?.gateMode === 'human' && <div className="tri-posture">a person PINs each control act; the level scales with sensitivity (SEALED → level 2)</div>}
      {posture && (
        <div className={`tri-posture posture-${posture.kind}`}>
          {posture.text}
          {posture.kind === 'child-bound' && posture.actions.length > 0 && (
            <ul className="tri-actions">
              {posture.actions.map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {signet && <div className="tri-pending">{signet.pendingCount} pending approval{signet.pendingCount === 1 ? '' : 's'}</div>}
    </RoleCard>
  );
}

export function TrinityView({ trinity, nameOf }: { trinity: TrinityComposed | null; nameOf: (did: string) => string }): React.JSX.Element {
  if (!trinity) {
    return (
      <section className="trinity">
        <div className="dash-head">
          <h2>Trinity</h2>
          <p className="dash-lead">Loading the Sovereign’s Trinity…</p>
        </div>
      </section>
    );
  }
  const reachOf = (role: TrinityReach['role']): TrinityReach =>
    trinity.reach.find((r) => r.role === role) ?? { role, url: '', reachable: false };
  // THREE-way, read from the signet's gate — never asserted. When the signet is withheld/unreadable we do NOT
  // claim human OR AI (that would be inventing an authority nature we can't read); we say "Sovereign".
  const kind: 'human' | 'ai' | 'unknown' = trinity.signet?.gateMode === 'human' ? 'human' : trinity.signet?.gateMode === 'agent' ? 'ai' : 'unknown';
  // #40: the GATE KIND is read straight from the signet, but the sovereign IDENTITY is only asserted when it
  // came from a proven source. Unverified ⇒ we still name the gate kind (it's directly read) but caveat that
  // the DID is not cryptographically proven — never a bare confident identity claim off self-reported config.
  const verified = trinity.sovereignVerified === true;
  const kindNoun = kind === 'human' ? <>a <b>human Sovereign</b></> : kind === 'ai' ? <>an <b>AI Sovereign</b></> : <>a <b>Sovereign</b></>;
  // The honest PROVENANCE of the identity claim. ruleset-attested = the strongest, cryptographic ground truth
  // (the verified actor of the Warden's parent-signed control-allowance — signature-checked against a resolvable
  // parent, not registry-anchored); session = a matching authenticated session; else the identity is not proven
  // and is caveated. A verified claim SHOWS how it was proven — never just asserts.
  const provenance = trinity.sovereignSource === 'ruleset-attested'
    ? <span className="tri-attest" title="cryptographically attested: the verified actor of this Warden's parent-signed control-allowance (signature-verified against a resolvable parent)">✓ ruleset-attested</span>
    : trinity.sovereignSource === 'session'
      ? <span className="tri-attest" title="proven by an authenticated session that is the Sovereign itself">✓ session-proven</span>
      : null;

  return (
    <section className="trinity">
      <div className="dash-head">
        <h2>Trinity</h2>
        <p className="dash-lead">
          Every Sovereign — human or AI — holds the same three services and uses the same Table. What differs is
          not the tools but the <em>authority</em> behind the Signet.{' '}
          {trinity.sovereignDid ? (
            <>
              This is <b title={trinity.sovereignDid}>{nameOf(trinity.sovereignDid)}</b>’s Trinity — {kindNoun}
              {verified ? <> {provenance}.</> : kind === 'unknown' ? <> <span className="tri-unverified">(unverified)</span>.</> : <> <span className="tri-unverified">(identity unverified)</span>.</>}
            </>
          ) : (
            trinity.sovereignCrossCheck && <>This Trinity’s <span className="tri-unverified">Sovereign is unconfirmed</span>.</>
          )}
          {trinity.sovereignCrossCheck && (
            <span className="tri-crosscheck" title={trinity.sovereignCrossCheck.selfReported}>
              ⚠ cross-check: {trinity.sovereignCrossCheck.note}.
            </span>
          )}
        </p>
      </div>

      <div className="tri-roles">
        <RoleCard role="Warden" reachable={reachOf('warden').reachable} didcommOnly={reachOf('warden').didcommOnly} error={reachOf('warden').error} did={reachOf('warden').did}>
          {trinity.warden && (
            <div className="tri-detail">
              <div>{trinity.warden.serving ? 'serving' : 'offline'}</div>
              {trinity.warden.artefactCount !== undefined && <div>{trinity.warden.artefactCount} artefacts</div>}
              <div className="tri-sub">the vault — holds & discloses the Sovereign’s data</div>
            </div>
          )}
        </RoleCard>

        <SignetCard signet={trinity.signet} reach={reachOf('signet')} />

        <RoleCard role="Emissary" reachable={reachOf('emissary').reachable} didcommOnly={reachOf('emissary').didcommOnly} error={reachOf('emissary').error} did={reachOf('emissary').did}>
          {trinity.emissary && (
            <div className="tri-detail">
              <div>{trinity.emissary.serving ? 'serving' : 'offline'}</div>
              <div className="tri-sub">the witness — projects into the world under narrow capability</div>
            </div>
          )}
        </RoleCard>
      </div>

      <p className="tri-footnote">
        The Signet is the authority seam: a <b>human</b> Signet gates with <b>proof-of-human</b> (a PIN, leveled —
        SEALED needs level 2); an <b>AI</b> Signet self-approves with <b>proof-of-agent</b> (flat level 1), bounded
        by a parent-signed allowance. An agent’s self-approval is never a proof-of-human co-sign — the Table shows
        the gate, never pretends the two are equal.
      </p>
    </section>
  );
}
