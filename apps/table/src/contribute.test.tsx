/**
 * ContributePanel — the write gesture. Captures {kind, text}; the contributed observation flows into the
 * born-obsidian → triage loop (this component doesn't render vault content, so no G1 surface to leak). The
 * Scribe preview is informational; the login gate covers the scoped-write case on a live session node.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { ContributePanel } from './contribute';
import type { ClassifyResponse, ReceiptRecord } from './warden';

const noopContribute = async (kind: string): Promise<ReceiptRecord> => ({
  id: 'art-x',
  kind,
  status: 'submitted',
  sensitivityName: 'PUBLIC',
  at: '2026-07-29T00:00:00Z',
});
const noopClassify = async (): Promise<ClassifyResponse> => ({
  sensitivity: 0,
  sensitivityName: 'PUBLIC',
  tags: [],
  reason: '',
  needsHumanConfirmation: false,
});

describe('ContributePanel', () => {
  test('offers the observation-kind picker (incl. image) + a text field + a Contribute action', () => {
    const html = renderToStaticMarkup(<ContributePanel onContribute={noopContribute} onClassify={noopClassify} />);
    expect(html).toContain('kind-picker');
    for (const k of ['document', 'location', 'book', 'link', 'image']) expect(html).toContain(`>${k}<`);
    expect(html).toContain('contribute-text'); // default kind is text (document), so the textarea shows
    expect(html).toContain('Contribute');
  });

  test('document is the default kind (its chip is pressed)', () => {
    const html = renderToStaticMarkup(<ContributePanel onContribute={noopContribute} onClassify={noopClassify} />);
    // the pressed chip carries aria-pressed="true"; exactly one chip is on
    expect(html).toMatch(/kind-chip on"[^>]*aria-pressed="true"|aria-pressed="true"[^>]*kind-chip on/);
    expect((html.match(/kind-chip on/g) ?? []).length).toBe(1);
  });

  test('the submit is disabled with empty text (no accidental empty contribution)', () => {
    const html = renderToStaticMarkup(<ContributePanel onContribute={noopContribute} onClassify={noopClassify} />);
    expect(html).toMatch(/contribute-submit"[^>]*disabled/);
  });

  test('a live node with no session gates contribution behind login — the form is not rendered', () => {
    const html = renderToStaticMarkup(<ContributePanel onContribute={noopContribute} onClassify={noopClassify} needsLogin />);
    expect(html).toContain('Log in as a member to contribute');
    expect(html).not.toContain('contribute-form');
  });

  test('when the selected kind’s Emissary path is not authorized, contribution is gated to Setup (per-path)', () => {
    const html = renderToStaticMarkup(<ContributePanel onContribute={noopContribute} onClassify={noopClassify} emissaryReady={() => false} />);
    // default kind is a text kind → names the Text Emissary path
    expect(html).toContain('Text Emissary');
    expect(html).toContain('Setup');
    expect(html).not.toContain('contribute-form');
  });
});
