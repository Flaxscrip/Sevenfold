/**
 * The Issued Ledger — the "issued by me" half of the credential lifecycle. Locks: it lists issued cards with
 * their type + subject, offers a Revoke control on ACTIVE cards, shows a revoked marker (and no Revoke button)
 * on already-revoked ones, and states the empty case. Revocation itself (onRevoke) is the DataSource's job.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { IssuedLedger } from './issued';
import type { IssuedCard } from './warden';

const nameOf = (d: string): string => ({ 'did:cid:hh': 'Hearthold', 'did:cid:aegis': 'Aegis' })[d] ?? d;

const CARDS: IssuedCard[] = [
  { credentialDid: 'did:cid:vc-active', schemaDid: 's1', type: 'Endorsement', subjectDid: 'did:cid:hh', subjectName: 'Hearthold', issuedAt: '2026-08-12T10:00:00Z' },
  { credentialDid: 'did:cid:vc-gone', schemaDid: 's2', type: 'Membership', subjectDid: 'did:cid:aegis', issuedAt: '2026-08-10T09:00:00Z', revoked: true },
];

describe('IssuedLedger — credential lifecycle', () => {
  const html = renderToStaticMarkup(<IssuedLedger issued={CARDS} onRevoke={async () => {}} nameOf={nameOf} />);

  test('lists each issued card with its type and subject', () => {
    expect(html).toContain('Endorsement');
    expect(html).toContain('Hearthold'); // subjectName
    expect(html).toContain('Membership');
  });

  test('counts only ACTIVE (non-revoked) cards in the header', () => {
    expect(html).toContain('dash-count">1<'); // 2 issued, 1 revoked → 1 active
  });

  test('offers Revoke on an active card, and shows revoked (no button) on a retired one', () => {
    expect(html).toMatch(/issued-revoke[^>]*>Revoke/); // active card has the control
    expect(html).toContain('revoked'); // the retired card shows the marker
    // exactly one Revoke button (the active card); the revoked one shows a status marker instead
    expect((html.match(/issued-revoke"/g) ?? []).length).toBe(1);
  });

  test('empty state when nothing issued', () => {
    const empty = renderToStaticMarkup(<IssuedLedger issued={[]} onRevoke={async () => {}} nameOf={nameOf} />);
    expect(empty).toContain('Nothing issued yet');
  });
});
