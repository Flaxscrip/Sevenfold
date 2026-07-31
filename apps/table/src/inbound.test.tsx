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

  // contentReadable (Hearthold `2b717d5`, present iff verified): tells the member whether accepting yields
  // the claims or only a chain-verified provenance reference. The badge is metadata — it never renders claims.
  test('a provenance card (verified, no readable payload) badges "provenance only"', () => {
    const html = renderToStaticMarkup(<InboundCard evt={evt({ verified: true, contentReadable: false })} onAccept={() => {}} />);
    expect(html).toContain('provenance only');
    expect(html).not.toContain('claims included');
    expect(html).toContain('face obsidian'); // still born obsidian (G1) — the badge is not the content
  });

  test('a readable card (verified, sealed rendering) badges "readable — claims included"', () => {
    const html = renderToStaticMarkup(<InboundCard evt={evt({ verified: true, contentReadable: true })} onAccept={() => {}} />);
    expect(html).toContain('claims included');
    expect(html).toContain('face obsidian'); // readability is pre-accept metadata; content still sealed until accept
  });

  test('an unverified card shows no readability badge (contentReadable is present iff verified)', () => {
    const html = renderToStaticMarkup(<InboundCard evt={evt({ verified: false })} onAccept={() => {}} />);
    expect(html).not.toContain('provenance only');
    expect(html).not.toContain('claims included');
  });

  test('Decline is offered when wired, and is available even on an unverified card (fail-closed exit)', () => {
    const ok = renderToStaticMarkup(<InboundCard evt={evt({ verified: true })} onAccept={() => {}} onDecline={() => {}} />);
    expect(ok).toContain('>Decline<');
    // decline stays enabled even when accept is disabled (unverified)
    const bad = renderToStaticMarkup(<InboundCard evt={evt({ verified: false })} onAccept={() => {}} onDecline={() => {}} />);
    expect(bad).toMatch(/class="decline"(?![^>]*disabled)/);
  });
});
