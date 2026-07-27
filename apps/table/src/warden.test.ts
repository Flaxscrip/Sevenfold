/**
 * loadFaces never bulk-requests a MEDIUM+ face. The Warden turns each MEDIUM+ face request into a REAL
 * step-up to the member's Signet, so bulk-requesting them (as the spread hydration does) would fire one
 * approval prompt per card the moment a member logs in. Bulk load hydrates only what the session clears
 * without a step-up (≤ LOW); MEDIUM+ stay obsidian and are revealed one at a time by a deliberate gesture.
 */
import { afterEach, describe, expect, test, vi } from 'vitest';
import { SENSITIVITY_NAMES, type VaultItem } from '@hearthold/control-types';

import { liveSource, loadFaces, parseEventFrame, SessionRequiredError, type CardFace, type FaceClient } from './warden';

const item = (id: string, sensitivity: number): VaultItem => ({
  id,
  kind: 'document',
  sensitivity,
  sensitivityName: SENSITIVITY_NAMES[sensitivity] ?? 'SEALED',
  observedAt: '2026-07-25T00:00:00Z',
});

describe('loadFaces — no step-up flood', () => {
  test('requests faces only for ≤LOW cards; MEDIUM/HIGH/SEALED are skipped', async () => {
    const requested: string[] = [];
    const faces: FaceClient = {
      async getCardFace(id): Promise<CardFace> {
        requested.push(id);
        return { artefactId: id, sensitivity: 0, sensitivityName: 'PUBLIC', granted: true, face: '', mimeType: 'text/plain' };
      },
    };
    const vault = [item('pub', 0), item('low', 1), item('med', 2), item('high', 3), item('sealed', 4)];

    const map = await loadFaces(faces, vault, 1);

    expect(requested.sort()).toEqual(['low', 'pub']); // MEDIUM+ never requested → no step-up fired
    expect(Object.keys(map).sort()).toEqual(['low', 'pub']);
  });
});

describe('a require-session node — HTTP 401 surfaces as SessionRequiredError (login gate, not error)', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('a 401 from a scoped read throws SessionRequiredError', async () => {
    vi.stubGlobal('fetch', async () => ({ status: 401, json: async () => ({ ok: false, error: 'log in — this node requires a session' }) }));
    await expect(liveSource.snapshot()).rejects.toBeInstanceOf(SessionRequiredError);
  });

  test('a normal 200 is unwrapped as data, not an error', async () => {
    vi.stubGlobal('fetch', async () => ({ status: 200, json: async () => ({ ok: true, vault: [], delegations: [], status: {} }) }));
    await expect(liveSource.snapshot()).resolves.toMatchObject({ vault: [] });
  });
});

describe('recall ceiling — divine sends maxSensitivity only when a deeper band is requested', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('a bare divination omits maxSensitivity (stays ≤LOW, no step-up); a deeper one requests the band', async () => {
    const bodies: unknown[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body));
      return { status: 200, json: async () => ({ ok: true, result: { query: 'q', answer: '', citations: [], descriptionSource: 'machine-derived' } }) };
    });

    await liveSource.divine('q');
    await liveSource.divine('q', 4);

    expect(bodies[0]).toEqual({ query: 'q' }); // no field → server keeps the ≤LOW default, no Signet tap
    expect(bodies[1]).toEqual({ query: 'q', maxSensitivity: 4 }); // explicit request → triggers the step-up
  });
});

describe('parseEventFrame — the fetch-based SSE reader (private frames need the header, not a URL token)', () => {
  test('extracts a ControlEvent from an unnamed data: frame', () => {
    expect(parseEventFrame('data: {"type":"submission-stored","at":"t","data":{}}')?.type).toBe('submission-stored');
  });
  test('the event: hello heartbeat has no type (App ignores it)', () => {
    expect(parseEventFrame('event: hello\ndata: {"at":"t"}')?.type).toBeUndefined();
  });
  test('a comment / dataless / malformed frame yields null, never a throw', () => {
    expect(parseEventFrame(': keep-alive')).toBeNull();
    expect(parseEventFrame('data: {oops')).toBeNull();
  });
});
