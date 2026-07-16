/**
 * Two-session household isolation — the **G-grade** invariant (a leak here is a disclosure bug, not a
 * UI bug). Locks the Table-SIDE discipline against a mock session-aware source, ahead of the real
 * session API (hearthold Phases 2/3): the Table renders only the authenticated session's visible set,
 * swaps cleanly across sessions, and never bleeds one member's card or face into another's.
 *
 * The real boundary is the Warden's (it computes the visible set server-side); this proves the Table
 * never *widens* it — faithful render + clean session swap + no face residue.
 */
import { describe, expect, test } from 'vitest';

import { loadFaces } from './warden';
import { MEMBER_A, MEMBER_B, householdSource } from './session';

const vaultIds = async (sessionDid: string): Promise<string[]> =>
  (await householdSource(sessionDid).snapshot()).vault.map((v) => v.id).sort();

describe('two-session household isolation (G-grade)', () => {
  test('each session sees only shared ∪ its own private — never another member’s private', async () => {
    expect(await vaultIds(MEMBER_A)).toEqual(['art-a1', 'art-a2', 'art-shared']);
    expect(await vaultIds(MEMBER_B)).toEqual(['art-b1', 'art-shared']);
    // The disclosure-critical assertions: no cross-member private card in either view.
    expect(await vaultIds(MEMBER_A)).not.toContain('art-b1');
    expect(await vaultIds(MEMBER_B)).not.toContain('art-a1');
    expect(await vaultIds(MEMBER_B)).not.toContain('art-a2');
  });

  test('the snapshot carries the session DID (whose view this is)', async () => {
    const snap = await householdSource(MEMBER_A).snapshot();
    expect(snap.status.sessionDid).toBe(MEMBER_A);
  });

  test('a session’s face client refuses another member’s private face (obsidian, never content)', async () => {
    const aFaces = householdSource(MEMBER_A).faces;
    const crossMember = await aFaces.getCardFace('art-b1', 1); // Alice asks for Bob's private item
    expect(crossMember.granted).toBe(false);
    const shared = await aFaces.getCardFace('art-shared', 1);
    expect(shared.granted).toBe(true); // shared is visible to both
    const own = await aFaces.getCardFace('art-a1', 1);
    expect(own.granted).toBe(true);
  });

  test('switching sessions rebuilds faces with NO residue from the prior member (loadFaces)', async () => {
    const sa = householdSource(MEMBER_A);
    const sb = householdSource(MEMBER_B);
    const facesA = await loadFaces(sa.faces, (await sa.snapshot()).vault, 1);
    const facesB = await loadFaces(sb.faces, (await sb.snapshot()).vault, 1);

    expect(Object.keys(facesA).sort()).toEqual(['art-a1', 'art-a2', 'art-shared']);
    expect(Object.keys(facesB).sort()).toEqual(['art-b1', 'art-shared']);
    // Bob's rebuilt face map contains none of Alice's private ids — the swap is total, not a merge.
    expect(facesB).not.toHaveProperty('art-a1');
    expect(facesB).not.toHaveProperty('art-a2');
  });

  test('recall citations are scoped to the session and carry their partition origin', async () => {
    const draftA = await householdSource(MEMBER_A).divine('anything');
    const ids = draftA.citations.map((c) => c.artefactId).sort();
    expect(ids).toEqual(['art-a1', 'art-a2', 'art-shared']); // no art-b1
    expect(draftA.citations.every((c) => c.scope === 'shared' || c.scope === 'private')).toBe(true);
  });
});
