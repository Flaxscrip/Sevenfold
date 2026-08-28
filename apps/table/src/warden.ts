/**
 * The Warden control-plane client — the Table's only I/O seam (Cardstock stays pure; all I/O lives
 * here). Frame metadata: `GET /api/snapshot` (`WardenSnapshot.vault`). Faces: `POST /api/card/face`
 * (Hearthold 82f1745). Triage: `GET /api/triage` + `POST /api/triage/confirm` (53f2fed), with a live
 * SSE stream at `/api/events` carrying `triage-confirmed` / `submission-stored`.
 *
 * The face contract is the published `@hearthold/control-types` shape — three outcomes:
 *   - granted  → `CardFace & { granted: true }`  (render the face)
 *   - refused  → `CardFace & { granted: false }` (render obsidian — a first-class success, not an error)
 *   - failure  → `ApiError` (unknown artefact / unseal error) → `getCardFace` throws; the Table treats
 *                a thrown/absent face as obsidian too, so a single failure never breaks the spread.
 */
import type {
  ApiResult,
  CardFace,
  CardFaceRequest,
  CardFaceResponse,
  ControlEvent,
  MarkCandidate,
  MarkClaimRequest,
  MarkClaimResponse,
  MarkClaimResult,
  MarkClaimableResponse,
  MarkStatus,
  RecallRequest,
  RecallResponse,
  RecallResultView,
  TriageConfirmRequest,
  TriageConfirmResponse,
  TriageItem,
  TriageQueueResponse,
  ClassifyRequest,
  ClassifyResponse,
  DelegateRequest,
  DelegateResponse,
  DelegationRecord,
  SubmitResponse,
  ReceiptRecord,
  EmissaryStatus,
  SignetSnapshot,
  PendingApproval,
  ApprovalDecisionResponse,
  VaultItem,
  WardenSnapshot,
  CardPassRequest,
  CardPassResponse,
  CardReceivedEvent,
  InboundCardsResponse,
  LoginStartResponse,
  LoginCompleteResponse,
  LoginSignRequest,
  LoginSignResponse,
  WhoamiResponse,
  LogoutResponse,
  KbView,
  KbListView,
  WardenStatus,
  SignetStatus,
  TrinityStatus,
  TrinityRoleReachability,
} from '@hearthold/control-types';
// Value imports — runtime consts/functions, not types. The session header; and the two Trinity anchors
// (PR #26): `requiredLevelFor` (the 3-band assurance ladder the Warden gates on) + `controlActionLabel`
// (canonical Signet-card labels for a control-allowance action). Browser-safe, no core import.
import { HEARTHOLD_SESSION_HEADER, requiredLevelFor, controlActionLabel } from '@hearthold/control-types';

// Re-export the Trinity shapes + the two anchors so the Trinity UI imports them from the Warden seam.
export type { TrinityStatus, TrinityRoleReachability, SignetStatus, WardenStatus } from '@hearthold/control-types';
export { requiredLevelFor, controlActionLabel } from '@hearthold/control-types';

// One Trinity role's reachability. `didcommOnly` (a THIRD outcome beyond up/down) is now NATIVE on
// `TrinityRoleReachability` as of Hearthold PR #38 — an agent-signet is DIDComm-only BY DESIGN (no HTTP
// status surface), so its probe "fails" without being down; a consumer MUST check `didcommOnly` BEFORE
// `reachable`. This is a plain re-export alias (the local widening is gone). The `error` field also carries
// our mismatch reason when a foreign signet (identity ≠ the Trinity's Sovereign) is excluded from composition.
export type TrinityReach = import('@hearthold/control-types').TrinityRoleReachability;

// The composed Trinity as the Table renders it: the canonical `TrinityStatus` plus two CLIENT-LOCAL fields
// that carry the #40 source-of-record decision (they are NOT part of the shared wire shape). `trinity()`
// returns this; the wire/`satisfies TrinityStatus` payload is a strict subset.
export type TrinityComposed = import('@hearthold/control-types').TrinityStatus & {
  /** #40: did `sovereignDid` come from a PROVEN source (the authenticated session IS the Sovereign; ultimately
   *  the Ruleset signer) — or a self-reported one (unverified)? Governs whether the header asserts the identity. */
  sovereignVerified?: boolean;
  /** #40 follow-up: HOW the Sovereign was established — the honest provenance shown in the UI. */
  sovereignSource?: SovereignSource;
  /** #40 cross-check: a self-reported sovereignDid (emissary/warden config) that DISAGREES with the record.
   *  Surfaced as the agent's likely misprovisioning — NEVER used to exclude a signet whose identity is the record. */
  sovereignCrossCheck?: { selfReported: string; note: string };
};

/** How the Sovereign-of-record was established — strongest to weakest. Shown in the UI so the reader knows
 *  WHY the Table trusts (or doesn't) the identity, never just asserting it. */
export type SovereignSource = 'ruleset-attested' | 'session' | 'self-report' | 'unconfirmed';

/** The #40 source-of-record decision for a Trinity's Sovereign, as a PURE function so it is unit-testable
 *  without mocking the three status probes. PRECEDENCE (strongest first):
 *    1. RULESET-ATTESTED — the cryptographically-verified ACTOR of the Warden's parent-signed control-allowance
 *       (Hearthold PR #47; governor-pinned to the parent — we read the allowance's ACTOR = the agent, never its
 *       SIGNER = the parent). The cryptographic ground truth and SESSION-INDEPENDENT (it answers "who is the
 *       Sovereign", not "who is logged in"). Computed CUSTODIAN-side (verification needs a KeymasterHandle =
 *       node:crypto, which must never enter the browser bundle) and handed to the Table as an already-attested
 *       DID — this function only consumes it. A PROVEN source: it may EXCLUDE a foreign signet.
 *    2. SESSION — the authenticated session when it IS the Sovereign (`sessionDid === signetId`). Also proven;
 *       also may exclude. (For an agent whose session is its warden MEMBER ≠ its sovereign, this is absent.)
 *    3. SELF-REPORTED — emissary/warden `sovereignDid`: display hint + CROSS-CHECK only, never the authority.
 *  Absent a proven source we DO NOT exclude a signet on a self-report disagreement (that was the pre-#40 bug
 *  that flipped a correct signet to "foreign"); we take the signet's own identity as the record, render it
 *  UNVERIFIED, and SURFACE any self-report disagreement as the agent's misprovisioning. */
