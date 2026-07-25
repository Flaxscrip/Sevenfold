/**
 * loadFaces never bulk-requests a MEDIUM+ face. The Warden turns each MEDIUM+ face request into a REAL
 * step-up to the member's Signet, so bulk-requesting them (as the spread hydration does) would fire one
 * approval prompt per card the moment a member logs in. Bulk load hydrates only what the session clears
 * without a step-up (≤ LOW); MEDIUM+ stay obsidian and are revealed one at a time by a deliberate gesture.
 */
import { describe, expect, test } from 'vitest';
import { SENSITIVITY_NAMES, type VaultItem } from '@hearthold/control-types';

import { loadFaces, type CardFace, type FaceClient } from './warden';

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
