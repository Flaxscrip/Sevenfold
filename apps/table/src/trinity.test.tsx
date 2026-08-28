/**
 * Trinity UI — the authority helpers + the three surfaces. The security-critical invariant this locks:
 * an AGENT self-approval is NEVER rendered as a proof-of-human co-sign, and the Tier-2 level ladder is read
 * from the exported `requiredLevelFor` (0/1/2), not guessed. Plus honest-down rendering of a role's reach.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SignetStatus, TrinityStatus } from './warden';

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

describe('TrinityView (surface A)', () => {
  const base: TrinityStatus = {
    sovereignDid: 'did:cid:seven',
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

  test('honest-down: an unreachable role renders down (with its error), not absent', () => {
    const html = renderToStaticMarkup(<TrinityView trinity={base} nameOf={nameOf} />);
    expect(html).toContain('down');
    expect(html).toContain('connection refused'); // the emissary error is shown, not swallowed
  });

  test('a HUMAN Sovereign Trinity shows the human gate, never the agent gate chrome', () => {
    const humanTrinity: TrinityStatus = { ...base, signet: humanSignet, sovereignDid: 'did:cid:flax' };
    const html = renderToStaticMarkup(<TrinityView trinity={humanTrinity} nameOf={nameOf} />);
    expect(html).toContain('human Sovereign');
    // the GATE chip (not the explanatory footnote, which names both classes) is human, never agent
    expect(html).toMatch(/tri-gate gate-human/);
    expect(html).not.toMatch(/tri-gate gate-agent/);
  });

  test('DIDComm-only signet renders "DIDComm-only" (healthy), NEVER "down" — Hearthold PR #38', () => {
    // My agent-signet: no HTTP surface, so reach.reachable=false BUT didcommOnly=true. Must read healthy.
    const t: TrinityStatus = {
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

describe('bind-by-DID composition rule (the mixed-identity guard)', () => {
  // The rule is enforced in warden.ts trinity(): a probed signet whose identity ≠ sovereignDid is FOREIGN
  // (e.g. the node sovereign's human gate) and MUST NOT be composed — else an agent Trinity renders a human
  // gate. Here we assert the VIEW honors an already-excluded signet: no signet status ⇒ NO borrowed gate,
  // the mismatch reason is surfaced, and the Sovereign stays labeled by its own DID — never flipped to human
  // by a stranger's gate. (The composition-side exclusion is exercised against the live node.)
  test('an excluded/foreign signet (no status) never lends a borrowed gate, and surfaces the mismatch', () => {
    const t: TrinityStatus = {
      sovereignDid: 'did:cid:seven', // an AI agent Sovereign
      warden: { identity: { role: 'warden', name: 'w', did: 'did:cid:seven' }, nodeUrl: 'x', dataFolder: 'x', classifier: 'x', serving: true },
      // signet WITHHELD by the bind-by-DID rule (the reachable one was the node sovereign, …ij3ufa ≠ seven)
      reach: [
        { role: 'warden', url: 'x', reachable: true, did: 'did:cid:seven' },
        { role: 'signet', url: 'x', reachable: false, error: 'identity …4sjij3ufa ≠ this Sovereign — not this Trinity’s signet' },
        { role: 'emissary', url: 'x', reachable: true, did: 'did:cid:seven' },
      ],
    };
    const html = renderToStaticMarkup(<TrinityView trinity={t} nameOf={nameOf} />);
    // THE INVARIANT: a withheld/foreign signet NEVER lends its gate to this Trinity.
    expect(html).not.toMatch(/gate-human|gate-agent/); // no borrowed gate chip at all
    expect(html).toContain('not this'); // the mismatch reason is surfaced honestly (identity ≠ this Sovereign)
    // with the gate withheld we DON'T assert human OR AI — the honest label is "gate not readable", never a
    // flip to human by a stranger's gate (and never a fabricated "AI" we couldn't actually read)
    expect(html).toContain('gate not readable');
    expect(html).not.toContain('human Sovereign');
  });
});
