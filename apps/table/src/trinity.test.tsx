/**
 * Trinity UI — the authority helpers + the three surfaces. The security-critical invariant this locks:
 * an AGENT self-approval is NEVER rendered as a proof-of-human co-sign, and the Tier-2 level ladder is read
 * from the exported `requiredLevelFor` (0/1/2), not guessed. Plus honest-down rendering of a role's reach.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SignetStatus, TrinityComposed } from './warden';
import { resolveTrinitySovereign } from './warden';

import { TrinityView, gateDescriptor, signetPosture, tierForSensitivity } from './trinity';

const nameOf = (d: string): string => ({ 'did:cid:seven': 'Sevenfold', 'did:cid:flax': 'flaxscrip' })[d] ?? d;

const agentSignet = (allowance?: SignetStatus['controlAllowance']): SignetStatus => ({
  identity: { role: 'sovereign', name: 'agent-signet', did: 'did:cid:seven' },
  nodeUrl: 'didcomm',
  serving: true,
  pendingCount: 0,
  gateMode: 'agent',
  ...(allowance ? { controlAllowance: allowance } : {}),
});
const humanSignet: SignetStatus = { identity: { role: 'sovereign', name: 'signet', did: 'did:cid:flax' }, nodeUrl: 'http://127.0.0.1:4311', serving: true, pendingCount: 0, gateMode: 'human' };

describe('authority helpers', () => {
  test('gateDescriptor never conflates the two proof classes', () => {
    expect(gateDescriptor(humanSignet).proof).toBe('proof-of-human');
    expect(gateDescriptor(agentSignet()).proof).toBe('proof-of-agent');
    expect(gateDescriptor(undefined).proof).toBe('unknown'); // honest when the Signet didn't report
  });

  test('tierForSensitivity reads the real 3-band ladder — LOW needs nothing, MEDIUM/HIGH either gate, SEALED human-only', () => {
    expect(tierForSensitivity(0)).toEqual({ level: 0, needsApproval: false, humanOnly: false }); // PUBLIC
    expect(tierForSensitivity(1)).toEqual({ level: 0, needsApproval: false, humanOnly: false }); // LOW
    expect(tierForSensitivity(2)).toEqual({ level: 1, needsApproval: true, humanOnly: false }); // MEDIUM — NOT human-only
    expect(tierForSensitivity(3)).toEqual({ level: 1, needsApproval: true, humanOnly: false }); // HIGH — NOT human-only
    expect(tierForSensitivity(4)).toEqual({ level: 2, needsApproval: true, humanOnly: true }); // SEALED — the human class
  });

  test('signetPosture is the THREE-state ladder — root / child-bound / child-unbound (deny-default)', () => {
    expect(signetPosture(agentSignet())?.kind).toBe('root'); // no allowance = root
    expect(signetPosture(agentSignet({ bound: true, parentDid: 'did:cid:flax', selfApprove: [{ action: 'mint-root-capability' }] }))?.kind).toBe('child-bound');
    expect(signetPosture(agentSignet({ bound: false, parentDid: 'did:cid:flax' }))?.kind).toBe('child-unbound');
    expect(signetPosture(humanSignet)).toBeNull(); // a human Signet has no agent allowance posture
  });
});

describe('resolveTrinitySovereign (#40 source-of-record precedence)', () => {
  const SEVEN = 'did:cid:seven', NODE = 'did:cid:node', WARD = 'did:cid:warden-member';

  test('RULESET-ATTESTED (attested) is the STRONGEST source — verified, session-independent, can exclude', () => {
    // even with the session being a warden member (not the sovereign), the ruleset-attested attestation proves it.
    const r = resolveTrinitySovereign({ signetId: SEVEN, sessionDid: WARD, selfReported: SEVEN, attestedSovereign: SEVEN });
    expect(r).toMatchObject({ sovereignDid: SEVEN, sovereignVerified: true, sovereignSource: 'ruleset-attested', signetIncluded: true });
  });

  test('ruleset-attested OUTRANKS a disagreeing session/self-report; a foreign signet IS excluded against it', () => {
    // attestation says SEVEN; the probed signet is NODE (foreign) → excluded with a ruleset-attested reason.
    const r = resolveTrinitySovereign({ signetId: NODE, attestedSovereign: SEVEN, selfReported: NODE });
    expect(r).toMatchObject({ sovereignDid: SEVEN, sovereignVerified: true, sovereignSource: 'ruleset-attested', signetIncluded: false });
    expect(r.excludedReason).toMatch(/ruleset-attested/); // only a proven source excludes — now the crypto one
    expect(r.crossCheck?.selfReported).toBe(NODE); // the disagreeing self-report is surfaced, not obeyed
  });

  test('PROVEN session (session IS the Sovereign) → verified via session; a disagreeing self-report is a cross-check, not an exclusion', () => {
    const r = resolveTrinitySovereign({ signetId: SEVEN, sessionDid: SEVEN, selfReported: NODE });
    expect(r).toMatchObject({ sovereignDid: SEVEN, sovereignVerified: true, sovereignSource: 'session', signetIncluded: true });
    expect(r.excludedReason).toBeUndefined(); // the matching signet is NOT excluded despite the self-report
    expect(r.crossCheck?.selfReported).toBe(NODE); // the disagreement is surfaced as misprovisioning
  });

  test('no proven source, signet & self-report AGREE → composed but UNVERIFIED (two self-reports ≠ proof)', () => {
    const r = resolveTrinitySovereign({ signetId: SEVEN, sessionDid: WARD, selfReported: SEVEN });
    // session is the warden MEMBER (≠ the signet's sovereign identity) so it does NOT prove the Sovereign
    expect(r).toMatchObject({ sovereignDid: SEVEN, sovereignVerified: false, signetIncluded: true });
    expect(r.crossCheck).toBeUndefined();
  });

  test('THE PRE-#40 BUG CASE: no proven source, emissary DISAGREES with the signet → the signet is NOT excluded', () => {
    // emissary says NODE, signet says SEVEN, no proven arbiter (agent session is its warden member).
    const r = resolveTrinitySovereign({ signetId: SEVEN, sessionDid: WARD, selfReported: NODE });
    expect(r.excludedReason).toBeUndefined(); // <-- the fix: a wrong self-report never flips a signet to "foreign"
    expect(r.sovereignVerified).toBe(false);
    expect(r.signetIncluded).toBe(false); // unadjudicable → assert NEITHER gate, gate-unknown (but not "down")
    expect(r.sovereignDid).toBeUndefined(); // no confident identity is claimed
    expect(r.crossCheck?.note).toMatch(/disagree/); // both candidates surfaced
  });

  test('the mirror danger: SIGNET_URL at a foreign human gate is ALSO caught — neither gate asserted', () => {
    // signet=NODE (a stranger's gate), emissary=SEVEN (the real agent sovereign). Same unadjudicable outcome:
    // the Table must NOT render the stranger's (human) gate as this Sovereign's authority.
    const r = resolveTrinitySovereign({ signetId: NODE, sessionDid: WARD, selfReported: SEVEN });
    expect(r.signetIncluded).toBe(false); // the foreign signet's gate is never composed
    expect(r.sovereignVerified).toBe(false);
  });

  test('single source (only the signet answered) → its identity is the record, unverified', () => {
    const r = resolveTrinitySovereign({ signetId: SEVEN });
    expect(r).toMatchObject({ sovereignDid: SEVEN, sovereignVerified: false, signetIncluded: true });
  });
});

describe('TrinityView (surface A)', () => {
  const base: TrinityComposed = {
    sovereignDid: 'did:cid:seven',
    sovereignVerified: true, // the proven happy path (session IS the Sovereign)
    sovereignSource: 'session',
    warden: { identity: { role: 'warden', name: 'w', did: 'did:cid:seven' }, nodeUrl: 'x', dataFolder: 'x', classifier: 'x', serving: true },
    signet: agentSignet(),
    reach: [
      { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
      { role: 'signet', url: 'x', reachable: true, did: 'did:cid:seven' },
      { role: 'emissary', url: 'x', reachable: false, error: 'connection refused' },
    ],
  };

  test('renders the three roles, labels an AI Sovereign, and shows the agent gate — never "proof-of-human"', () => {
    const html = renderToStaticMarkup(<TrinityView trinity={base} nameOf={nameOf} />);
    expect(html).toContain('Warden');
    expect(html).toContain('Signet');
    expect(html).toContain('Emissary');
    expect(html).toContain('AI Sovereign');
    expect(html).toMatch(/tri-gate gate-agent/); // the agent gate chip
    expect(html).not.toMatch(/tri-gate gate-human/); // an agent Trinity NEVER emits the human gate chrome
  });

  test('a verified identity SHOWS its provenance — ruleset-attested (strongest) vs session-proven — never a bare claim', () => {
    const attested: TrinityComposed = { ...base, sovereignSource: 'ruleset-attested' };
    const aHtml = renderToStaticMarkup(<TrinityView trinity={attested} nameOf={nameOf} />);
    expect(aHtml).toContain('ruleset-attested'); // the cryptographic ground truth is surfaced
    expect(aHtml).not.toContain('unverified');

    const sHtml = renderToStaticMarkup(<TrinityView trinity={base} nameOf={nameOf} />);
    expect(sHtml).toContain('session-proven'); // the weaker-but-still-proven source names itself
    expect(sHtml).not.toContain('ruleset-attested'); // and does NOT overclaim the crypto attestation
  });

  test('honest-down: an unreachable role renders down (with its error), not absent', () => {
    const html = renderToStaticMarkup(<TrinityView trinity={base} nameOf={nameOf} />);
    expect(html).toContain('down');
    expect(html).toContain('connection refused'); // the emissary error is shown, not swallowed
  });

  test('a HUMAN Sovereign Trinity shows the human gate, never the agent gate chrome', () => {
    const humanTrinity: TrinityComposed = { ...base, signet: humanSignet, sovereignDid: 'did:cid:flax' };
    const html = renderToStaticMarkup(<TrinityView trinity={humanTrinity} nameOf={nameOf} />);
    expect(html).toContain('human Sovereign');
    // the GATE chip (not the explanatory footnote, which names both classes) is human, never agent
    expect(html).toMatch(/tri-gate gate-human/);
    expect(html).not.toMatch(/tri-gate gate-agent/);
  });

  test('DIDComm-only signet renders "DIDComm-only" (healthy), NEVER "down" — Hearthold PR #38', () => {
    // My agent-signet: no HTTP surface, so reach.reachable=false BUT didcommOnly=true. Must read healthy.
    const t: TrinityComposed = {
      ...base,
      signet: agentSignet(),
      reach: [
        { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'signet', url: '', reachable: false, didcommOnly: true, did: 'did:cid:seven' }, // didcommOnly now native (PR #38)
        { role: 'emissary', url: 'x', reachable: true, did: 'did:cid:seven' },
      ],
    };
    const html = renderToStaticMarkup(<TrinityView trinity={t} nameOf={nameOf} />);
    expect(html).toContain('DIDComm-only');
    // the signet card must NOT render as down for a didcommOnly role (healthy-reported-as-failed is the bug)
    expect(html).not.toMatch(/tri-reach down[\s\S]*Signet/);
  });
});

describe('#40 render states (proven vs self-reported source-of-record)', () => {
  const warden = (did: string): TrinityComposed['warden'] => ({ identity: { role: 'warden', name: 'w', did }, nodeUrl: 'x', dataFolder: 'x', classifier: 'x', serving: true });

  test('UNVERIFIED (agree, no proven source): names the gate kind but caveats the identity — never a bare claim', () => {
    const t: TrinityComposed = {
      sovereignDid: 'did:cid:seven', sovereignVerified: false, warden: warden('did:cid:seven'), signet: agentSignet(),
      reach: [
        { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'signet', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'emissary', url: 'x', reachable: true, did: 'did:cid:seven' },
      ],
    };
    const html = renderToStaticMarkup(<TrinityView trinity={t} nameOf={nameOf} />);
    expect(html).toContain('AI Sovereign'); // the gate kind IS read from the signet
    expect(html).toContain('identity unverified'); // but the DID is not asserted as proven
    expect(html).not.toContain('cross-check'); // agreeing sources ⇒ no misprovisioning flag
  });

  test('UNCONFIRMED (disagree, no proven source): asserts NEITHER gate, names no identity, surfaces both — the pre-#40 bug is gone', () => {
    // The composition (resolveTrinitySovereign) withholds sovereignDid + the signet on an unadjudicable
    // disagreement; the VIEW must render that honestly and never borrow a gate.
    const t: TrinityComposed = {
      sovereignVerified: false,
      sovereignCrossCheck: { selfReported: 'did:cid:node', note: 'the signet (…cid:seven) and the emissary (…cid:node) disagree on the Sovereign — unproven, cannot confirm either' },
      warden: warden('did:cid:seven'),
      // signet WITHHELD by composition (not a status), reach stays UP (not "down"/foreign)
      reach: [
        { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'signet', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'emissary', url: 'x', reachable: true, did: 'did:cid:node' },
      ],
    };
    const html = renderToStaticMarkup(<TrinityView trinity={t} nameOf={nameOf} />);
    expect(html).not.toMatch(/gate-human|gate-agent/); // NEVER a borrowed gate for either candidate
    expect(html).toContain('Sovereign is unconfirmed'); // no confident identity claimed
    expect(html).toContain('disagree'); // both candidates surfaced as the cross-check
    expect(html).not.toMatch(/tri-reach down[\s\S]*Signet/); // and the signet is NOT declared "down"/foreign
  });

  test('PROVEN + foreign signet: only here is a signet actually EXCLUDED as down-with-reason (real mixed-identity)', () => {
    const t: TrinityComposed = {
      sovereignDid: 'did:cid:seven', sovereignVerified: true, sovereignSource: 'session', warden: warden('did:cid:seven'),
      // signet withheld because a PROVEN source excluded it; reach carries the excludedReason from composition
      reach: [
        { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'signet', url: 'x', reachable: false, error: 'identity …4sjij3ufa ≠ the proven Sovereign — not this Trinity’s signet' },
        { role: 'emissary', url: 'x', reachable: true, did: 'did:cid:seven' },
      ],
    };
    const html = renderToStaticMarkup(<TrinityView trinity={t} nameOf={nameOf} />);
    expect(html).not.toMatch(/gate-human|gate-agent/); // no borrowed gate
    expect(html).toContain('not this'); // the exclusion reason is shown
    // the proven Sovereign is still NAMED + shown HOW it was proven (session-proven) — but the gate KIND is
    // unknown because the real signet was excluded, so it's "a Sovereign", NOT "AI/human Sovereign".
    expect(html).toContain('Sevenfold'); // named
    expect(html).toMatch(/a <b>Sovereign<\/b>/); // no gate kind (signet excluded)
    expect(html).toContain('session-proven'); // but the provenance of the identity is shown
    expect(html).not.toContain('identity unverified'); // proven, so no caveat
  });
});
