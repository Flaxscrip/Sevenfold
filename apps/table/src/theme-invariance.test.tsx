/**
 * Theme token-contract check (P1 §4). A theme (Hearth / Ledger) may restyle every token but must
 * **remap or hide none** — the semantic state a card renders (sealed? which tier? seal state? face
 * hidden?) is a pure function of the card data, independent of the theme. This locks that:
 *   1. the semantic markup a Card produces is byte-identical under both themes;
 *   2. G1 holds in both themes (a SEALED card shows the seal only — no border, no tier, face obsidian);
 *   3. accessibility: sensitivity carries a text label, never colour alone;
 *   4. the CSS contract — semantic tokens live in :root (a theme can't remap them), both themes define
 *      the exact same surface-token set (nothing hidden), and the seal has a glyph in every theme.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SensitivityName, VaultItem } from '@hearthold/control-types';

import { Card } from './cards';
import type { CardFace } from './warden';

const here = dirname(fileURLToPath(import.meta.url));

interface Fixture {
  item: VaultItem;
  face: CardFace;
}

const mkItem = (id: string, kind: string, s: number, name: SensitivityName, scope?: 'shared' | 'private'): VaultItem => ({
  id,
  kind,
  sensitivity: s,
  sensitivityName: name,
  observedAt: '2026-07-06T00:00:00Z',
  ...(scope ? { scope } : {}),
});
const granted = (id: string, s: number, name: SensitivityName): CardFace => ({ artefactId: id, granted: true, face: btoa('face'), mimeType: 'text/plain', sensitivity: s, sensitivityName: name });
const refused = (id: string, s: number, name: SensitivityName): CardFace => ({ artefactId: id, granted: false, reason: 'above tier', sensitivity: s, sensitivityName: name });

const FIXTURES: Record<string, Fixture> = {
  publicGranted: { item: mkItem('a', 'document', 0, 'PUBLIC'), face: granted('a', 0, 'PUBLIC') },
  lowGranted: { item: mkItem('b', 'location', 1, 'LOW'), face: granted('b', 1, 'LOW') },
  mediumRefused: { item: mkItem('c', 'document', 2, 'MEDIUM'), face: refused('c', 2, 'MEDIUM') },
  sealed: { item: mkItem('d', 'document', 4, 'SEALED'), face: refused('d', 4, 'SEALED') },
  // scope fixtures — a private LOW (both faces shown) and a SEALED card that still carries a scope
  // (the G1-exemption case: obsidian, yet scope must render — Fable spec §4).
  privateLow: { item: mkItem('e', 'location', 1, 'LOW', 'private'), face: granted('e', 1, 'LOW') },
  sealedShared: { item: mkItem('f', 'document', 4, 'SEALED', 'shared'), face: refused('f', 4, 'SEALED') },
  // A SEALED card the member REVEALED via a MULTIFACTOR step-up: the Warden granted the face, so its
  // content shows — but the veracity decorations G1 governs stay suppressed.
  sealedGranted: { item: mkItem('g', 'document', 4, 'SEALED'), face: granted('g', 4, 'SEALED') },
};

const THEMES = ['hearth', 'ledger', 'dungeon'] as const;

function render(theme: string, f: Fixture): string {
  // The themed wrapper must NOT change what the Card renders — Card is theme-agnostic by design.
  return renderToStaticMarkup(
    <div className={`theme-${theme}`}>
      <Card item={f.item} face={f.face} />
    </div>,
  );
}

/** The semantic-bearing markup (colour-independent): border tier, sensitivity frame, tier badge, seal, face, scope. */
function semanticOf(html: string): Record<string, string | null> {
  return {
    cardClasses: (html.match(/class="card ?([^"]*)"/)?.[1] ?? '').trim(),
    frameClass: html.match(/frame (s-\w+)/)?.[1] ?? '',
    badgeTier: html.match(/class="badge b-(\w+)"/)?.[1] ?? null,
    sealState: /class="seal ok"/.test(html) ? 'ok' : 'plain',
    faceState: /face obsidian/.test(html) ? 'obsidian' : 'content',
    scopeTag: html.match(/class="scope-tag scope-(\w+)"/)?.[1] ?? null,
  };
}

