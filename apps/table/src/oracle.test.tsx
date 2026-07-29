/**
 * ScrollCard send affordance — "sent ≠ gone". Passing a scroll to a peer shares it (encrypt-for-sender);
 * the sender keeps it, so Present stays available after a delivery. The pass surface never implies the
 * scroll left the sender's hands.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { DivinationCard, ScrollCard } from './oracle';
import type { ProofRecord, RecallResultView } from './warden';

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

  // Readable handover (Hearthold `2b717d5`): the pass offers provenance (default) vs readable, so the
  // human deliberately chooses to disclose claims. Provenance is the safe default the co-sign never widens.
  test('offers a provenance/readable toggle, defaulting to provenance', () => {
    const html = renderToStaticMarkup(<ScrollCard scroll={scroll()} {...base} pass={null} />);
    expect(html).toContain('readable-toggle');
    expect(html).toContain('provenance only'); // the default label, not "claims disclosed"
    expect(html).not.toContain('readable-toggle on'); // unchecked by default
    expect(html).toContain('type="checkbox"');
  });
});

const draft = (over: Partial<RecallResultView> = {}): RecallResultView => ({
  query: 'where did I have lunch?',
  answer: 'Café Trieste around 12:40.',
  citations: [{ artefactId: 'a1', kind: 'location', observedAt: '2026-07-07T12:40:00Z', score: 0.9 }],
  descriptionSource: 'machine-derived',
  ...over,
});

describe('DivinationCard — forge, and forge FOR a peer', () => {
  test('defaults to a self-forge ("Forge scroll"), with an optional forge-for-a-peer input', () => {
    const html = renderToStaticMarkup(<DivinationCard draft={draft()} onForge={() => {}} />);
    expect(html).toContain('Forge scroll'); // self-forge label when no recipient entered
    expect(html).toContain('forge-recipient'); // the optional "forge for a peer" DID input
    expect(html).toContain('forge for a peer');
    expect(html).not.toContain('Forge for peer'); // becomes the label only once a recipient is typed (client state)
  });
});
