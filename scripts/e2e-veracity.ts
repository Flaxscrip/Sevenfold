/**
 * e2e: veracityOf() / displayVeracity() — the P0-BRIEF.md §1 test vectors V1–V11.
 *
 * Pure — no Archon node needed. Run:  npm run e2e:veracity
 */
import { Sensitivity } from '@hearthold/core';
import { displayVeracity, veracityOf } from '@sevenfold/cardstock';

const assert = (cond: boolean, msg: string): void => {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  process.stdout.write(`  ✓ ${msg}\n`);
};

const deepEqual = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function main(): void {
  assert(deepEqual(veracityOf({}), { tier: 'common', royal: false }), 'V1 lone artefact, no tags, ≤1 witness → common');

  assert(veracityOf({ classificationTags: ['book'] }).tier === 'uncommon', 'V2 classificationTags non-empty → uncommon');

  assert(veracityOf({ group: { count: 3, witnessedBy: [] } }).tier === 'rare', 'V3 group.count ≥ 3 → rare');

  assert(
    veracityOf({ group: { count: 1, witnessedBy: ['a', 'b'] } }).tier === 'rare',
    'V4 group.witnessedBy.length ≥ 2 (count < 3) → rare',
  );

  assert(veracityOf({ trustClass: 'composite' }).tier === 'mythic', "V5 trustClass 'composite' → mythic");

  assert(veracityOf({ isThirdPartyCredential: true }).tier === 'mythic', 'V6 isThirdPartyCredential → mythic');

  assert(
    deepEqual(veracityOf({ approvalLevel: 1 }), { tier: 'common', royal: true }) &&
      deepEqual(veracityOf({ classificationTags: ['x'], approvalLevel: 1 }), { tier: 'uncommon', royal: true }),
    'V7 any tier + approvalLevel ≥ 1 → same tier, royal=true',
  );

  assert(
    veracityOf({ classificationTags: ['x'], trustClass: 'composite' }).tier === 'mythic',
    'V8 conflicting signals — highest tier wins',
  );

  assert(
    deepEqual(veracityOf(), { tier: 'common', royal: false }) && deepEqual(veracityOf(undefined), { tier: 'common', royal: false }),
    'V9 empty input → common, royal=false, never throws',
  );

  assert(
    displayVeracity(Sensitivity.SEALED, veracityOf({ classificationTags: ['x'] })) === null,
    'V10 any input + SEALED, via displayVeracity() → null (G1)',
  );

  assert(
    displayVeracity(Sensitivity.SEALED, veracityOf({ isThirdPartyCredential: true, approvalLevel: 1 })) === null,
    'V11 mythic + royal + SEALED → null (royal marker must not reveal the approval ceremony)',
  );

  assert(
    deepEqual(displayVeracity(Sensitivity.LOW, veracityOf({})), { tier: 'common', royal: false }),
    'non-SEALED sensitivities pass veracity through unchanged',
  );
}

main();
console.log('e2e:veracity — V1–V11 passed');
