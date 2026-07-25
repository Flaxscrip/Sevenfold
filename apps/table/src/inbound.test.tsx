/**
 * InboundCard G1 + provenance-gate check. A card passed from another Sovereign is born fully obsidian —
 * the receive surface shows provenance (who, when, verified?) but NEVER the content, which stays sealed
 * until accept. And accept is gated on DMZ verification: an unverified delivery is not acceptable.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { InboundCard } from './inbound';
import type { CardReceivedEvent } from './warden';

const evt = (over: Partial<CardReceivedEvent> = {}): CardReceivedEvent => ({
  credentialDid: 'did:cid:vc-passed',
  schemaDid: 'did:cid:schema-x',
  from: 'did:cid:demo-member-bob',
  verified: true,
  receivedAt: '2026-07-25T08:30:00Z',
  owner: 'did:cid:demo-warden',
  ...over,
});

describe('InboundCard — born obsidian (G1) + provenance gate', () => {
  test('shows only the seal: obsidian face, no revealed content, no veracity badge, seal unsealed', () => {
    const html = renderToStaticMarkup(<InboundCard evt={evt()} onAccept={() => {}} />);
    expect(html).toContain('face obsidian');
    expect(html).toContain('obsidian-mark');
    // The content is never rendered — no granted face, no veracity tier badge.
    expect(html).not.toContain('face-content');
    expect(html).not.toMatch(/badge b-/);
    expect(html).toContain('seal unsealed');
  });

  test('provenance is shown but the sender DID is not the content', () => {
    const html = renderToStaticMarkup(<InboundCard evt={evt()} onAccept={() => {}} />);
    expect(html).toContain('verified in DMZ');
    expect(html).toContain('from '); // sender attribution, truncated
  });

  test('accept is enabled only when the delivery verified', () => {
    const ok = renderToStaticMarkup(<InboundCard evt={evt({ verified: true })} onAccept={() => {}} />);
    expect(ok).not.toContain('disabled');

    const bad = renderToStaticMarkup(<InboundCard evt={evt({ verified: false })} onAccept={() => {}} />);
    expect(bad).toContain('disabled');
    expect(bad).toContain('unverified provenance');
  });
});
