/**
 * SetupPanel — per-path Emissary authorization. The delegation the Sovereign co-signs here IS the PVM gate:
 * each path's Emissary can't submit until it's authorized, and each is authorized SEPARATELY. The panel never
 * touches vault content (it's about *who may witness*, not what's in the vault).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { SetupPanel } from './setup';
import type { DelegationRecord, EmissaryPathInfo } from './warden';

const paths = (over: Partial<Record<'textDid' | 'imageDid', string>> = {}): EmissaryPathInfo[] => [
  { path: 'text', label: 'Text Emissary', url: 'mock://text', kinds: ['document', 'link'],
    status: { identity: { role: 'emissary', name: 'text-emi', did: over.textDid ?? 'did:cid:text-emi' }, nodeUrl: 'x', serving: true } },
  { path: 'image', label: 'Image Emissary', url: 'mock://image', kinds: ['image'],
    status: { identity: { role: 'emissary', name: 'image-emi', did: over.imageDid ?? 'did:cid:image-emi' }, nodeUrl: 'x', serving: true } },
];

describe('SetupPanel — per-path Emissary authorization', () => {
  test('lists each path (text + image) with its kinds', () => {
    const html = renderToStaticMarkup(<SetupPanel emissaries={paths()} delegations={[]} onAuthorize={async () => {}} />);
    expect(html).toContain('Text Emissary');
    expect(html).toContain('Image Emissary');
    expect(html).toContain('image'); // the image path's kind
  });

  test('an un-delegated path offers Authorize; a delegated one shows the badge — independently', () => {
    // Only the text Emissary is delegated → text authorized, image still offers Authorize.
    const dels: DelegationRecord[] = [{ subjectDid: 'did:cid:text-emi', credentialDid: 'did:cid:deleg-t' }];
    const html = renderToStaticMarkup(<SetupPanel emissaries={paths()} delegations={dels} onAuthorize={async () => {}} />);
    expect(html).toContain('✓ authorized'); // the text path
    expect(html).toContain('Authorize'); // the image path still needs it
    expect(html).toContain('Authorized (1)');
  });

  test('a path whose daemon is not reachable says so (Aegis provisions it)', () => {
    const p = paths();
    p[1] = { ...p[1]!, status: null }; // image daemon down
    const html = renderToStaticMarkup(<SetupPanel emissaries={p} delegations={[]} onAuthorize={async () => {}} />);
    expect(html).toContain('not reachable');
  });

  test('login-gated: authorizing is a Sovereign act, so a live no-session node hides the controls', () => {
    const html = renderToStaticMarkup(<SetupPanel emissaries={paths()} delegations={[]} onAuthorize={async () => {}} needsLogin />);
    expect(html).toContain('Log in as a member to authorize');
    expect(html).not.toContain('Authorize');
  });
});
