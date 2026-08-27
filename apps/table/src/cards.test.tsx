/**
 * Card face rendering — the image paths.
 *
 * An image lives as a Keymaster asset; a granted face for it carries a *reference* `{ assetDid, mediaType }`,
 * not the bytes (the keyless browser can't resolve a Keymaster asset — decision #4, the Warden holds the wallet).
 * This locks two things:
 *   1. an asset-reference face renders a titled image tile — NEVER the raw JSON string over the card (the bug);
 *   2. once the Warden serves image bytes (`mimeType: image/*`), the face renders a real `<img>` thumbnail;
 * and G1 still holds — a refused image card is obsidian (no tile, no ref leak).
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import type { SensitivityName, VaultItem } from '@hearthold/control-types';

import { Card } from './cards';
import type { CardFace } from './warden';

const item = (id: string, s: number, name: SensitivityName): VaultItem => ({
  id,
  kind: 'image',
  sensitivity: s,
  sensitivityName: name,
  observedAt: '2026-08-04T00:00:00Z',
});

const ASSET_DID = 'did:cid:bagaaieraosgvc3ivtzjdrytjonrnsm4mnrtw7jbtlr7kqbpzadohlazbdtga';

// A granted face whose payload is the image asset-reference JSON (mimeType non-image — the current Warden shape).
const assetRefFace = (id: string, s: number, name: SensitivityName): CardFace => ({
  artefactId: id,
  granted: true,
  face: btoa(JSON.stringify({ assetDid: ASSET_DID, mediaType: 'image/png' })),
  mimeType: 'application/json',
  sensitivity: s,
  sensitivityName: name,
});

describe('Card — image face rendering', () => {
  test('an image asset-reference face renders a titled tile, never the raw JSON', () => {
    const html = renderToStaticMarkup(<Card item={item('a', 0, 'PUBLIC')} face={assetRefFace('a', 0, 'PUBLIC')} />);
    expect(html).toContain('face face-asset');
    expect(html).toContain('>image<');
    // the raw asset-ref JSON must NOT appear as card text
    expect(html).not.toContain('"assetDid"');
    expect(html).not.toContain('face-content');
    // a truncated assetDid is shown for provenance, not the full untruncated blob as content
    expect(html).toContain('did:cid:bagaai');
  });

  test('a face carrying real image bytes renders an <img> thumbnail', () => {
    const face: CardFace = {
      artefactId: 'b',
      granted: true,
      face: 'iVBORw0KGgo=', // arbitrary base64 — the branch only needs mimeType image/*
      mimeType: 'image/png',
      sensitivity: 0,
      sensitivityName: 'PUBLIC',
    };
    const html = renderToStaticMarkup(<Card item={item('b', 0, 'PUBLIC')} face={face} />);
    expect(html).toContain('class="face-img"');
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
    expect(html).not.toContain('face-asset');
  });

  test('G1: a refused image card is obsidian — no tile, no asset-ref leak', () => {
    const refused: CardFace = { artefactId: 'c', granted: false, reason: 'above tier', sensitivity: 2, sensitivityName: 'MEDIUM' };
    const html = renderToStaticMarkup(<Card item={item('c', 2, 'MEDIUM')} face={refused} />);
    expect(html).toContain('face obsidian');
    expect(html).not.toContain('face-asset');
    expect(html).not.toContain('assetDid');
  });

  test('a plain text face is unaffected (not mistaken for an asset ref)', () => {
    const face: CardFace = { artefactId: 'd', granted: true, face: btoa('a normal note'), mimeType: 'text/plain', sensitivity: 0, sensitivityName: 'PUBLIC' };
    const html = renderToStaticMarkup(<Card item={item('d', 0, 'PUBLIC')} face={face} />);
    expect(html).toContain('face-content');
    expect(html).toContain('a normal note');
    expect(html).not.toContain('face-asset');
  });
});

describe('Card — rich asset content (image / file / data)', () => {
  test('a file asset (application/pdf) renders a file card with an open/download link, not garbled bytes', () => {
    const face: CardFace = { artefactId: 'f', granted: true, face: btoa('%PDF-1.4 ...'), mimeType: 'application/pdf', sensitivity: 1, sensitivityName: 'LOW' };
    const html = renderToStaticMarkup(<Card item={item('f', 1, 'LOW')} face={face} />);
    expect(html).toContain('face face-file');
    expect(html).toContain('>PDF<'); // the type
    expect(html).toContain('download="card.pdf"'); // the open/save affordance carries the bytes
    expect(html).not.toContain('face-content'); // not decoded as text
  });

  test('a structured-data asset (application/json) renders its fields, not raw JSON', () => {
    const data = { device: 'Pixel 9', posture: 'attested' };
    const face: CardFace = { artefactId: 'g', granted: true, face: btoa(JSON.stringify(data)), mimeType: 'application/json', sensitivity: 0, sensitivityName: 'PUBLIC' };
    const html = renderToStaticMarkup(<Card item={item('g', 0, 'PUBLIC')} face={face} />);
    expect(html).toContain('face face-data');
    expect(html).toContain('>device<'); // a key
    expect(html).toContain('>attested<'); // a value
    expect(html).not.toContain('{&quot;device'); // never the raw JSON blob
    expect(html).not.toContain('face-asset'); // it's data, not an image ref
  });
});

describe('Card — Tier-2 authority class on reveal (surface C)', () => {
  const med = (s: number, name: SensitivityName): VaultItem => ({ id: 'r', kind: 'document', sensitivity: s, sensitivityName: name, observedAt: '2026-08-27T00:00:00Z' });
  const refusedFace = (s: number, name: SensitivityName): CardFace => ({ artefactId: 'r', granted: false, reason: 'above tier', sensitivity: s, sensitivityName: name });

  test('a MEDIUM/HIGH reveal (level 1) is NOT rendered as the proof-of-human class — either gate clears it', () => {
    const html = renderToStaticMarkup(<Card item={med(2, 'MEDIUM')} face={refusedFace(2, 'MEDIUM')} onReveal={() => {}} gateMode="agent" />);
    expect(html).toContain('reveal-btn');
    expect(html).not.toContain('requires proof-of-human'); // MEDIUM is level 1 — agent self-approves; over-claiming the human gate here is the bug
  });

  test('a SEALED reveal (level 2) on an AGENT session shows it cannot self-approve (escalates to parent)', () => {
    const html = renderToStaticMarkup(<Card item={med(4, 'SEALED')} face={refusedFace(4, 'SEALED')} onReveal={() => {}} gateMode="agent" />);
    expect(html).toContain('requires proof-of-human');
    expect(html).toContain('escalates to parent'); // agent gate cannot self-satisfy level 2
    expect(html).toContain('reveal-class blocked');
  });

  test('a SEALED reveal on a HUMAN session shows "requires proof-of-human · level 2" (their PIN clears it)', () => {
    const html = renderToStaticMarkup(<Card item={med(4, 'SEALED')} face={refusedFace(4, 'SEALED')} onReveal={() => {}} gateMode="human" />);
    expect(html).toContain('requires proof-of-human · level 2');
    expect(html).not.toContain('escalates to parent'); // a human CAN self-satisfy it
  });
});
