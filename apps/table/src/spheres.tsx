/**
 * The Spheres view — the family's knowledge partitions, as the Table renders them over Hearthold's custody.
 *
 * "Sphere" is our word; in Hearthold it resolves to a KB space (`KbView` from `GET /api/kb`) and/or the
 * household shared partition. This view shows two things, both keyed to the authenticated session DID:
 *   1. the SPACES — which spheres exist and who's in them (readers/writers, roster-resolved), their policy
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

import { Card } from './cards';
import { shortDid } from './family';
import type { CardFace, KbView } from './warden';

function MemberChips({ dids, nameOf }: { dids: string[]; nameOf: (d: string) => string }): React.JSX.Element {
  return (
    <span className="sphere-members">
      {dids.map((d) => (
        <span key={d} className="sphere-member" title={d}>
          {nameOf(d)}
        </span>
      ))}
    </span>
  );
}

function SphereCard({ kb, nameOf }: { kb: KbView; nameOf: (d: string) => string }): React.JSX.Element {
  return (
    <div className="sphere-space">
      <div className="sphere-head">
        <span className="sphere-id">{kb.kbId}</span>
        {kb.governed ? (
          <span className="sphere-governed" title="policy chain signed by a governing Sovereign">
            ⚖ governed
          </span>
        ) : (
          <span className="sphere-ungoverned" title="Warden-set policy, not governor-signed">self-set</span>
        )}
      </div>
      <div className="sphere-row">
        <span className="sphere-role">readers</span>
        <MemberChips dids={kb.readers} nameOf={nameOf} />
      </div>
      <div className="sphere-row">
        <span className="sphere-role">writers</span>
        <MemberChips dids={kb.writers} nameOf={nameOf} />
      </div>
      <div className="sphere-policy">
        read <b>{kb.policy.read}</b> · write <b>{kb.policy.write}</b>
      </div>
    </div>
  );
}

export function SpheresView({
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
      <div className="sphere-group">
        <div className="sphere-group-head">
          <h3>{title}</h3>
          <span className="sphere-group-count">{items.length}</span>
          <span className="sphere-group-note">{note}</span>
        </div>
        <div className="spread">
          {items.map((item) => (
            <Card key={item.id} item={item} face={faces[item.id]} />
          ))}
        </div>
      </div>
    );

  return (
    <section className="spheres">
      <div className="dash-head">
        <h2>Spheres</h2>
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
        <p className="dash-empty">No spheres on this node yet. A KB space appears here once the Warden holds one (admit members to seed it).</p>
      ) : (
        <div className="sphere-spaces">
          {spaces.map((kb) => (
            <SphereCard key={kb.kbId} kb={kb} nameOf={nameOf} />
          ))}
        </div>
      )}

      {group('Shared pool', 'household-shared — everyone in the sphere can read', shared)}
      {group('Your private partition', 'private to you — no other member sees these', priv)}
      {group('Unscoped', 'legacy / pre-family items (no partition tag)', legacy)}

      <p className="sphere-footnote">
        Note: “shared” means shared-<i>read</i>. Data is Warden-sealed at rest until Hearthold’s member-key write
        cutover (Phase 6) — the sphere decides who may read, the custodian still holds the bytes.
      </p>
    </section>
  );
}