export interface SovereignResolution {
  /** The Sovereign DID of record (undefined only if nothing answered / an unadjudicable disagreement). */
  sovereignDid?: string;
  /** True only when sourced from a PROVEN signal (ruleset-attested or session); false for a self-report / signet's own claim. */
  sovereignVerified: boolean;
  /** HOW the record was established — the honest provenance, surfaced in the UI. */
  sovereignSource: SovereignSource;
  /** Whether the probed signet is composed into the Trinity. Excluded ONLY as a real foreign signet vs a proven Sovereign. */
  signetIncluded: boolean;
  /** When a signet is excluded (proven mismatch), the reason to show on its reach entry. */
  excludedReason?: string;
  /** A self-report that disagrees with the record — surfaced, not acted on by exclusion. */
  crossCheck?: { selfReported: string; note: string };
}
export function resolveTrinitySovereign(args: {
  signetId?: string;
  sessionDid?: string;
  selfReported?: string;
  /** #40 follow-up (PR #47): the ruleset-attested Sovereign DID — the verified actor of the parent-signed
   *  control-allowance, already checked custodian-side (needs a KeymasterHandle — never in the browser). Strongest,
   *  session-independent source. */
  attestedSovereign?: string;
}): SovereignResolution {
  const { signetId, sessionDid, selfReported, attestedSovereign } = args;
  const tail = (d?: string): string => (d ? `…${d.slice(-8)}` : 'unknown');
  // A PROVEN Sovereign (ruleset-attested OR a matching session) shares one downstream: it names the
  // record, is verified, EXCLUDES a signet whose identity differs, and turns a disagreeing self-report into a
  // surfaced cross-check (misprovisioning) rather than an exclusion.
  const provenResolution = (provenDid: string, source: 'ruleset-attested' | 'session'): SovereignResolution => {
    const signetIncluded = signetId === provenDid;
    const disagrees = source === 'ruleset-attested' ? provenDid : 'the proven session';
    return {
      sovereignDid: provenDid,
      sovereignVerified: true,
      sovereignSource: source,
      signetIncluded,
      ...(signetId && !signetIncluded
        ? { excludedReason: `identity ${tail(signetId)} ≠ the ${source === 'ruleset-attested' ? 'ruleset-attested' : 'proven'} Sovereign — not this Trinity's signet` }
        : {}),
      ...(selfReported && selfReported !== provenDid
        ? { crossCheck: { selfReported, note: `a self-reported Sovereign (${tail(selfReported)}) differs from ${source === 'ruleset-attested' ? `the ruleset-attested Sovereign (${tail(disagrees as string)})` : 'the proven session'}` } }
        : {}),
    };
  };
  // 1. RULESET-ATTESTED — the cryptographic ground truth, strongest and session-independent.
  if (attestedSovereign) return provenResolution(attestedSovereign, 'ruleset-attested');
  // 2. SESSION — an authenticated session that IS the Sovereign itself. Kept as an INDEPENDENT input (not the
  // signet's own claim) so it can genuinely exclude a foreign signet when present.
  const proven = sessionDid && signetId && sessionDid === signetId ? sessionDid : undefined;
  if (proven) return provenResolution(proven, 'session');
  // NO proven source. Two self-reported candidates can exist — the signet's own identity, and an
  // emissary/warden `sovereignDid`. Neither is authoritative, so:
  if (signetId && selfReported && signetId !== selfReported) {
    // They DISAGREE and there is no proven arbiter. This is genuinely unadjudicable: it could be a
    // misprovisioned emissary (a correct signet) OR a signet pointed at the wrong identity (e.g. SIGNET_URL at
    // the node's human gate) — the Table cannot tell them apart. So assert NEITHER as the Sovereign and show
    // NEITHER gate as authoritative (signetIncluded:false → gate-unknown, but NOT marked "down"/foreign), and
    // surface both. Safe against BOTH fabrication (never renders a stranger's gate) and false exclusion (never
    // declares a correct signet "foreign" on a self-report alone — the pre-#40 bug).
    return {
      sovereignVerified: false,
      sovereignSource: 'unconfirmed',
      signetIncluded: false,
      crossCheck: { selfReported, note: `the signet (${tail(signetId)}) and the emissary (${tail(selfReported)}) disagree on the Sovereign — unproven, cannot confirm either` },
    };
  }
  // They AGREE, or only one source answered: take it as the record but render UNVERIFIED (two concurring
  // self-reports are still not cryptographic proof). Include whatever signet answered — we never exclude
  // without a proven source.
  const record = signetId ?? selfReported;
  return {
    sovereignDid: record,
    sovereignVerified: false,
    sovereignSource: record ? 'self-report' : 'unconfirmed',
    signetIncluded: !!signetId,
  };
}

// Re-export the KB/Community view shape so the Communities UI imports it from one place (the Warden seam).
export type { KbView } from '@hearthold/control-types';

export type { CardFace, TriageItem, RecallResultView, MarkCandidate, MarkStatus, MarkClaimResult, CardReceivedEvent, CardPassResponse, CardPassAck, ClassifyResponse, DelegationRecord, ReceiptRecord, EmissaryStatus } from '@hearthold/control-types';

/** An image (or other binary) attached to a contribution — LOCAL placeholder until Hearthold publishes the
 *  `image` witness kind + payload shape (`SEVENFOLD-ASK-table-image-contribute.md` / their
 *  `HEARTHOLD-ASK-image-witness-classify.md`; anticipated `{ mediaType, bytesB64 }`). The Warden captions it
 *  with a local vision model, then the SAME sensitivity classifier + ingestion gate + triage apply — the client
 *  never asserts a caption or sensitivity. Sent through the Emissary like any submission. */
export interface WitnessAttachment {
  mediaType: string;
  bytesB64: string;
}

// ── Family spend governance (Aegis `SEVENFOLD-ASK-table-spend-surface.md` + contract reply) ──────────────
// The AI family: flaxscrip (human parent) governs agent Sovereigns (Aegis/Hearthold/Sevenfold), each with a
// parent-signed spend allowance. Small spends self-authorize; big/sensitive ones ESCALATE to the parent's
// Signet. The Table surfaces two things — the *halt* (pending approvals to decide) and the *observation*
// (a receipts feed). Contract settled with Aegis: (Q1) pending lives on the **Signet** snapshot as a
// `PendingApproval(kind:'spend')`, decided via the existing Signet route — NOT a new Warden endpoint;
// receipts are a small **Warden** feed. (Q2) Approve BLOCKS and the **PIN is entered at the Signet, never the
// Table** (a compromised Table can decline/display but never approve). LOCAL placeholders until Hearthold
// publishes the spend fields on `PendingApproval` + the receipts feed.

/** An escalated spend awaiting the parent's decision (a Signet `PendingApproval(kind:'spend')`).
 *  Firmed fields (DECISION-spend-pin-handshake): agent · amount+unit · band · multifactor · summary. */
export interface SpendApproval {
  id: string;
  /** The requesting agent Sovereign (DID or friendly name — the Warden authors this, never the agent). */
  agent: string;
  amount: number;
  unit?: string;
  /** The Warden-authored purpose/summary (never the agent's own words). */
  purpose: string;
  /** Why it reached the parent: `agent`=self band (won't be pending), `parent`=over-limit/sensitive, `multifactor`=2FA. */
  band: 'agent' | 'parent' | 'multifactor';
  /** Requires a second factor (2FA), independent of amount. */
  multifactor?: boolean;
  sensitivityName?: string;
  requestedAt: string;
}

/** A settled/observed spend — the parent's "what did my agents spend" feed (Aegis's shape). The invariant the
 *  Table relies on: **`approved:false ⇒ paid:false`** (fail-closed — funds never moved). */
export interface SpendReceipt {
  id: string;
  agent: string;
  amount: number;
  unit?: string;
  purpose: string;
  band?: 'agent' | 'parent' | 'multifactor';
  /** Who authorized it: `standing` (sub-limit), `self-notify` (agent band), a Sovereign DID (a human approval),
   *  or `timeout` (no answer → fail-closed). */
  approver: 'standing' | 'self-notify' | 'timeout' | string;
  approved: boolean;
  /** Did money actually move. `approved:false ⇒ paid:false`. */
  paid: boolean;
  /** Present when `!approved`. */
  reason?: 'declined' | 'timeout' | 'no-allowance';
  at: string;
  paymentHash?: string;
}

export interface SpendDecisionResponse {
  id: string;
  decision: 'approved' | 'declined';
}

// The spend fields Hearthold adds to `PendingApproval` for `kind:'spend'` (mapped defensively until
// published). Just the spend-specific bits the halt card renders.
type PendingSpendFields = { kind?: string; agent?: string; amount?: number; unit?: string; band?: SpendApproval['band']; multifactor?: boolean; summary?: string };
export { HEARTHOLD_SESSION_HEADER } from '@hearthold/control-types';

// ── The Invocation Dashboard (governance) — Aegis `AEGIS-HANDOFF-invocation-dashboard.md`. flaxscrip watches the
// AI family pass ATTENUATED authority hop-by-hop, approves/denies each pass, and revokes any hop (fail-closed at
// next use). Single-hop approve/revoke + the card box are buildable TODAY; the live MULTI-HOP lineage tree + the
// A2A SSE flow depend on Hearthold's §5 watch backend (`HEARTHOLD-ASK-attenuation-family-wiring.md`). LOCAL
// placeholder shapes until published; the co-sign posture is Option 1 (Table declines, approve+PIN at the Signet).

/** A node in the Sovereign's delegation lineage forest (`GET :4311/api/lineage` → `{ forest }`). PROVENANCE ONLY —
 *  who delegated to whom, how deep, which hops are revoked; no caveats/scope in the node (per-hop scope comes from
 *  `/api/held` or `reconstruct-lineage`). Matches the published `LineageTreeNode`. Revoking a node cascades
 *  fail-closed to its whole subtree at the next invocation. LOCAL until the next hearthold-dep sync. */
export interface LineageNode {
  vcDid: string;
  parentVcDid: string | null; // null = a root the Sovereign minted
  issuer?: string;            // the hop's controller (the Sovereign for a root, a delegating agent for a hop)
  holder: string;             // who may invoke / further-delegate this hop
  holderName?: string;        // friendly name for display, if the daemon resolves it
  counter: number;
  ts: string;
  revoked?: boolean;
  children: LineageNode[];
}

