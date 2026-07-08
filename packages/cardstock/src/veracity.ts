/**
 * veracityOf() / displayVeracity() — Veracity is computed, never stored (P0-BRIEF.md item 1).
 *
 * `artefact` is a structural mirror of `Pick<Artefact, 'kind' | 'metadata'>` — `Artefact` itself
 * lives in `@hearthold/warden` (an app package, not `@hearthold/core`'s published surface), and
 * Sevenfold consumes Hearthold only through published packages. It is carried here for context but
 * is not read by the derivation rules below, which operate on the already-extracted signals.
 */
import type { EvidenceGroup, Sensitivity, WitnessKind } from '@hearthold/core';

// Re-exported (type-only, erased) so browser consumers get `Sensitivity` alongside the veracity fns
// from `@sevenfold/cardstock/veracity` — no `@hearthold/core` runtime import enters the bundle.
export type { Sensitivity } from '@hearthold/core';

/**
 * The SEALED level (top of the ladder). Compared numerically so this module keeps only a *type*
 * import of `@hearthold/core` — no runtime import — and therefore bundles cleanly into a browser
 * (the Table). `Sensitivity.SEALED` is canonically 4; a `Sensitivity` value narrows to this literal.
 */
const SEALED_LEVEL: Sensitivity = 4;

export type Veracity = 'common' | 'uncommon' | 'rare' | 'mythic';

export interface ArtefactShape {
  kind?: WitnessKind;
  metadata?: Record<string, unknown>;
}

export interface VeracityInput {
  artefact?: ArtefactShape;
  classificationTags?: string[];
  group?: Pick<EvidenceGroup, 'count' | 'witnessedBy'>;
  trustClass?: 'witnessed' | 'composite';
  isThirdPartyCredential?: boolean;
  approvalLevel?: number;
}

export interface VeracityResult {
  tier: Veracity;
  royal: boolean;
}

const TIER_RANK: Record<Veracity, number> = { common: 0, uncommon: 1, rare: 2, mythic: 3 };

/**
 * Pure, sensitivity-blind. Never throws — empty input floors to `common`/`royal:false` (V9).
 * Conflicting signals resolve to the highest tier reached (V8).
 */
export function veracityOf(input: VeracityInput = {}): VeracityResult {
  let tier: Veracity = 'common';
  const upgrade = (candidate: Veracity): void => {
    if (TIER_RANK[candidate] > TIER_RANK[tier]) tier = candidate;
  };

  if ((input.classificationTags?.length ?? 0) > 0) upgrade('uncommon');
  if ((input.group?.count ?? 0) >= 3 || (input.group?.witnessedBy?.length ?? 0) >= 2) upgrade('rare');
  if (input.trustClass === 'composite') upgrade('mythic');
  if (input.isThirdPartyCredential) upgrade('mythic');

  return { tier, royal: (input.approvalLevel ?? 0) >= 1 };
}

/**
 * The rendering gate required by guardrail G1: a SEALED card must suppress its veracity border and
 * royal marker (derived visual metadata is itself a disclosure). Renderers must call this, never
 * `veracityOf()` directly.
 */
export function displayVeracity(sensitivity: Sensitivity, veracity: VeracityResult): VeracityResult | null {
  if (sensitivity === SEALED_LEVEL) return null;
  return veracity;
}
