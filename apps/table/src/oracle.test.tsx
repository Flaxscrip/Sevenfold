/**
 * Oracle after the invocation upgrade (2026-08-07). Forge is now a wallet-bound capability INVOCATION the keyless
 * Table drives through a delegated Emissary; there is no separate "present" step (the single-use txn burns at forge
 * time). This locks: the ScrollCard renders forged evidence + the "sent ≠ gone" pass affordance; and the
 * DivinationCard gates forging on a delegated Emissary and surfaces the invoking / denied consent states.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { DivinationCard, ScrollCard } from './oracle';
import type { ForgedEvidence, RecallResultView } from './warden';

const forged = (over: Partial<ForgedEvidence> = {}): ForgedEvidence => ({
  claim: 'a claim',
  kind: 'location',
  credentialDid: 'did:cid:evidence-1',
  schemaDid: 'did:cid:schema-attestation',
  at: '2026-08-07T00:00:00Z',
  ...over,
});

describe('ScrollCard — forged evidence + pass affordance (sent ≠ gone)', () => {
  test('renders minted evidence with a single-use-burned-at-forge term (no separate present)', () => {
    const html = renderToStaticMarkup(<ScrollCard forged={forged()} onPass={() => {}} pass={null} />);
    expect(html).toContain('minted');
    expect(html).toContain('txn burned at forge');
    expect(html).not.toContain('Present to verifier'); // present is gone — burn folds into the invocation
  });

  test('offers a peer-DID input + Pass button for forged evidence', () => {
    const html = renderToStaticMarkup(<ScrollCard forged={forged()} onPass={() => {}} pass={null} />);
    expect(html).toContain('peer Sovereign DID');
    expect(html).toContain('Pass to peer');
  });

  test('a delivered pass reads "delivered", never "gone", and the evidence stays passable (sender keeps it)', () => {
    const html = renderToStaticMarkup(
      <ScrollCard forged={forged()} onPass={() => {}} pass={{ phase: 'done', ack: { credentialDid: 'did:cid:evidence-1', accepted: true } }} />,
    );
    expect(html).toContain('delivered');
    expect(html).not.toContain('gone');
    expect(html).toContain('peer Sovereign DID'); // the pass surface remains — sent ≠ gone
  });

  test('a refused pass surfaces the reason', () => {
    const html = renderToStaticMarkup(
      <ScrollCard forged={forged()} onPass={() => {}} pass={{ phase: 'done', ack: { credentialDid: 'did:cid:evidence-1', accepted: false, reason: 'schema unknown' } }} />,
    );
    expect(html).toContain('not delivered');
    expect(html).toContain('schema unknown');
  });

  // Readable handover: the pass offers provenance (default) vs readable, so the human deliberately chooses to disclose.
  test('offers a provenance/readable toggle, defaulting to provenance', () => {
    const html = renderToStaticMarkup(<ScrollCard forged={forged()} onPass={() => {}} pass={null} />);
    expect(html).toContain('readable-toggle');
    expect(html).toContain('provenance only');
    expect(html).not.toContain('readable-toggle on');
    expect(html).toContain('type="checkbox"');
  });

  test('evidence forged FOR a peer shows the audience binding', () => {
    const html = renderToStaticMarkup(<ScrollCard forged={forged({ recipientDid: 'did:cid:peer-bob' })} onPass={() => {}} pass={null} />);
    expect(html).toContain('sealed for');
  });
});

const draft = (over: Partial<RecallResultView> = {}): RecallResultView => ({
  query: 'where did I have lunch?',
  answer: 'Café Trieste around 12:40.',
  citations: [{ artefactId: 'a1', kind: 'location', observedAt: '2026-07-07T12:40:00Z', score: 0.9 }],
  descriptionSource: 'machine-derived',
  ...over,
});

describe('DivinationCard — forge gate + invocation states', () => {
  test('when an Emissary can invoke, offers a self-forge ("Forge scroll") + a forge-for-a-peer input', () => {
    const html = renderToStaticMarkup(<DivinationCard draft={draft()} onForge={() => {}} forgeReady />);
    expect(html).toContain('Forge scroll');
    expect(html).toContain('forge-recipient');
    expect(html).toContain('forge for a peer');
    expect(html).not.toContain('Forge for peer'); // label flips only once a recipient is typed (client state)
  });

  test('with no delegated Emissary, forging is gated to a "delegate in Setup" onboarding (no Forge button)', () => {
    const html = renderToStaticMarkup(<DivinationCard draft={draft()} onForge={() => {}} forgeReady={false} />);
    expect(html).toContain('forge-gate');
    expect(html).toContain('Delegate an Emissary');
    expect(html).not.toContain('class="forge"'); // the keyless Table can't sign an invocation itself
  });

  test('while invoking, the button shows "approve on your Signet" and is disabled', () => {
    const html = renderToStaticMarkup(<DivinationCard draft={draft()} onForge={() => {}} forgeReady forgeStatus={{ phase: 'invoking' }} />);
    expect(html).toContain('Forging… approve on your Signet');
    expect(html).toMatch(/class="forge"[^>]*disabled/);
  });

  test('a denied invocation surfaces the Warden reason (consent declined / no discharge / ceiling)', () => {
    const html = renderToStaticMarkup(
      <DivinationCard draft={draft()} onForge={() => {}} forgeReady forgeStatus={{ phase: 'denied', reason: 'consent declined at the Signet' }} />,
    );
    expect(html).toContain('forge-denied');
    expect(html).toContain('consent declined at the Signet');
  });
});
