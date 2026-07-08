/**
 * Deck — a saved query with a disclosure policy, not a copy of data (P0-BRIEF.md item 2). Client-side
 * JSON, file-backed like Hearthold's `VaultStore` pattern (`decks.json`); no protocol change. Deck
 * policy is client convenience only — it can tighten disclosure but never widen what the Warden's
 * `decideRelease()` allows.
 */
import type { DisclosureMode, EvidenceClaimSpec, Sensitivity } from '@hearthold/core';

export interface Deck {
  name: string;
  spec: EvidenceClaimSpec;
  policy: {
    maxSensitivity: Sensitivity;
    defaultMode: DisclosureMode;
  };
  /** Display order — artefactIds. */
  order?: string[];
  theme?: string;
}
