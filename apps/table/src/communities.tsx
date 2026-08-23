/**
 * The Communities view — the family's knowledge partitions, as the Table renders them over Hearthold's custody.
 *
 * "Community" is the canonical term (`HEARTHOLD_TERMINOLOGY.community`, cited in-UI so it can't drift from the
 * docs; "sphere" is retired). In Hearthold it resolves to a KB space (`KbView` from `GET /api/kb`) and/or the
 * household shared partition. This view shows two things, both keyed to the authenticated session DID:
 *   1. the SPACES — which communities exist and who's in them (readers/writers, roster-resolved), their policy
 *      tiers and whether they're governor-signed;
 *   2. the viewer's SCOPED SPREAD — the snapshot vault, ALREADY filtered server-side to visibleTo(a, viewer)
 *      = owner===viewer || scope==='shared'. The Table renders it as-is and NEVER computes visibility itself
 *      (that discipline is the whole point — the custodian decides the set, the game only draws it).
 *
 * Honesty: shared/personal data is Warden-sealed at rest until Hearthold's Phase-6 member-key WRITE cutover,
 * so a "shared" item means shared-read, not member-key-sealed-to-the-group yet. Stated in the footnote.
 */
import { useMemo } from 'react';
import type { VaultItem } from '@hearthold/control-types';
// The canonical one-line definition of "community" — the single family-wide anchor (kept in sync with
// hearthold docs/terminology.md); cite it rather than re-explaining the term in local copy that could drift.
import { HEARTHOLD_TERMINOLOGY } from '@hearthold/control-types';

import { Card } from './cards';
import { shortDid } from './family';
import type { CardFace, KbView } from './warden';

function MemberChips({ dids, nameOf }: { dids: string[]; nameOf: (d: string) => string }): React.JSX.Element {
  return (
    <span className="community-members">
      {dids.map((d) => (
        <span key={d} className="community-member" title={d}>
          {nameOf(d)}
        </span>
      ))}
    </span>
  );
}

function CommunityCard({ kb, nameOf }: { kb: KbView; nameOf: (d: string) => string }): React.JSX.Element {
  return (
    <div className="community-space">
      <div className="community-head">
        <span className="community-id">{kb.kbId}</span>
        {kb.governed ? (
          <span className="community-governed" title="policy chain signed by a governing Sovereign">
            ⚖ governed
          </span>
        ) : (
          <span className="community-ungoverned" title="Warden-set policy, not governor-signed">self-set</span>
        )}
      </div>
      <div className="community-row">
        <span className="community-role">readers</span>
        <MemberChips dids={kb.readers} nameOf={nameOf} />
      </div>
      <div className="community-row">
        <span className="community-role">writers</span>
        <MemberChips dids={kb.writers} nameOf={nameOf} />
      </div>
      <div className="community-policy">
        read <b>{kb.policy.read}</b> · write <b>{kb.policy.write}</b>
      </div>
    </div>
  );
}

export function CommunitiesView({
  spaces,
  vault,
  faces,
  sessionDid,
  nameOf,
}: {
  spaces: KbView[];
  vault: VaultItem[];
  faces: Record<string, CardFace>;
  sessionDid: string | null;
  nameOf: (did: string) => string;
}): React.JSX.Element {
  // Group the (already server-filtered) spread by partition of origin: the shared pool, my private, and any
  // unscoped-legacy items (scope absent = legacy, NOT private — a rendering distinction, per Hearthold).
  const { shared, priv, legacy } = useMemo(() => {
    const shared: VaultItem[] = [];
    const priv: VaultItem[] = [];
    const legacy: VaultItem[] = [];
    for (const v of vault) {
      if (v.scope === 'shared') shared.push(v);
      else if (v.scope === 'private') priv.push(v);
      else legacy.push(v);
    }
    return { shared, priv, legacy };
  }, [vault]);

  const group = (title: string, note: string, items: VaultItem[]): React.JSX.Element | null =>
    items.length === 0 ? null : (
      <div className="community-group">
        <div className="community-group-head">
          <h3>{title}</h3>
          <span className="community-group-count">{items.length}</span>
          <span className="community-group-note">{note}</span>
        </div>
        <div className="spread">
          {items.map((item) => (
            <Card key={item.id} item={item} face={faces[item.id]} />
          ))}
        </div>
      </div>
    );

  return (
    <section className="communities">
      <div className="dash-head">
        <h2 title={HEARTHOLD_TERMINOLOGY.community}>Communities</h2>
        {/* The canonical definition, straight from the family-wide anchor — self-documenting, cannot drift. */}
        <p className="community-def">{HEARTHOLD_TERMINOLOGY.community}</p>
        <p className="dash-lead">
          The family’s shared knowledge and your own, side by side. What you see is computed by the Warden from
          your session — the shared pool <em>∪</em> your private partition; another member’s private items never
          reach you.{' '}
          {sessionDid ? (
            <>
              Viewing as <b title={sessionDid}>{nameOf(sessionDid)}</b>.
            </>
          ) : (
            <>Single-Sovereign node — no session partitioning yet.</>
          )}
        </p>
      </div>

      {spaces.length === 0 ? (
        <p className="dash-empty">No communities on this node yet. A KB space appears here once the Warden holds one (admit members to seed it).</p>
      ) : (
        <div className="community-spaces">
          {spaces.map((kb) => (
            <CommunityCard key={kb.kbId} kb={kb} nameOf={nameOf} />
          ))}
        </div>
      )}

      {group('Shared pool', 'household-shared — everyone in the community can read', shared)}
      {group('Your private partition', 'private to you — no other member sees these', priv)}
      {group('Unscoped', 'legacy / pre-family items (no partition tag)', legacy)}

      <p className="community-footnote">
        Note: “shared” means shared-<i>read</i>. Data is Warden-sealed at rest until Hearthold’s member-key write
        cutover (Phase 6) — the community decides who may read, the custodian still holds the bytes.
      </p>
    </section>
  );
}
