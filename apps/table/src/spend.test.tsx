/**
 * SpendPanel — the family spend surfaces. Pending approvals are the HALT (agent · amount · purpose · why it
 * escalated, with Approve/Decline); receipts are the OBSERVATION feed. The Table surfaces + triggers; the
 * PIN-gated verdict is the Signet's. Decline must read fail-closed ("not spent").
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { SpendPanel } from './spend';
import type { SpendApproval, SpendReceipt } from './warden';

const pending: SpendApproval[] = [
  { id: 's1', agent: 'Sevenfold', amountSat: 20000, purpose: 'premium data asset', band: 'parent', escalation: 'over-limit', requestedAt: '2026-08-01T10:12:00Z' },
  { id: 's2', agent: 'Hearthold', amountSat: 800, purpose: 'unlock a record', band: 'parent', escalation: 'sensitive', sensitivityName: 'HIGH', requestedAt: '2026-08-01T10:20:00Z' },
];
const receipts: SpendReceipt[] = [
  { id: 'r1', agent: 'Aegis', amountSat: 40, purpose: 'metered API fee', approver: 'standing', approved: true, paid: true, at: '2026-08-01T09:05:00Z' },
  { id: 'r2', agent: 'Sevenfold', amountSat: 20000, purpose: 'premium data', approver: 'did:cid:parent', approved: false, paid: false, reason: 'declined', at: '2026-08-01T10:30:00Z' },
];

describe('SpendPanel', () => {
  test('a halt shows agent, amount (sat), purpose, and Approve/Decline', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={[]} onDecide={async () => {}} />);
    expect(html).toContain('Sevenfold');
    expect(html).toContain('20,000 sat');
    expect(html).toContain('premium data asset');
    expect(html).toContain('Approve');
    expect(html).toContain('Decline');
  });

  test('a sensitive escalation is flagged sensitive, not just expensive', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={[]} onDecide={async () => {}} />);
    expect(html).toContain('halt-band sensitive');
    expect(html).toContain('sensitive (HIGH)');
    expect(html).toContain('over the agent self-limit'); // the over-limit one's reason
  });

  test('receipts feed reads outcomes fail-closed: settled paid, declined = held/not spent, approver "you"', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={[]} receipts={receipts} onDecide={async () => {}} />);
    expect(html).toContain('Aegis');
    expect(html).toContain('40 sat');
    expect(html).toContain('✓ settled');
    expect(html).toContain('standing');
    // the declined one (approved:false, paid:false) reads held/not-spent, and a DID approver reads "you"
    expect(html).toContain('held — declined, not spent');
    expect(html).toContain('you');
  });

  test('no halts reads calm ("nothing waiting on you")', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={[]} receipts={receipts} onDecide={async () => {}} />);
    expect(html).toContain('Nothing waiting on you');
  });

  test('live + no session gates the whole surface behind the parent login', () => {
    const html = renderToStaticMarkup(<SpendPanel pending={pending} receipts={receipts} onDecide={async () => {}} needsLogin />);
    expect(html).toContain('Log in as the parent');
  });
});
