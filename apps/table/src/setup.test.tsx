/**
 * SetupPanel — the Emissary authorization surface. The delegation the Sovereign co-signs here IS the PVM
 * gate: an Emissary can't submit until it's authorized. The panel shows the co-located Emissary and its
 * authorized/unauthorized state, gates authorizing behind login (a Sovereign act), and never touches vault
 * content (it's about *who may witness*, not what's in the vault).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { SetupPanel } from './setup';
import type { DelegationRecord, EmissaryStatus } from './warden';

const emissary = (did = 'did:cid:demo-emissary'): EmissaryStatus => ({
  identity: { role: 'emissary', name: 'hearthold-emissary', did },
  nodeUrl: 'http://flaxlap.local:4222',
  serving: true,
});

describe('SetupPanel — authorize an Emissary', () => {
  test('an un-delegated Emissary offers an Authorize action (not yet a witness)', () => {
    const html = renderToStaticMarkup(<SetupPanel emissary={emissary()} delegations={[]} onAuthorize={async () => {}} />);
    expect(html).toContain('Authorize this Emissary');
    expect(html).not.toContain('✓ authorized');
  });

  test('an authorized Emissary shows the badge, not the Authorize button', () => {
    const dels: DelegationRecord[] = [{ subjectDid: 'did:cid:demo-emissary', credentialDid: 'did:cid:deleg-1' }];
    const html = renderToStaticMarkup(<SetupPanel emissary={emissary()} delegations={dels} onAuthorize={async () => {}} />);
    expect(html).toContain('✓ authorized');
    expect(html).toContain('Authorized (1)');
  });

  test('no reachable Emissary daemon says so (Aegis provisions :4312)', () => {
    const html = renderToStaticMarkup(<SetupPanel emissary={null} delegations={[]} onAuthorize={async () => {}} />);
    expect(html).toContain('No Emissary daemon reachable');
  });

  test('login-gated: authorizing is a Sovereign act, so a live no-session node hides the controls', () => {
    const html = renderToStaticMarkup(<SetupPanel emissary={emissary()} delegations={[]} onAuthorize={async () => {}} needsLogin />);
    expect(html).toContain('Log in as a member to authorize');
    expect(html).not.toContain('Authorize this Emissary');
  });
});
