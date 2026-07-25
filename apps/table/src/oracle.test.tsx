/**
 * ScrollCard send affordance — "sent ≠ gone". Passing a scroll to a peer shares it (encrypt-for-sender);
 * the sender keeps it, so Present stays available after a delivery. The pass surface never implies the
 * scroll left the sender's hands.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { ScrollCard } from './oracle';
import type { ProofRecord } from './warden';

const scroll = (over: Partial<ProofRecord> = {}): ProofRecord => ({
  id: 'p1',
  claim: 'a claim',
  kind: 'location',
  status: 'granted',
  credentialDid: 'did:cid:scroll-1',
  trustClass: 'witnessed',
  at: '2026-07-25T00:00:00Z',
  ...over,
});

const base = { onPresent: () => {}, presented: null, burned: false, onPass: () => {} };

describe('ScrollCard — pass affordance (sent ≠ gone)', () => {
  test('offers a peer-DID input + Pass button for a granted scroll', () => {
    const html = renderToStaticMarkup(<ScrollCard scroll={scroll()} {...base} pass={null} />);
    expect(html).toContain('peer Sovereign DID');
    expect(html).toContain('Pass to peer');
  });

  test('a delivered pass reads "delivered", never "gone", and keeps the scroll present-able', () => {
    const html = renderToStaticMarkup(
      <ScrollCard scroll={scroll()} {...base} pass={{ phase: 'done', ack: { credentialDid: 'did:cid:scroll-1', accepted: true } }} />,
    );
    expect(html).toContain('delivered');
    expect(html).not.toContain('gone');
    expect(html).toContain('Present to verifier'); // the sender still holds it
  });

  test('a refused pass surfaces the reason', () => {
    const html = renderToStaticMarkup(
      <ScrollCard scroll={scroll()} {...base} pass={{ phase: 'done', ack: { credentialDid: 'did:cid:scroll-1', accepted: false, reason: 'schema unknown' } }} />,
    );
    expect(html).toContain('not delivered');
    expect(html).toContain('schema unknown');
  });
});
