/**
 * TriageCard confirm now co-signs a declassification at the owner's Signet (blocks). While that step-up is
 * in flight the card shows an "Approve on your Signet…" pending state with its controls disabled, so the
 * member isn't left wondering, and can't double-fire.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { TriageCard } from './triage';
import type { TriageItem } from './warden';

const item: TriageItem = {
  artefactId: 'a1',
  kind: 'document',
  observedAt: '2026-07-27T00:00:00Z',
  proposedSensitivity: 0,
  proposedSensitivityName: 'PUBLIC',
  tags: [],
  reason: 'a book cover',
};

describe('TriageCard — confirm co-sign pending state', () => {
  test('idle: a plain Confirm button, controls enabled', () => {
    const html = renderToStaticMarkup(<TriageCard item={item} onConfirm={() => {}} />);
    expect(html).toContain('>Confirm</button>');
    expect(html).not.toContain('disabled');
  });

  test('pending: shows "Approve on your Signet…" and disables the controls', () => {
    const html = renderToStaticMarkup(<TriageCard item={item} onConfirm={() => {}} pending />);
    expect(html).toContain('Approve on your Signet');
    expect(html).toMatch(/<button[^>]*disabled/); // confirm button disabled while the co-sign is in flight
  });
});
