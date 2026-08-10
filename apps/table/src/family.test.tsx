/**
 * Invocation Dashboard invariants (reconciled to the shipped §5 watch API):
 *  - Co-sign posture is Option 1: the Table shows the pending + DECLINE only; no Table approve control (approve + PIN
 *    live at the Signet), just an "approve at your Signet" nudge.
 *  - Flow privacy contract: **envelope-only by construction** — from→to, kind, witnessKind, decision. The disclosed
 *    CONTENT is never in the flow (it went to the audience, not the governor). There is no content field to leak.
 *  - Lineage tree: nested children render indented; active hops offer Revoke; a revoked hop shows revoked and no Revoke.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { FamilyDashboard } from './family';
import type { CoSignApproval, FlowEvent, LineageNode } from './warden';

const node = (over: Partial<LineageNode> = {}): LineageNode => ({
  vcDid: 'did:cid:n', parentVcDid: null, holder: 'did:cid:aegis', holderName: 'Aegis', counter: 0, ts: '2026-08-10T08:00:00Z', children: [], ...over,
});
const coSign = (over: Partial<CoSignApproval> = {}): CoSignApproval => ({
  id: 'c1', from: 'did:cid:aegis', to: 'did:cid:sevenfold', kind: 'card', readable: true, capabilityDid: 'did:cid:hop', summary: 'Pass a readable location card', requestedAt: '2026-08-10T09:12:00Z', ...over,
});
const render = (over: { forest?: LineageNode[]; coSigns?: CoSignApproval[]; flow?: FlowEvent[]; recipients?: { did: string; name: string }[] } = {}): string =>
  renderToStaticMarkup(
    <FamilyDashboard
      forest={over.forest ?? []}
      coSigns={over.coSigns ?? []}
      flow={over.flow ?? []}
      recipients={over.recipients ?? [{ did: 'did:cid:aegis', name: 'Aegis' }]}
      onSend={async () => {}}
      onRevoke={async () => {}}
      onDeclineCoSign={async () => {}}
    />,
  );

describe('FamilyDashboard — compose a prompt', () => {
  test('renders the composer with a recipient picker (the family agents) and a Send control', () => {
    const html = render({ recipients: [{ did: 'did:cid:aegis', name: 'Aegis' }, { did: 'did:cid:sevenfold', name: 'Sevenfold' }] });
    expect(html).toContain('Send a prompt');
    expect(html).toContain('compose-text'); // the prompt textarea
    expect(html).toContain('>Aegis<'); // recipient options
    expect(html).toContain('>Sevenfold<');
    expect(html).toContain('send-btn');
  });
});

describe('FamilyDashboard — co-sign posture (Option 1)', () => {
  test('a pending co-sign shows the envelope + Decline + a Signet nudge, and NO Table approve control', () => {
    const html = render({ coSigns: [coSign()] });
    expect(html).toContain('>Decline<');
    expect(html).toContain('Approve at your Signet');
    expect(html).not.toMatch(/<button[^>]*>[^<]*Approve[^<]*<\/button>/); // no approve button — a compromised Table can't grant
  });
});

describe('FamilyDashboard — flow is envelope-only (monitoring, not surveillance)', () => {
  test('a flow event shows who→whom · kind · witnessKind · decision — and carries no content', () => {
    const flow: FlowEvent[] = [{ from: 'did:cid:hearthold', to: 'did:cid:warden', kind: 'chain-invocation', governingCapabilityDid: 'did:cid:hop', witnessKind: 'location', decision: 'granted', ts: '2026-08-10T09:05:00Z' }];
    const html = render({ flow });
    expect(html).toContain('chain-invocation'); // kind
    expect(html).toContain('location'); // witnessKind (metadata, not content)
    expect(html).toContain('granted'); // outcome
    expect(html).toContain('did:cid:hearth-'.slice(0, 14)); // sender in the hop (shortened)
    // The old disclosed-content / sealed-content paths are gone — the flow never implies hidden readable content.
    expect(html).not.toContain('🔒');
    expect(html).not.toContain('encrypted to');
    expect(html).toContain('Monitoring, not surveillance'); // the contract stated in the UI
  });
});

describe('FamilyDashboard — lineage tree + revoke', () => {
  const forest: LineageNode[] = [
    node({
      vcDid: 'root', holderName: 'Aegis', counter: 0,
      children: [
        node({ vcDid: 'child', parentVcDid: 'root', holderName: 'Sevenfold', counter: 1 }),
        node({ vcDid: 'gone', parentVcDid: 'root', holderName: 'a guest', counter: 1, revoked: true }),
      ],
    }),
  ];

  test('renders nested holders; children are indented (tree-child)', () => {
    const html = render({ forest });
    expect(html).toContain('Aegis');
    expect(html).toContain('Sevenfold');
    expect(html).toContain('a guest');
    expect(html).toContain('tree-child'); // the delegated hops are nested
  });

  test('active hops offer Revoke; a revoked hop shows revoked and no Revoke', () => {
    const html = render({ forest });
    expect(html).toMatch(/state-badge b-revoked/); // the guest hop
    // exactly two Revoke buttons (root + active child; the revoked guest hop has none)
    expect((html.match(/>Revoke</g) ?? []).length).toBe(2);
  });
});