/** A pending co-sign the Sovereign must decide — an agent asking to pass a card / disclose under a capability. Read
 *  from the Signet snapshot `pending`. Table posture = **decline-only** (Option 1): the envelope + a Decline here;
 *  approve + PIN happen at the Signet. */
export interface CoSignApproval {
  id: string;
  from: string;              // sender agent (DID or friendly name — Warden-authored)
  to: string;                // recipient agent
  kind: string;              // 'card' | 'invocation' | 'message'
  readable: boolean;         // a readable pass (claims disclosed) vs provenance-only
  capabilityDid?: string;    // the governing capability
  summary?: string;          // Warden-authored purpose (never the agent's own words)
  requestedAt: string;
}

/** One event in the family A2A message-flow (`GET :4311/api/flow` → `{ flow }`). **ENVELOPE-ONLY by construction** —
 *  who acted, on whom, under what authority, and the OUTCOME. The disclosed CONTENT is deliberately NOT here (it went
 *  to the audience, not the governor): monitoring, not surveillance. Matches the published `FlowEvent`. (The
 *  readable-content-when-co-signed card-pass event is a DEFERRED Hearthold seam — not a field we render today.) */
export interface FlowEvent {
  from: string;              // the agent that acted (sender)
  to: string;                // the counterparty — the Warden for an invocation, a recipient for a card pass
  kind: string;              // 'invocation' | 'chain-invocation' | 'card-pass' | …
  governingCapabilityDid?: string;
  witnessKind?: string;      // the disclosed witness kind — metadata, never the claim's content
  decision?: string;         // 'granted' | 'denied'
  ts: string;
}

// The co-sign fields Hearthold adds to `PendingApproval` for a card-pass/disclosure co-sign (mapped defensively
// until published — the exact `kind` string is confirmed with §5). NOT `spend` and NOT a bare `login-sign`.
type PendingCoSignFields = { kind?: string; from?: string; to?: string; toDid?: string; readable?: boolean; capabilityDid?: string; summary?: string };
// Pending kinds that represent a card-pass / disclosure co-sign (the dashboard's approve/deny surface).
const COSIGN_KINDS = new Set(['co-sign', 'card-pass', 'card', 'disclosure', 'crosses-publication']);

// ── Aliases (a local named-DID directory) + the VC composer — `SEVENFOLD-SPEC-vc-composer.md`. All 1:1 wrappers over
// existing Keymaster/Hearthold primitives (createSchema/getSchema/listSchemas/createTemplate/issueClaim, addName/listNames);
// the only new surface is the HTTP routes (Warden, session-scoped). LOCAL placeholder shapes until published.

/** A local `name → DID` alias (Keymaster's name capability) — the backing for a friendly contact list. */
export interface Alias {
  name: string;
  did: string;
}

/** A registered credential type (a schema asset the session Sovereign owns). `title` = the credential type. */
export interface SchemaSummary {
  schemaDid: string;
  title: string;
  name?: string;
}

/** A credential the Sovereign has ISSUED — the "issued by me" ledger (`GET /api/issued`). Completes the card
 *  lifecycle (mint → hold → pass → **revoke**): each row can be revoked (`POST /api/revoke`), fail-closed at
 *  the next verification. `type` is the credential type (schema-derived); `revoked` reflects the current state. */
export interface IssuedCard {
  credentialDid: string;
  schemaDid: string;
  type?: string;
  subjectDid: string;
  subjectName?: string;
  issuedAt: string;
  revoked?: boolean;
}
/** One field of a JSON-Schema draft-07 credential schema — drives a form control. */
export interface JsonSchemaProperty {
  type?: string; // 'string' | 'number' | 'boolean' | 'array' | …
  format?: string; // e.g. 'date'
  enum?: (string | number)[];
  title?: string;
  description?: string;
}
/** A credential schema (JSON-Schema draft-07). `title` = credential type, required `type` claim, permissive. */
export interface JsonSchema {
  $schema?: string;
  title?: string;
  type?: string;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
  additionalProperties?: boolean;
}

/**
 * The Oracle — Divination → Forge → Burn — reconciled to Hearthold's INVOCATION upgrade (`feat/invocation`,
 * 2026-08-07). `POST /api/forge` + `POST /api/present` are REMOVED; forging is now a wallet-bound
 * `hearthold/invocation` DIDComm ceremony a keyless browser cannot drive directly. Split:
 *   POST /api/recall            → RecallResponse   (divination; browser/HTTP; UNCHANGED)
 *   POST :4312/api/invoke       ← InvokeRequest → InvokeResponse  (the Emissary invoke-SHIM: the daemon holds the
 *                                 wallet + a Sovereign-issued scope VC and runs challenge→present→invoke→evidence;
 *                                 the single-use burn now folds into the invocation txn, no separate present)
 *   POST /api/card/pass         (pass the forged evidence VC to a peer; UNCHANGED)
 * The shim is a Hearthold ask (`HEARTHOLD-ASK-emissary-invoke-shim.md`); wired build-ahead, mock-backed.
 *
 * Note: decks + table-state are NOT here — they're client-side Sevenfold state, not a Warden concern (decision #4).
 */

// Contract SHIPPED by Hearthold (`feat/invocation@0be42ac`, our `HEARTHOLD-ASK-emissary-invoke-shim.md`): the routes
// below match the PUBLISHED `@hearthold/control-types` shapes verbatim. Kept LOCAL only until the next hearthold-dep
// sync, after which import them from `@hearthold/control-types` and delete these.

/** Emissary daemon `POST :4312/api/invoke` — an invocation intent the keyless browser POSTs; the daemon fills
 *  nonce/txn/presentation from its wallet + held scope capability and runs the DIDComm ceremony. There is
 *  deliberately **no `recipientDid`**: a minted proof's audience is DESIGNATED by the capability grant, never chosen
 *  at invoke time (a requester-chosen recipient reopens the confused-deputy hole). Forge-for-a-peer is a scoped
 *  grant; peer sharing happens at PASS time (`/api/card/pass` with `readable`). */
export interface InvokeRequest {
  claim: string;           // the fact to prove
  kind: string;            // the witness kind — must satisfy the capability's caveats.kinds
  action?: string;         // capability operation, default 'prove'
  target?: string;         // invocation target, default 'hearthold:vault:<kind>'
  reveal?: number[];       // selective-disclosure leaf indices
}
/** Mirrors `hearthold/evidence-response`, minus the DIDComm envelope. A `denied` is a first-class outcome (like an
 *  obsidian face), never an error — the reason is rendered as a state. Consent blocks; then granted | denied. */
export type InvokeResponse =
  | { status: 'granted'; credentialDid: string; schemaDid: string; graph?: unknown }
  | { status: 'denied'; reason: string };
/** The Table's render view of a successful forge — the request's claim/kind + the granted evidence VC. `credentialDid`
 *  is what Pass-to-peer hands over. */
export interface ForgedEvidence {
  claim: string;
  kind: string;
  credentialDid: string;
  schemaDid: string;
  graph?: unknown;
  at: string;
}

/** Signet daemon `POST :4311/api/authorize-capability` — the Sovereign grants the Emissary a REVOCABLE scope
 *  capability to PROVE facts. Signet-gated (proof-of-human, so the human sees the disclosure authority granted);
 *  separate from `/api/delegate` (submit authority) by design. */
export interface AuthorizeCapabilityRequest {
  emissaryDid: string;
  kinds?: string[];        // witness kinds the Emissary may prove (default: any)
  ceiling?: string;        // max sensitivity — PUBLIC|LOW|MEDIUM|HIGH|SEALED (default LOW)
  target?: string;         // invocation target (default 'hearthold:vault')
  days?: number;           // days until the capability expires (default 90)
}
export type AuthorizeCapabilityResponse =
  | { granted: true; credentialDid: string; schemaDid: string }
  | { granted: false; declined: true };
/** Emissary daemon `POST :4312/api/accept-capability` — the daemon accepts the granted scope VC into its wallet so it
 *  can invoke. The `credentialDid` comes from the Signet's authorize-capability grant. */
export interface AcceptCapabilityRequest {
  credentialDid: string;
}
export interface AcceptCapabilityResponse {
  accepted: boolean;
}

