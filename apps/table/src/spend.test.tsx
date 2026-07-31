/**
 * SpendPanel — the family spend surfaces. Pending approvals are the HALT (agent · amount · why it escalated);
 * per DECISION-spend-pin-handshake (Option 1) the Table can only **Decline** — Approve is a nudge to the Signet
 * (the PIN never touches the Table). Receipts are the OBSERVATION feed, reading fail-closed.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { SpendPanel } from './spend';
import type { SpendApproval, SpendReceipt } from './warden';

const pending: SpendApproval[] = [
  { id: 's1', agent: 'Sevenfold', amount: 20000, unit: 'sat', purpose: 'premium data asset', band: 'parent', requestedAt: '2026-08-01T10:12:00Z' },
  { id: 's2', agent: 'Hearthold', amount: 800, unit: 'sat', purpose: 'unlock a record', band: 'parent', sensitivityName: 'HIGH', requestedAt: '2026-08-01T10:20:00Z' },
];
const receipts: SpendReceipt[] = [
  { id: 'r1', agent: 'Aegis', amount: 40, unit: 'sat', purpose: 'metered API fee', approver: 'standing', approved: true, paid: true, at: '2026-08-01T09:05:00Z' },
  { id: 'r2', agent: 'Sevenfold', amount: 20000, unit: 'sat', purpose: 'premium data', approver: 'did:cid:parent', approved: false, paid: false, reason: 'declined', at: '2026-08-01T10:30:00Z' },
];

describe('SpendPanel', () => {
  test('a halt shows agent, amount (unit), purpose, and Decline — but NOT an Approve button', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={[]} onDecline={async () => {}} />);
    expect(html).toContain('Sevenfold');
    expect(html).toContain('20,000 sat');
    expect(html).toContain('premium data asset');
    expect(html).toContain('Decline');
    // Option 1: approve is a nudge to the Signet, never a Table action.
    expect(html).toContain('Approve at your Signet');
    expect(html).not.toContain('class="approve"'); // no approve BUTTON
  });

  test('a sensitivity escalation is flagged sensitive, not just expensive', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={[]} onDecline={async () => {}} />);
    expect(html).toContain('halt-band sensitive');
    expect(html).toContain('sensitive (HIGH)');
    expect(html).toContain('over the agent self-limit'); // the over-limit one's reason
  });

  test('receipts feed reads outcomes fail-closed: settled paid, declined = held/not spent, approver "you"', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={[]} receipts={receipts} onDecline={async () => {}} />);
    expect(html).toContain('Aegis');
    expect(html).toContain('40 sat');
    expect(html).toContain('✓ settled');
    expect(html).toContain('standing');
    expect(html).toContain('held — declined, not spent');
    expect(html).toContain('you'); // a DID approver reads "you"
  });

  test('no halts reads calm ("nothing waiting on you")', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={[]} receipts={receipts} onDecline={async () => {}} />);
    expect(html).toContain('Nothing waiting on you');
  });

  test('live + no session gates the whole surface behind the parent login', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={receipts} onDecline={async () => {}} needsLogin />);
    expect(html).toContain('Log in as the parent');
  });
});