describe('rendering is theme-invariant', () => {
  test('semantic state is identical across EVERY theme for every card', () => {
    for (const [name, f] of Object.entries(FIXTURES)) {
      const [first, ...rest] = THEMES.map((t) => semanticOf(render(t, f)));
      for (const [i, other] of rest.entries()) {
        expect(other, `fixture "${name}" must render identical semantics in ${THEMES[i + 1]} as in ${THEMES[0]}`).toEqual(first);
      }
    }
  });

  test('G1: a SEALED card shows the seal only — no veracity border, no tier badge, face obsidian (both themes)', () => {
    for (const theme of THEMES) {
      const s = semanticOf(render(theme, FIXTURES.sealed as Fixture));
      expect(s.cardClasses, `${theme}: no veracity border on a sealed card`).toBe('');
      expect(s.badgeTier, `${theme}: no tier/royal marker on a sealed card`).toBeNull();
      expect(s.faceState, `${theme}: sealed face is obsidian`).toBe('obsidian');
    }
  });

  test('a granted SEALED face shows its content, but veracity decorations stay suppressed (G1 holds post-reveal)', () => {
    for (const theme of THEMES) {
      const s = semanticOf(render(theme, FIXTURES.sealedGranted as Fixture));
      expect(s.faceState, `${theme}: an authorized SEALED reveal renders content`).toBe('content');
      expect(s.cardClasses, `${theme}: still no veracity border on a SEALED card`).toBe('');
      expect(s.badgeTier, `${theme}: still no tier/royal marker on a SEALED card`).toBeNull();
    }
  });

  test('accessibility: sensitivity carries a text label, never colour alone (both themes)', () => {
    for (const theme of THEMES) {
      for (const f of Object.values(FIXTURES)) {
        expect(render(theme, f)).toContain(`>${f.item.sensitivityName}<`);
      }
    }
  });

  test('G1 exemption: scope renders even on a SEALED/obsidian card, without leaking veracity/tier (both themes)', () => {
    for (const theme of THEMES) {
      const html = render(theme, FIXTURES.sealedShared as Fixture);
      const s = semanticOf(html);
      // The scope token IS present on the obsidian card (Fable spec §4 — it's an ownership fact, not
      // a derived inference, so it leaks nothing about the hidden content).
      expect(s.scopeTag, `${theme}: scope renders on a sealed card`).toBe('shared');
      // …but nothing else that G1 suppresses leaks: no veracity border, no tier badge, face obsidian.
      expect(s.cardClasses, `${theme}: still no veracity border on a sealed card`).toBe('');
      expect(s.badgeTier, `${theme}: still no tier/royal marker on a sealed card`).toBeNull();
      expect(s.faceState, `${theme}: sealed face still obsidian`).toBe('obsidian');
    }
  });

  test('accessibility: scope carries an icon AND a text label, never colour alone (both themes)', () => {
    for (const theme of THEMES) {
      const html = render(theme, FIXTURES.privateLow as Fixture);
      expect(html, `${theme}: scope has an icon glyph`).toContain('class="scope-glyph"');
      expect(html, `${theme}: scope has a text label`).toMatch(/class="scope-tag scope-private"[\s\S]*?private/);
    }
  });
});

describe('tokens.css contract', () => {
  const css = readFileSync(join(here, 'tokens.css'), 'utf8');
  const block = (sel: string): string => css.match(new RegExp(`${sel}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
  const vars = (body: string): Set<string> => new Set([...body.matchAll(/--([\w-]+)\s*:/g)].map((m) => m[1] as string));

  const root = vars(block(':root'));
  const hearth = vars(block('body\\.theme-hearth'));
  const ledger = vars(block('body\\.theme-ledger'));
  const dungeon = vars(block('body\\.theme-dungeon'));

  const SEMANTIC = ['sens-public', 'sens-low', 'sens-medium', 'sens-high', 'sens-sealed', 'ver-common', 'ver-uncommon', 'ver-rare', 'ver-mythic', 'scope-shared', 'scope-private', 'lat-lit', 'lat-unlit', 'lat-apex', 'lat-edge', 'con-gold', 'con-cyan', 'con-violet', 'con-red', 'con-green', 'gate-human', 'gate-agent'];

  test('semantic tokens live in :root — a theme cannot remap them', () => {
    for (const t of SEMANTIC) {
      expect(root.has(t), `:root must define ${t}`).toBe(true);
      for (const [name, set] of [['hearth', hearth], ['ledger', ledger], ['dungeon', dungeon]] as const) {
        expect(set.has(t), `${name} must not redefine semantic token ${t}`).toBe(false);
      }
    }
  });

  test('every theme defines the exact same surface-token set — nothing hidden in one theme', () => {
    const base = [...hearth].sort();
    expect([...ledger].sort(), 'ledger surface tokens match hearth').toEqual(base);
    expect([...dungeon].sort(), 'dungeon surface tokens match hearth').toEqual(base);
  });

  test('the seal has a glyph (icon) form in every theme — never colour alone', () => {
    expect(hearth.has('seal-symbol')).toBe(true);
    expect(ledger.has('seal-symbol')).toBe(true);
    expect(dungeon.has('seal-symbol')).toBe(true);
  });
});