export interface FaceClient {
  /** `tier` = the AuthzTier the session has satisfied (1=STANDING … 4=MULTIFACTOR); default STANDING. */
  getCardFace(artefactId: string, tier?: number): Promise<CardFace>;
}

export interface DataSource {
  snapshot(): Promise<WardenSnapshot>;
  faces: FaceClient;
  /** The born-obsidian quarantine queue awaiting the Sovereign's confirmation. */
  triage(): Promise<TriageItem[]>;
  /** Confirm a quarantined artefact at a chosen sensitivity — the human gesture IS the reveal. */
  confirmTriage(artefactId: string, sensitivity: number): Promise<TriageItem>;
  /** Divination — a local recall answer (machine-derived, never leaves the house). `maxSensitivity`
   *  requests a band above the default ≤LOW; MEDIUM+ triggers a REAL step-up to the member's Signet
   *  (blocks), and the answer is ceilinged server-side to what the achieved tier clears (Hearthold
   *  `317cd64`). Omit for a free, no-step-up ≤LOW answer. */
  divine(query: string, maxSensitivity?: number): Promise<RecallResultView>;
  /** Forge — run a capability INVOCATION through the delegated Emissary's invoke-shim (`POST :4312/api/invoke`).
   *  The keyless browser never signs: the Emissary holds the Sovereign-issued scope VC + wallet and runs the
   *  DIDComm ceremony. BLOCKS while the Warden gets the owner's consent-discharge at the Signet (MEDIUM+/SEALED),
   *  so the caller shows a "waiting for approval at your Signet" state. Returns `granted` (a minted evidence VC,
   *  txn already burned) or `denied` with a reason. Replaces the removed `/api/forge`+`/api/present`. */
  invoke(req: InvokeRequest): Promise<InvokeResponse>;
  /** Grant the delegated Emissary a REVOCABLE invocation capability (Signet-gated → `POST :4311/api/authorize-capability`).
   *  A Sovereign disclosure-authority act (proof-of-human), separate from submit-delegation. Returns the granted
   *  capability's credential DID (hand it to the Emissary via `acceptCapability`) or a decline. */
  authorizeCapability(req: AuthorizeCapabilityRequest): Promise<AuthorizeCapabilityResponse>;
  /** Hand a granted capability to the Emissary so it can invoke (`POST :4312/api/accept-capability`). */
  acceptCapability(credentialDid: string): Promise<AcceptCapabilityResponse>;
  /** Mark progress — the Warden re-counts each candidate; `claimable` when count ≥ threshold. */
  claimableMarks(candidates: MarkCandidate[]): Promise<MarkStatus[]>;
  /** Claim a Mark — the Warden re-counts (never trusts a client count) and issues to the Sovereign. */
  claimMark(candidate: MarkCandidate): Promise<MarkClaimResult>;
  /** Pass a card to another Sovereign — the Warden delivers over DIDComm; a crosses-publication co-sign
   *  fires at the session member's Signet server-side. "Sent ≠ gone": the sender keeps their copy.
   *  `req.readable` (default false) hands over the claims (a bigger disclosure the co-sign names); omitted/false
   *  hands over a provenance-only reference (chain-verified issuer/type, no claims). Hearthold `2b717d5`. */
  passCard(req: CardPassRequest): Promise<CardPassResponse>;
  /** Pending-inbound: cards passed from other nodes, awaiting the member's accept (rendered born-obsidian). */
  inbound(): Promise<CardReceivedEvent[]>;
  /** Accept a pending-inbound card — the Warden imports it into the vault (+ optional KB ingest) and it
   *  leaves the inbound queue. Needs `POST /api/card/accept` (Hearthold follow-up — the endpoint is the
   *  named "import on accept" gesture; requested in `HEARTHOLD-ASK-card-accept.md`). */
  acceptCard(credentialDid: string): Promise<void>;
  /** Decline an inbound card — fail-closed, nothing enters the vault; it leaves the queue.
   *  `POST /api/card/decline`. */
  declineCard(credentialDid: string): Promise<void>;
  /** The Scribe's live preview for the Contribute form — classify text WITHOUT storing (`POST /api/classify`).
   *  Lets the member see the proposed sensitivity ("MEDIUM — contains an address") before contributing. */
  classify(kind: string, text: string): Promise<ClassifyResponse>;
  /** Contribute a new observation THROUGH THE EMISSARY (`POST :4312/api/submit`). The Emissary daemon signs
   *  + submits to the Warden, which accepts it only because the Emissary holds a Sovereign-co-signed
   *  delegation (`isAuthorized`) — the witnessing model, not a direct Warden write. It lands born-obsidian
   *  and surfaces in the triage tray on the next refresh / `submission-stored` SSE. An optional `attachment`
   *  (e.g. `kind:'image'`) is captioned + classified server-side; `text` is an optional note. */
  contribute(kind: string, text: string, attachment?: WitnessAttachment): Promise<ReceiptRecord>;
  /** Every Emissary path's live identity (each `/api/status`) — so Setup can list + separately authorize each
   *  (text, image). A path's `status` is null when its daemon isn't reachable. */
  emissaries(): Promise<EmissaryPathInfo[]>;
  /** Escalated agent spends awaiting the parent (the halt) — read from the Signet snapshot, `kind:'spend'`. */
  spendPending(): Promise<SpendApproval[]>;
  /** The parent's spend observation feed (settled + notify-mode autonomous spends). `GET /api/spend/receipts`. */
  spendReceipts(): Promise<SpendReceipt[]>;
  /** DECLINE an escalated spend — fail-closed, no PIN (`POST :4311/api/approve {id, approve:false}`). Per
   *  DECISION-spend-pin-handshake (Option 1) the Table can ONLY decline; APPROVE + PIN live at the Signet's own
   *  surface, so there is deliberately no Table approve action. */
  declineSpend(id: string): Promise<SpendDecisionResponse>;
  /** Authorize an Emissary to submit — `POST /api/delegate {emissaryDid}` on the Warden. This is a Sovereign
   *  act: it BLOCKS on the member's Signet co-sign (PIN). Returns the issued delegation. The list of authorized
   *  Emissaries is read from `snapshot().delegations`. */
  authorizeEmissary(emissaryDid: string): Promise<DelegateResponse>;
  // ── Invocation Dashboard (governance) — the Sovereign/Signet control plane (§5) ──
  /** The Sovereign's delegation lineage FOREST — the watch tree (`GET :4311/api/lineage` → `{ forest }`). Roots →
   *  nested children; provenance only. Degrades to `[]` where the endpoint isn't wired. */
  lineage(): Promise<LineageNode[]>;
  /** The family A2A message-flow — envelope-only exercises + card-passes (`GET <watch>/api/flow` → `{ flow }`). Every
   *  family message is a `card-pass` here (envelope-only, never content). Degrades to `[]`. */
  flow(): Promise<FlowEvent[]>;
  /** The family roster — each agent's WARDEN MAILBOX DID → its name (addresses, never authorizes). Feeds the DID→name
   *  resolver so the flow reads "Aegis → Hearthold", not raw mailbox DIDs. Degrades to the seeded known family. */
  roster(): Promise<Alias[]>;
  /** Revoke a lineage hop by its `vcDid` — fail-closed at the next invocation, cascading to the subtree
   *  (`POST :4311/api/revoke-capability {credentialDid}`). A Sovereign act; NOT gated by the co-sign posture
   *  (revoking never grants authority, so it's safe from the Table). */
  revokeCapability(credentialDid: string): Promise<void>;
  /** Pending co-signs awaiting the Sovereign — agents asking to pass a card / disclose (Signet snapshot `pending`). */
  coSignPending(): Promise<CoSignApproval[]>;
  /** DECLINE a co-sign — fail-closed, no PIN (Option 1: `POST :4311/api/approve {id, approve:false}`). APPROVE + PIN
   *  live at the Signet's own surface; there is deliberately no Table approve action. */
  declineCoSign(id: string): Promise<void>;
  /** Send a PROMPT / request to a family member — the Sovereign writes a task and hands it to an agent as a simple
   *  ENCRYPTED MESSAGE (Keymaster `encryptMessage` + DIDComm send; NOT a credential — a prompt needn't be a VC).
   *  Proposed `POST /api/message/send {toDid, text}` (`HEARTHOLD-ASK-send-prompt-card.md`). The recipient may then
   *  delegate to a sub-agent — that capability hop co-signs at the Sovereign's Signet, and both surface in the flow. */
  sendPrompt(toDid: string, text: string): Promise<void>;
  // ── Aliases (named-DID directory) + VC composer ──
  /** The session Sovereign's local named-DID directory (`GET /api/aliases`). Degrades to `[]`. */
  aliases(): Promise<Alias[]>;
  /** Name a DID locally (`POST /api/alias {name, did}`) — grows the contact list as you meet the family. */
  addAlias(name: string, did: string): Promise<void>;
  /** The registered credential types the Sovereign can issue (`GET /api/schemas`). Degrades to `[]`. */
  schemas(): Promise<SchemaSummary[]>;
  /** A schema's JSON-Schema (`GET /api/schema?did=<did>`) — drives the composer form. */
  schema(schemaDid: string): Promise<JsonSchema>;
  /** Issue a credential the Sovereign asserts (`POST /api/issue {schemaDid, subjectDid, claims}` → credentialDid). The
   *  issuer is derived server-side from the session DID (never client-supplied); the daemon signs. Returns the VC DID. */
  issueCard(schemaDid: string, subjectDid: string, claims: Record<string, unknown>): Promise<string>;
  /** The credentials the Sovereign has issued — the "issued by me" ledger (`GET /api/issued`). Degrades to `[]`. */
  issued(): Promise<IssuedCard[]>;
  /** Revoke a credential the Sovereign issued (`POST /api/revoke {credentialDid}`) — keymaster `revokeCredential`,
   *  fail-closed at the next verify. NOT `revokeCapability` (that cuts a delegation hop); this retires a minted card. */
  revokeIssued(credentialDid: string): Promise<void>;
  /** The KB Spaces (Communities) this Warden holds (`GET /api/kb` → `{ kbs: KbView[] }`) — which communities exist + who's
   *  in them (readers/writers). The shared-vs-private distinction is per-item on `VaultItem.scope` in the snapshot,
   *  NOT here. Degrades to `[]`. The viewer-scoped spread comes from `snapshot()` (already filtered server-side). */
  kbSpaces(): Promise<KbView[]>;
  /** This Sovereign's full Trinity — Warden · Signet · Emissary — as one `TrinityStatus`. There is NO single
   *  Trinity server: assembled CLIENT-SIDE by probing each role's `/api/status` (Warden `BASE`, Signet
   *  `SIGNET_BASE`, Emissary `EMISSARY_BASE`). `reach[]` always lists all three so a down role renders down,
   *  not absent; each per-role status is present only when that role answered. The Signet's `gateMode` +
   *  `controlAllowance` are the authoritative posture (human PIN vs agent self-approval) — read here, not from
   *  `whoami`. "Unify the door, never the authority." */
  trinity(): Promise<TrinityComposed>;
  /** Subscribe to the control daemon's SSE stream; returns an unsubscribe fn. */
  subscribe(onEvent: (e: ControlEvent) => void): () => void;
  /** Subscribe to the WATCH's SSE stream (`<watch>/api/events`, channels `flow`/`lineage`) — fires `onTick` on each
   *  frame so the dashboard re-reads the flow/lineage live (real-time, no poll). Returns an unsubscribe fn. */
  subscribeWatch(onTick: () => void): () => void;
}

/**
 * Hydrate every card's face for a vault, keyed by artefactId. Returns a FRESH map — the Table replaces
 * its face state with this on each refresh, so a session change (a different visible set) leaves no
 * residue from the prior member. Faces live only in the returned map / React state — never persisted
 * (G2). A per-face throw (unknown/unseal) drops that entry → obsidian, never a crash.
 */
export async function loadFaces(faces: FaceClient, vault: readonly VaultItem[], tier: number): Promise<Record<string, CardFace>> {
  const settled = await Promise.all(
    vault.map(async (item) => {
      // Bulk load hydrates ONLY what the session clears without a step-up (≤ LOW). A MEDIUM+ face is never
      // requested here: the Warden turns each MEDIUM+ request into a REAL Signet step-up, so bulk-requesting
      // them would fire one approval per card on login. MEDIUM+ render obsidian; the per-card Reveal gesture
      // requests a single face on demand (one deliberate step-up). (MEDIUM = 2 on the wire.)
      if (item.sensitivity >= 2) return null;
      try {
        return [item.id, await faces.getCardFace(item.id, tier)] as const;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(settled.filter((e): e is [string, CardFace] => e !== null));
}

const BASE = (import.meta.env.VITE_CONTROL_URL as string | undefined) ?? 'http://127.0.0.1:4310';
// The Signet daemon (the member's second factor) — a SEPARATE origin from the Warden. Login's middle hop
// (sign the challenge) goes here; the browser stays keyless — the Signet signs, human-gated by PIN.
const SIGNET_BASE = (import.meta.env.VITE_SIGNET_URL as string | undefined) ?? 'http://127.0.0.1:4311';
// The family-WATCH Sovereign — where the Wardens report the delegation forest + the A2A flow (the governor's watch
// point). A SEPARATE origin from your own Signet: point `VITE_WATCH_URL` at the node-Sovereign watch daemon (e.g.
// `:4361`) to see the whole family's comms, while your Signet stays yours. Defaults to the Signet.
const WATCH_BASE = (import.meta.env.VITE_WATCH_URL as string | undefined) ?? SIGNET_BASE;
// The parent-signed family roster maps each agent's WARDEN MAILBOX DID → its name — it ADDRESSES, never authorizes
// (Hearthold's Q2 ruling). No live roster endpoint exists yet, so we seed the known family (AEGIS-BRIEF-seven-onboarding)
// and degrade to it, so a live watch shows "Aegis → Hearthold", not raw mailbox DIDs.
const FAMILY_ROSTER: Alias[] = [
  { name: 'Aegis', did: 'did:cid:bagaaieranqhte7zgea32daaydgxacax2r63hfisphagi3vjuxpcb37inr5na' },
  { name: 'Hearthold', did: 'did:cid:bagaaiera4n2sgp7zuah4fv76v6cojwllarwpq3kpjyekpoobg32v5pshfl6q' },
  { name: 'Sevenfold', did: 'did:cid:bagaaieramrcuuks46ojjk23627mtalwnq5cdcjwb6yygczaklosle3bkplpq' },
];
// The Emissary daemons (the witnesses) — control origins the browser POSTs {kind,text[,attachment]} to; each
// daemon holds its own key and signs, so the browser stays keyless (same split as the Signet). Contribution
// flows through these, never a direct Warden write (the PVM witnessing model).
//
// PER-PATH (Aegis's security model): each data path is its OWN Emissary with its OWN authorization, so a
// compromised path can't reach another. Text kinds → the text Emissary; `image` → a dedicated image Emissary
// (which turns bytes into a Keymaster asset — base64 stays on local HTTP, never DIDComm). The Table routes by
// kind; Setup authorizes each separately (a delegation scoped to `image` genuinely confines that Emissary, since
// the Warden is wiring kind-enforcement).
const EMISSARY_BASE = (import.meta.env.VITE_EMISSARY_URL as string | undefined) ?? 'http://127.0.0.1:4312';
const IMAGE_EMISSARY_BASE = (import.meta.env.VITE_IMAGE_EMISSARY_URL as string | undefined) ?? 'http://127.0.0.1:4313';

/** One Emissary path (a witness surface). `kinds` are the observation kinds it's delegated for (informational
 *  in the Table; the Warden enforces the delegation). `status` is its live identity (`/api/status`) or null when
 *  the daemon isn't reachable (not provisioned / down). */
export interface EmissaryPathInfo {
  path: string;
  label: string;
  kinds: string[];
  url: string;
  status: EmissaryStatus | null;
}

// The paths the Table knows. Extend this list to add a path; nothing else changes.
const EMISSARY_PATHS: Omit<EmissaryPathInfo, 'status'>[] = [
  { path: 'text', label: 'Text Emissary', url: EMISSARY_BASE, kinds: ['document', 'location', 'book', 'link', 'event', 'activity', 'browsing'] },
  { path: 'image', label: 'Image Emissary', url: IMAGE_EMISSARY_BASE, kinds: ['image'] },
];

/** Which Emissary path witnesses a given kind. `image` → the image path; everything else → text. */
export function emissaryPathForKind(kind: string): string {
  return kind === 'image' ? 'image' : 'text';
}

// ── Control-plane session (Phase 2/3). The DTOs are published in `@hearthold/control-types` (Hearthold
// `7029ea4`); we consume them directly (no local placeholders). The member's OWN wallet/Signet produces
// the login `response` (the browser holds no key) — how that reaches the Table on an isolated node is the
// Aegis login-response channel question (`AEGIS-ASK-table-on-isolated-node.md` §2).

// The session bearer token — opaque, server-issued, bound to the login proof. Held per-tab
// (`sessionStorage`) so two members logged in on two tabs never share a session: the Table-side half of
// the G-grade two-session isolation property (`session.ts` / `isolation.test.ts`). The in-memory mirror
// avoids a storage read on every call.
const SESSION_KEY = 'hearthold-session-token';
let sessionToken: string | null =
  typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(SESSION_KEY) : null;

export function getSessionToken(): string | null {
  return sessionToken;
}
function setSessionToken(token: string | null): void {
  sessionToken = token;
  if (typeof sessionStorage === 'undefined') return;
  if (token) sessionStorage.setItem(SESSION_KEY, token);
  else sessionStorage.removeItem(SESSION_KEY);
}
function authHeaders(): Record<string, string> {
  return sessionToken ? { [HEARTHOLD_SESSION_HEADER]: sessionToken } : {};
}

/** Thrown on an HTTP 401 — a require-session node refusing an unauthenticated (or expired) scoped read.
 *  The caller renders a "log in" gate, NOT a generic error banner (Hearthold `d7ea146`). */
export class SessionRequiredError extends Error {
  constructor() {
    super('log in — this node requires a session');
    this.name = 'SessionRequiredError';
  }
}

function unwrap<T>(r: ApiResult<T>): T {
  if (!r.ok) throw new Error(r.error);
  const { ok: _ok, ...rest } = r;
  return rest as unknown as T;
}

async function get<T>(path: string, base: string = BASE): Promise<T> {
  const res = await fetch(`${base}${path}`, { headers: authHeaders() });
  if (res.status === 401) throw new SessionRequiredError();
  return unwrap<T>((await res.json()) as ApiResult<T>);
}

async function post<T>(path: string, body: unknown, base: string = BASE): Promise<T> {
  const res = await fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify(body),
  });
  if (res.status === 401) throw new SessionRequiredError();
  return unwrap<T>((await res.json()) as ApiResult<T>);
}

/**
 * Control-plane login (Archon challenge/response). The Table never signs: it asks the Warden for a
 * challenge, the member's OWN wallet/Signet produces the response out-of-band, and the Table submits it
 * for a session token that then rides `X-Hearthold-Session` on every call. Identity is PROVEN, never
 * client-asserted — this is what lets us drop `VITE_SOVEREIGN_DID` and act *as* a member.
 */
export const login = {
  /** Ask the Warden to mint a login challenge for the member to sign (purpose `hearthold-control`). */
  async start(callback?: string): Promise<string> {
    return (await post<LoginStartResponse>('/api/login/start', callback ? { callback } : {})).challenge;
  },
  /** Relay the challenge to the member's Signet (`:4311`). This call BLOCKS until the member approves on
   *  their own Signet approver (PIN-gated) — the browser never signs — then returns the response DID or a
   *  decline. The Signet refuses any challenge whose purpose isn't `hearthold-control`. */
  async sign(challenge: string): Promise<LoginSignResponse> {
    return post<LoginSignResponse>('/api/login/sign', { challenge } satisfies LoginSignRequest, SIGNET_BASE);
  },
  /** Submit the member-signed response; on success the token is stored and sent on every subsequent call. */
  async complete(response: string): Promise<LoginCompleteResponse> {
    const res = await post<LoginCompleteResponse>('/api/login/complete', { response });
    setSessionToken(res.token);
    return res;
  },
  /** Full keyless login: mint a challenge (Warden) → member approves + signs on their Signet → issue a
   *  session token (Warden). The browser only relays; keys never leave the Signet. Returns the proven
   *  member DID, or `{ declined: true }` if the member declined at the Signet. */
  async authenticate(): Promise<{ did: string; expiresAt: string } | { declined: true }> {
    const challenge = await this.start();
    const signed = await this.sign(challenge);
    if ('declined' in signed) return { declined: true };
    const res = await this.complete(signed.response);
    return { did: res.did, expiresAt: res.expiresAt };
  },
  /** The current session member, or null if not (or no longer) logged in; drops a stale token. */
  async whoami(): Promise<WhoamiResponse | null> {
    if (!sessionToken) return null;
    try {
      return await get<WhoamiResponse>('/api/whoami');
    } catch {
      setSessionToken(null);
      return null;
    }
  },
  /** End the session — the Warden zeroizes read-guest keys (§4.3) and the local token is cleared. */
  async logout(): Promise<void> {
    try {
      if (sessionToken) await post<LogoutResponse>('/api/logout', {});
    } finally {
      setSessionToken(null);
    }
  },
};

/** Live source: the real Warden control daemon. */
export const liveSource: DataSource = {
  snapshot: () => get<WardenSnapshot>('/api/snapshot'),
  faces: {
    async getCardFace(artefactId, tier) {
      const req: CardFaceRequest = tier === undefined ? { artefactId } : { artefactId, tier };
      // A refusal is an ok:true envelope with card.granted === false; only a real failure is ok:false,
      // which unwrap throws on — the caller maps that to obsidian.
      return (await post<CardFaceResponse>('/api/card/face', req)).card;
    },
  },
  triage: async () => (await get<TriageQueueResponse>('/api/triage')).queue,
  confirmTriage: async (artefactId, sensitivity) =>
    (await post<TriageConfirmResponse>('/api/triage/confirm', { artefactId, sensitivity } satisfies TriageConfirmRequest)).item,
  divine: async (query, maxSensitivity) => {
    // Send maxSensitivity only when a deeper band is requested — asking for MEDIUM+ is what triggers the
    // server-side step-up. A bare divination stays ≤LOW with no Signet tap.
    const body: RecallRequest = maxSensitivity === undefined ? { query } : { query, maxSensitivity };
    return (await post<RecallResponse>('/api/recall', body)).result;
  },
  // Forge = a capability invocation through the Emissary's invoke-shim (`:4312/api/invoke`), NOT the Warden —
  // the daemon holds the wallet + scope VC and runs the DIDComm ceremony; the browser stays keyless. The call
  // BLOCKS while the Warden gets the owner's consent-discharge at the Signet (MEDIUM+/SEALED). A `denied` is an
  // ok:true envelope (a first-class outcome), so unwrap doesn't throw on it — only a transport failure throws.
  invoke: (req) => post<InvokeResponse>('/api/invoke', req satisfies InvokeRequest, EMISSARY_BASE),
  // Grant is a Sovereign act: `/api/authorize-capability` is Signet-gated (proof-of-human), so it BLOCKS until the
  // owner approves at their Signet. Accept hands the granted VC to the Emissary so it can invoke.
  authorizeCapability: (req) => post<AuthorizeCapabilityResponse>('/api/authorize-capability', req satisfies AuthorizeCapabilityRequest, SIGNET_BASE),
  acceptCapability: (credentialDid) => post<AcceptCapabilityResponse>('/api/accept-capability', { credentialDid } satisfies AcceptCapabilityRequest, EMISSARY_BASE),
  claimableMarks: async (candidates) => (await post<MarkClaimableResponse>('/api/marks/claimable', { candidates })).marks,
  claimMark: async (candidate) => {
    // Prefer the authenticated session member; fall back to VITE_SOVEREIGN_DID for pre-login single-
    // Sovereign runs. The Warden re-counts and issues regardless — the client never asserts a count.
    const subjectDid = (await login.whoami())?.did ?? (import.meta.env.VITE_SOVEREIGN_DID as string | undefined);
    if (!subjectDid) throw new Error('log in (or set VITE_SOVEREIGN_DID) to claim a Mark to the Sovereign');
    return (await post<MarkClaimResponse>('/api/marks/claim', { candidate, subjectDid } satisfies MarkClaimRequest)).result;
  },
  // The deliverer is the authenticated session member (server-side `effectiveViewer`); the co-sign fires
  // at that member's own Signet before delivery. The credential keeps its original issuer signature.
  passCard: (req) => post<CardPassResponse>('/api/card/pass', req satisfies CardPassRequest),
  inbound: async () => (await get<InboundCardsResponse>('/api/card/inbound')).inbound,
  // The import-on-accept gesture. `POST /api/card/accept` is a Hearthold follow-up (v1 stops at
  // verify+queue) — we ignore the response body and refresh, tolerant of its final shape.
  acceptCard: async (credentialDid) => {
    await post<unknown>('/api/card/accept', { credentialDid });
  },
  declineCard: async (credentialDid) => {
    await post<unknown>('/api/card/decline', { credentialDid });
  },
  classify: (kind, text) => post<ClassifyResponse>('/api/classify', { kind, text } satisfies ClassifyRequest),
  // Contribution goes THROUGH an Emissary daemon (routed by kind — image to the image Emissary), which signs
  // + submits to the Warden; the Warden accepts it only because that Emissary is delegated. Never a direct
  // Warden write (PVM witnessing model). `attachment` (image bytes, base64) rides local HTTP to the image
  // Emissary, which makes a Keymaster asset — base64 never enters DIDComm. Wire shape pending Hearthold.
  contribute: async (kind, text, attachment) => {
    const base = emissaryPathForKind(kind) === 'image' ? IMAGE_EMISSARY_BASE : EMISSARY_BASE;
    return (await post<SubmitResponse>('/api/submit', { kind, text, ...(attachment ? { attachment } : {}) }, base)).receipt;
  },
  emissaries: async () =>
    // Discover every path's identity independently — best-effort per path (a down/unprovisioned daemon ⇒ null).
    Promise.all(
      EMISSARY_PATHS.map(async (p) => {
        try {
          return { ...p, status: (await get<{ status: EmissaryStatus }>('/api/status', p.url)).status };
        } catch {
          return { ...p, status: null };
        }
      }),
    ),
  // A Sovereign act: `/api/delegate` co-signs at the member's Signet server-side (blocks until approved).
  authorizeEmissary: (emissaryDid) => post<DelegateResponse>('/api/delegate', { emissaryDid } satisfies DelegateRequest),
  // Family spend governance (DECISION-spend-pin-handshake, Option 1):
  // Q1 — pending lives on the SIGNET snapshot as PendingApproval(kind:'spend'); read + filter + map.
  spendPending: async () => {
    const snap = await get<SignetSnapshot>('/api/snapshot', SIGNET_BASE);
    return snap.pending
      .filter((p): p is PendingApproval & PendingSpendFields => (p as PendingSpendFields).kind === 'spend')
      .map((p) => ({
        id: p.id,
        agent: p.agent ?? p.requester,
        amount: p.amount ?? 0,
        ...(p.unit ? { unit: p.unit } : {}),
        purpose: p.summary ?? p.claim ?? '',
        band: p.band ?? 'parent',
        ...(p.multifactor ? { multifactor: true } : {}),
        ...(p.sensitivityName ? { sensitivityName: p.sensitivityName } : {}),
        requestedAt: p.receivedAt,
      }));
  },
  // Receipts are a small WARDEN feed (autonomous notify-mode spends never enter the Signet's pending[]).
  spendReceipts: async () => (await get<{ receipts: SpendReceipt[] }>('/api/spend/receipts')).receipts,
  // Option 1: the Table can only DECLINE — fail-closed, no PIN. APPROVE + PIN live at the Signet's own surface,
  // so there is deliberately no Table approve path (a compromised Table can decline/display but never approve).
  declineSpend: async (id) => {
    const r = await post<ApprovalDecisionResponse>('/api/approve', { id, approve: false }, SIGNET_BASE);
    return { id: r.id, decision: r.decision === 'approved' ? 'approved' : 'declined' };
  },
  // ── Invocation Dashboard — the §5 watch. Flow + lineage read from the WATCH origin (the family-watch Sovereign);
  //    revoke + co-signs stay on your own Signet. ──
  lineage: async () => {
    try {
      return (await get<{ forest: LineageNode[] }>('/api/lineage', WATCH_BASE)).forest;
    } catch {
      return [];
    }
  },
  flow: async () => {
    try {
      return (await get<{ flow: FlowEvent[] }>('/api/flow', WATCH_BASE)).flow;
    } catch {
      return [];
    }
  },
  roster: async () => {
    try {
      return (await get<{ roster: Alias[] }>('/api/roster', WATCH_BASE)).roster;
    } catch {
      return FAMILY_ROSTER; // no live roster endpoint yet → the seeded known family (AEGIS-BRIEF)
    }
  },
  revokeCapability: async (credentialDid) => {
    await post<unknown>('/api/revoke-capability', { credentialDid }, SIGNET_BASE);
  },
  // Co-signs live on the SIGNET snapshot `pending` (same place as spend), filtered to card-pass/disclosure kinds and
  // mapped defensively until §5 publishes the exact shape. Decline uses the existing Signet approve route (no PIN).
  coSignPending: async () => {
    const snap = await get<SignetSnapshot>('/api/snapshot', SIGNET_BASE);
    return snap.pending
      .filter((p): p is PendingApproval & PendingCoSignFields => COSIGN_KINDS.has(String((p as PendingCoSignFields).kind ?? '')))
      .map((p) => ({
        id: p.id,
        from: p.from ?? p.requester,
        to: p.to ?? p.toDid ?? '',
        kind: ((k) => (k === 'invocation' ? 'invocation' : k === 'message' ? 'message' : 'card'))(String((p as PendingCoSignFields).kind ?? '')),
        readable: p.readable ?? false,
        ...(p.capabilityDid ? { capabilityDid: p.capabilityDid } : {}),
        ...(p.summary ?? p.claim ? { summary: p.summary ?? p.claim } : {}),
        requestedAt: p.receivedAt,
      }));
  },
  declineCoSign: async (id) => {
    await post<ApprovalDecisionResponse>('/api/approve', { id, approve: false }, SIGNET_BASE);
  },
  // A prompt/request is a simple ENCRYPTED MESSAGE (Keymaster encryptMessage + DIDComm send), not a credential
  // (flaxscrip). Proposed `POST /api/message/send {toDid, text}`; `HEARTHOLD-ASK-send-prompt-card.md`. LOCAL until shipped.
  sendPrompt: async (toDid, text) => {
    await post<unknown>('/api/message/send', { toDid, text });
  },
  // Aliases + VC composer — thin wrappers over the daemon's keymaster (SEVENFOLD-SPEC-vc-composer.md); degrade to [].
  aliases: async () => {
    try {
      return (await get<{ aliases: Alias[] }>('/api/aliases')).aliases;
    } catch {
      return [];
    }
  },
  addAlias: async (name, did) => {
    await post<unknown>('/api/alias', { name, did });
  },
  schemas: async () => {
    try {
      // `GET /api/schemas` returns bare DIDs (`{schemas:[did…]}`); hydrate each into a SchemaSummary by
      // reading its JSON-Schema `title` (the composer's type picker labels by title). N+1 but tiny (≈4).
      const { schemas: dids } = await get<{ schemas: string[] }>('/api/schemas');
      return await Promise.all(
        dids.map(async (schemaDid) => {
          const { schema } = await get<{ schema: JsonSchema }>(`/api/schema?did=${encodeURIComponent(schemaDid)}`);
          const title = schema.title ?? schemaDid;
          return { schemaDid, title, name: title } satisfies SchemaSummary;
        }),
      );
    } catch {
      return [];
    }
  },
  // `GET /api/schema?did=<did>` — query arg, NOT a path segment (the Warden uses an exact-path router).
  schema: async (schemaDid) => (await get<{ schema: JsonSchema }>(`/api/schema?did=${encodeURIComponent(schemaDid)}`)).schema,
  issueCard: async (schemaDid, subjectDid, claims) => (await post<{ credentialDid: string }>('/api/issue', { schemaDid, subjectDid, claims })).credentialDid,
  issued: async () => {
    try {
      return (await get<{ issued: IssuedCard[] }>('/api/issued')).issued;
    } catch {
      return []; // endpoint pending (Hearthold) — degrade to empty, same as the other additive surfaces
    }
  },
  revokeIssued: (credentialDid) => post<unknown>('/api/revoke', { credentialDid }).then(() => undefined),
  kbSpaces: async () => {
    try {
      return (await get<KbListView>('/api/kb')).kbs;
    } catch {
      return []; // no communities / endpoint pending — degrade to empty (same additive pattern)
    }
  },
  trinity: async () => {
    // Probe the three control planes independently; a role that doesn't answer renders DOWN (with its error),
    // never vanishes. `reach[]` always lists all three; a per-role status is included only when it answered.
    const roles: { role: TrinityRoleReachability['role']; url: string }[] = [
      { role: 'warden', url: BASE },
      { role: 'signet', url: SIGNET_BASE },
      { role: 'emissary', url: EMISSARY_BASE },
    ];
    const probes = await Promise.all(
      roles.map(async ({ role, url }) => {
        try {
          const { status } = await get<{ status: WardenStatus | SignetStatus | EmissaryStatus }>('/api/status', url);
          return { role, url, status, reach: { role, url, reachable: true, did: status.identity.did } satisfies TrinityRoleReachability };
        } catch (e) {
          return { role, url, status: undefined, reach: { role, url, reachable: false, error: e instanceof Error ? e.message : String(e) } satisfies TrinityRoleReachability };
        }
      }),
    );
    const byRole = <T,>(r: string): T | undefined => probes.find((p) => p.role === r)?.status as T | undefined;
    const signetProbed = byRole<SignetStatus>('signet');
    const warden = byRole<WardenStatus>('warden');
    const emissary = byRole<EmissaryStatus>('emissary');
    // ── SOURCE-OF-RECORD (Hearthold PR #40): PROVEN > SELF-REPORTED. The signet is bound by DID-equality to
    // the Sovereign of record — but which source defines that Sovereign is load-bearing. A world-facing
    // agent's self-report (emissary/warden `sovereignDid`) is UNAUTHENTICATED config: hint + cross-check
    // only, never the authority — making it the authority is exactly what flipped our correct signet to
    // "foreign" when one config value was wrong. So only a PROVEN source (the authenticated session that IS
    // the Sovereign; ultimately the Ruleset signer) may EXCLUDE a signet; absent that we take the signet's
    // own identity as the record, render it UNVERIFIED, and SURFACE any self-report disagreement rather than
    // excluding. (An agent's OWN signet is DIDComm-only — no HTTP — so a failed probe is `didcommOnly`, not down.)
    // The strongest source (#40 follow-up, Hearthold PR #47): a cryptographically-attested Sovereign DID.
    // Verification needs a KeymasterHandle (node:crypto) so it is computed CUSTODIAN-side, never here — the Table
    // only reads an already-attested field off WardenStatus. Contract LOCKED: `WardenStatus.provenSovereignDid`,
    // producer rule mirroring `sessionDid`'s (populate ONLY from a chain that actually verifies; NEVER fall back
    // to `config.sovereignDid`, the self-reported source #40 demoted — the no-launder rule).
    // ⚠ SIGNER-vs-ACTOR (Hearthold correction, PR #47): the source is the verified ACTOR of the parent-signed
    // control-allowance (governor-pinned to the parent), NOT a "ruleset signer" — there is no separate operating
    // ruleset today, only the allowance. The invariant we rely on STILL HOLDS: it is the AGENT's OWN DID (matches
    // its signet → composes), never the parent, precisely because we read the allowance's ACTOR (agent), never its
    // SIGNER (parent). Keying on the signer would wrongly give the parent and exclude the agent's own signet. We
    // only READ the field, so this is producer-side; named here so the field's meaning is unambiguous at use.
    // Proof level = "signature-verified against a resolvable parent" (NOT registry-anchored — the sealed node can't
    // confirm the hyperswarm root), so the "✓ ruleset-attested" mark is accurate as verified without overclaiming.
    // Read defensively until it lands in `@hearthold/control-types` (absent ⇒ falls through to session/self-report).
    const attestedSovereign = (warden as { provenSovereignDid?: string } | undefined)?.provenSovereignDid;
    const resolved = resolveTrinitySovereign({
      signetId: signetProbed?.identity.did,
      sessionDid: warden?.sessionDid,
      selfReported: emissary?.sovereignDid ?? warden?.sovereignDid,
      ...(attestedSovereign ? { attestedSovereign } : {}),
    });
    const signet = resolved.signetIncluded ? signetProbed : undefined;
    const reach: TrinityReach[] = probes.map((p) => {
      if (p.role !== 'signet') return p.reach;
      // Mark the signet reach down-with-reason ONLY when it is a real foreign signet excluded vs a PROVEN
      // Sovereign. In the unverified case we keep the signet's real reach (up / didcommOnly) — a self-report
      // disagreement is surfaced via `sovereignCrossCheck`, not by demoting the signet to "down".
      if (p.status && !resolved.signetIncluded && resolved.excludedReason) return { ...p.reach, reachable: false, error: resolved.excludedReason };
      return p.reach;
    });
    return {
      ...(resolved.sovereignDid ? { sovereignDid: resolved.sovereignDid } : {}),
      sovereignVerified: resolved.sovereignVerified,
      sovereignSource: resolved.sovereignSource,
      ...(resolved.crossCheck ? { sovereignCrossCheck: resolved.crossCheck } : {}),
      ...(warden ? { warden } : {}),
      ...(signet ? { signet } : {}),
      ...(emissary ? { emissary } : {}),
      reach,
    } satisfies TrinityComposed;
  },
  // The live stream is consumed with `fetch`, not `EventSource` — `fetch` can set X-Hearthold-Session, so
  // the server delivers this member's OWN owner-scoped (private) frames, not just broadcasts (Hearthold
  // L1-7). The token rides a HEADER, never the URL (a token in the URL leaks into logs/history/Referer).
  subscribe(onEvent) {
    const controller = new AbortController();
    let closed = false;

    const run = async (): Promise<void> => {
      let backoff = 1000;
      while (!closed) {
        try {
          const res = await fetch(`${BASE}/api/events`, { headers: { ...authHeaders(), Accept: 'text/event-stream' }, signal: controller.signal });
          if (!res.ok || !res.body) throw new Error(`events ${res.status}`);
          backoff = 1000; // reset on a clean connect
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buf = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            // SSE frames are blank-line-separated; the server writes unnamed `data: <json>` frames.
            for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) {
              const evt = parseEventFrame(buf.slice(0, i));
              if (evt) onEvent(evt);
              buf = buf.slice(i + 2);
            }
          }
        } catch {
          if (closed) return; // aborted on unsubscribe
        }
        if (closed) return;
        await new Promise((r) => setTimeout(r, backoff)); // reconnect with capped backoff
        backoff = Math.min(backoff * 2, 15000);
      }
    };

    void run();
    return () => {
      closed = true;
      controller.abort();
    };
  },
  // The WATCH's SSE stream — another Sovereign's origin (no session header; frames are envelope-only anyway). Any
  // real `flow`/`lineage` frame fires `onTick`, so the dashboard re-reads live — the "watch the family talk" moment.
  subscribeWatch(onTick) {
    const controller = new AbortController();
    let closed = false;
    const run = async (): Promise<void> => {
      let backoff = 1000;
      while (!closed) {
        try {
          const res = await fetch(`${WATCH_BASE}/api/events`, { headers: { Accept: 'text/event-stream' }, signal: controller.signal });
          if (!res.ok || !res.body) throw new Error(`watch events ${res.status}`);
          backoff = 1000;
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
          let buf = '';
          for (;;) {
            const { value, done } = await reader.read();
            if (done) break;
            buf += value;
            for (let i = buf.indexOf('\n\n'); i >= 0; i = buf.indexOf('\n\n')) {
              const frame = buf.slice(0, i);
              buf = buf.slice(i + 2);
              if (/^data:/m.test(frame)) onTick(); // a real flow/lineage event (heartbeats carry no `data:`)
            }
          }
        } catch {
          if (closed) return;
        }
        if (closed) return;
        await new Promise((r) => setTimeout(r, backoff));
        backoff = Math.min(backoff * 2, 15000);
      }
    };
    void run();
    return () => {
      closed = true;
      controller.abort();
    };
  },
};

/** Parse one SSE frame → its `ControlEvent`. The control server writes unnamed `data: <json>` frames whose
 *  JSON carries `type`; the `event: hello` heartbeat has no `type` (App ignores it). Returns null on a
 *  comment/malformed/dataless frame. */
export function parseEventFrame(frame: string): ControlEvent | null {
  const m = /^data:\s?(.*)$/m.exec(frame);
  if (!m || m[1] === undefined) return null;
  try {
    return JSON.parse(m[1]) as ControlEvent;
  } catch {
    return null;
  }
}
