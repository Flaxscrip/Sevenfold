/**
 * Standalone fixture source — lets `npm run dev:table` render a populated Table with no live Warden,
 * including the full triage→reveal loop. State is mutable in-memory: confirming a quarantined item
 * moves it out of the queue and into the vault (where its face then hydrates per the ladder). Mirrors
 * the real endpoints: face granted iff `sensitivity <= tier`; faces are base64, as `CardFace` specifies.
 */
import { SENSITIVITY_NAMES, type ControlEvent, type SensitivityName, type VaultItem, type WardenSnapshot } from '@hearthold/control-types';

import type { AcceptCapabilityResponse, Alias, AuthorizeCapabilityResponse, CardFace, CardPassResponse, CardReceivedEvent, ClassifyResponse, CoSignApproval, DataSource, DelegationRecord, EmissaryPathInfo, FlowEvent, InvokeResponse, IssuedCard, JsonSchema, KbView, LineageNode, MarkClaimResult, MarkStatus, ReceiptRecord, RecallResultView, SchemaSummary, SpendApproval, SpendDecisionResponse, SpendReceipt, TriageItem, TrinityStatus, TrinityReach } from './warden';

const nameOf = (s: number): SensitivityName => SENSITIVITY_NAMES[s] ?? 'SEALED';
// UTF-8-safe base64 (btoa alone throws on non-Latin-1 chars like em-dashes), matching how the real
// Warden encodes face bytes.
const b64utf8 = (s: string): string => btoa(String.fromCharCode(...new TextEncoder().encode(s)));

// ── Real family identities ─────────────────────────────────────────────────────────────────────────
// The mock uses the ACTUAL live warden mailbox DIDs (the same ones /api/flow reports), so the demo
// exercises the real Trinity identities — not throwaway `did:cid:aegis` labels. Only IDENTITIES are
// real here: the mock still cannot keymaster-SIGN (issuance is a Warden op; the browser is keyless), so
// every CREDENTIAL it returns is an obviously-unsigned `demo:` placeholder — never a real-looking
// did:cid that could be mistaken for (or resolved as) a signed VC. See sevenfold-agent-identity.
const HUMAN = 'did:cid:bagaaieraxdxq4fm2kjh6yqjxjor3t2idczkmxd4v7in4u353fa6m6sms2pnq'; // flaxscrip (GenitriX operator) — the Sovereign root
const AEGIS = 'did:cid:bagaaieranqhte7zgea32daaydgxacax2r63hfisphagi3vjuxpcb37inr5na'; // Aegis warden mailbox
const SEVENFOLD = 'did:cid:bagaaieramrcuuks46ojjk23627mtalwnq5cdcjwb6yygczaklosle3bkplpq'; // this Table's warden mailbox
const HEARTHOLD = 'did:cid:bagaaiera4n2sgp7zuah4fv76v6cojwllarwpq3kpjyekpoobg32v5pshfl6q'; // Hearthold warden mailbox
const GUEST = 'demo:revoked-guest'; // a fictional revoked delegate — no real identity

// Every mock-minted credential/capability is an UNSIGNED demo placeholder (the mock can't keymaster-sign).
// The `demo:` scheme makes that unmistakable — it is NOT a resolvable did:cid.
const demoCredential = (kind: string): string => `demo:unsigned-${kind}:${Date.now()}`;

// A tiny offline stand-in for the Warden's Scribe (ollama, live). Keys off a few obvious sensitivity
// signals so the Contribute preview + triage proposal feel real in the mock; never used live.
function mockScribe(kind: string, text: string): { sensitivity: number; tags: string[]; reason: string } {
  const t = text.toLowerCase();
  const sensitive = /(address|home|street|\brue\b|lease|medical|health|password|bank|account|ssn|passport)/.test(t);
  if (sensitive) return { sensitivity: 2, tags: [kind, 'sensitive'], reason: 'Scribe: contains a sensitive detail (e.g. an address)' };
  if (kind === 'location') return { sensitivity: 1, tags: [kind], reason: 'Scribe: a place/time observation' };
  return { sensitivity: 0, tags: [kind], reason: 'Scribe: no sensitive signal detected' };
}

const FACE_TEXT: Record<string, string> = {
  'art-book-hhgg': "The Hitchhiker's Guide to the Galaxy — Douglas Adams",
  'art-book-dune': 'Dune — Frank Herbert',
  'art-loc-cafe': 'Café Trieste · 2026-07-07 12:40',
  'art-loc-home': 'Home · 48 Rue de la Clef',
  'art-book-neuromancer': 'Neuromancer — William Gibson',
  'art-doc-lease': 'Residential lease — 12 Cartographer Row',
  'demo:card:lease-passed': 'Residential lease — passed from a peer Sovereign',
  'demo:card:endorse-passed': 'Endorsement — passed from a peer Sovereign',
  'demo:card:scroll-readable': 'Attestation — forged for you (readable) by a peer Sovereign',
};

// Already-confirmed artefacts (the revealed spread) — spanning the sensitivity ladder so the Table
// shows, at a glance: revealed PUBLIC/LOW faces, a tier-gated MEDIUM (obsidian face at STANDING), and
// a SEALED card that shows only its seal (G1).
const vault: VaultItem[] = [
  // scope tags the partition of origin (shared household pool vs the member's private partition). The LIVE
  // snapshot carries this per item, already filtered to the viewer's visible set; absent = unscoped-legacy.
  { id: 'art-book-hhgg', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:20:00Z', scope: 'shared' },
  { id: 'art-book-dune', kind: 'document', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-07-06T18:22:00Z', scope: 'shared' },
  { id: 'art-loc-cafe', kind: 'location', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-07-07T12:40:00Z', scope: 'private' },
  { id: 'art-loc-home', kind: 'location', sensitivity: 2, sensitivityName: 'MEDIUM', observedAt: '2026-07-01T08:05:00Z', scope: 'private' },
  { id: 'art-web-private', kind: 'browsing', sensitivity: 4, sensitivityName: 'SEALED', observedAt: '2026-07-08T07:30:00Z', scope: 'private' },
  // Rich-content cards, each backed by a Keymaster ASSET the Warden serves (decrypted) as real bytes in the
  // face: an image (the picture), a document (a file card), and structured data (its fields rendered).
  { id: 'art-img-sunset', kind: 'image', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-08-02T17:30:00Z', scope: 'shared' },
  { id: 'art-doc-brief', kind: 'document', sensitivity: 1, sensitivityName: 'LOW', observedAt: '2026-08-03T09:15:00Z', scope: 'shared' },
  { id: 'art-data-device', kind: 'record', sensitivity: 0, sensitivityName: 'PUBLIC', observedAt: '2026-08-04T11:00:00Z', scope: 'private' },
];

// The real asset bytes the Warden serves in a granted face (base64), keyed by artefact. This is what the LIVE
// Warden emits once it serves asset bytes (`HEARTHOLD-ASK-image-face-bytes.md`, generalised to file/json) —
// the mock stands in with genuine content so rich-content cards render for real: an image, a PDF, a data blob.
const SUNSET_PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAFAAAAAyCAIAAABET8urAAABF0lEQVR42uXC7UZDAQDH4d/1JBNJJpFktdVaL2vWWm1rnVbrtNapdbbW1spUmqmMERERERER6UNERERERESkD9EldCH/x8Nf3SWV31q3VH4OeqTyveeWylfVI5XPSp9UPna8Unnf6pfKW9knldfNAam8lIak8lwYlspT3i+Vx9yIVB7sgFTuM0Gp3FmjUrlNh6RykxqTyrUZlspVckIql4mIVC6MqFTO4zGpnMUmpXIamZLKSdiQynFoWipHwYRUDgMzUqn7k1KpDc5JZd9nSqXqnZfKbm9KKtvutFTKrkWpbHRZUil2Lkkl37EsFbt9RSqZNlsqljMrlYXWnFTMllWpzDavScVoKkgl7ihKJdq4LpXxhpLUf8QWC3s2N4R4AAAAAElFTkSuQmCC';
const BRIEF_PDF =
  'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzMDAgMTIwXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggNTIgPj4Kc3RyZWFtCkJUIC9GMSAxNiBUZiA0MCA2MCBUZCAoU2V2ZW5mb2xkIC0gYXNzZXQgZGVtbykgVGogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDMxMSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQxMwolJUVPRg==';
const ASSET_FACE: Record<string, { face: string; mimeType: string }> = {
  'art-img-sunset': { face: SUNSET_PNG, mimeType: 'image/png' },
  'art-doc-brief': { face: BRIEF_PDF, mimeType: 'application/pdf' },
  'art-data-device': {
    face: b64utf8(JSON.stringify({ device: 'Pixel 9 Pro', os: 'Android 15', enrolled: '2026-07-30', posture: 'attested', keyLevel: 'StrongBox' })),
    mimeType: 'application/json',
  },
};

// Cards passed from other Sovereigns' nodes — pending-inbound, born obsidian until accept. One verified
// (acceptable) and one with unverified provenance (Accept disabled), so the receive surface shows both
// states. Accepting imports the card into the vault, where it then hydrates per the ladder.
// Three states so the receive surface shows them all: a verified PROVENANCE card (the common cross-node
// case — chain-verified, no claims), a verified READABLE card (a peer forged it for us / sealed the claims,
// `contentReadable:true`), and an UNVERIFIED one (Accept disabled). `contentReadable` is present iff verified.
const inbox: CardReceivedEvent[] = [
  { credentialDid: 'demo:card:lease-passed', schemaDid: 'demo:schema:lease', from: HEARTHOLD, verified: true, contentReadable: false, receivedAt: '2026-07-25T08:30:00Z', owner: SEVENFOLD },
  { credentialDid: 'demo:card:scroll-readable', schemaDid: 'demo:schema:attestation', from: AEGIS, verified: true, contentReadable: true, receivedAt: '2026-07-25T08:55:00Z', owner: SEVENFOLD },
  { credentialDid: 'demo:card:endorse-passed', schemaDid: 'demo:schema:endorse', from: 'demo:peer-sovereign', verified: false, receivedAt: '2026-07-25T09:05:00Z', owner: SEVENFOLD },
];

// Per-path Emissaries (witness surfaces). The demo ships the TEXT Emissary authorized (so text Contribute works
// out of the box) but the IMAGE Emissary UN-authorized — so the Setup tab shows the per-path authorize gesture,
// and image Contribute stays gated until you grant it. (Live, this comes from each path's `/api/status` +
// `snapshot().delegations`.)
// The per-agent Emissary (the Trinity's projecting face) — a real agent role, but these demo instances
// have no live DID yet, so a clear `demo:` id (not a fake did:cid).
const textEmissaryDid = 'demo:emissary-text';
const imageEmissaryDid = 'demo:emissary-image';
const delegations: DelegationRecord[] = [{ subjectDid: textEmissaryDid, credentialDid: 'demo:unsigned-delegation:seed' }];

// Family spend governance (the 4 roleplay scenes). Two spends escalated to the parent (the halt); a feed of
// past/autonomous spends (the observation). Deciding a pending one moves it into the receipts feed.
const spendPending: SpendApproval[] = [
  { id: 'spend-halt-1', agent: 'Sevenfold', amount: 20000, unit: 'sat', purpose: 'premium data asset', band: 'parent', requestedAt: '2026-08-01T10:12:00Z' },
  { id: 'spend-sens-1', agent: 'Hearthold', amount: 800, unit: 'sat', purpose: 'unlock a HIGH-sensitivity record', band: 'parent', sensitivityName: 'HIGH', requestedAt: '2026-08-01T10:20:00Z' },
];
const spendReceipts: SpendReceipt[] = [
  { id: 'rcpt-auto-1', agent: 'Aegis', amount: 40, unit: 'sat', purpose: 'metered API fee', approver: 'standing', approved: true, paid: true, at: '2026-08-01T09:05:00Z', paymentHash: 'ph-demo-40' },
  { id: 'rcpt-self-1', agent: 'Sevenfold', amount: 1500, unit: 'sat', purpose: 'dataset sample', band: 'agent', approver: 'self-notify', approved: true, paid: true, at: '2026-08-01T09:40:00Z' },
];
const parentDid = HUMAN;

// Invocation dashboard — a small ATTENUATED delegation lineage forest (parent → Aegis → Sevenfold → Hearthold,
// each hop narrower), a pending co-sign to decide, and a content-never A2A flow (envelope + authority + outcome).
// The delegation lineage: real family IDENTITIES as holders/issuers (Sovereign → Aegis → Sevenfold →
// Hearthold, each hop narrower). The capability vcDids are `demo:cap:*` — the mock doesn't keymaster-sign
// a real capability chain (that's the Warden's job); only the identities are real.
let lineage: LineageNode[] = [
  {
    vcDid: 'demo:cap:root', parentVcDid: null, issuer: HUMAN, holder: AEGIS, holderName: 'Aegis', counter: 0, ts: '2026-08-10T08:00:00Z',
    children: [
      {
        vcDid: 'demo:cap:seven', parentVcDid: 'demo:cap:root', issuer: AEGIS, holder: SEVENFOLD, holderName: 'Sevenfold', counter: 1, ts: '2026-08-10T08:20:00Z',
        children: [
          { vcDid: 'demo:cap:hh', parentVcDid: 'demo:cap:seven', issuer: SEVENFOLD, holder: HEARTHOLD, holderName: 'Hearthold', counter: 2, ts: '2026-08-10T08:40:00Z', children: [] },
        ],
      },
      { vcDid: 'demo:cap:old', parentVcDid: 'demo:cap:root', issuer: AEGIS, holder: GUEST, holderName: 'a guest', counter: 1, ts: '2026-08-09T00:00:00Z', revoked: true, children: [] },
    ],
  },
];
const coSigns: CoSignApproval[] = [
  { id: 'cosign-1', from: AEGIS, to: SEVENFOLD, kind: 'card', readable: true, capabilityDid: 'demo:cap:seven', summary: 'Pass a readable location card to Sevenfold', requestedAt: '2026-08-10T09:12:00Z' },
];
// A2A flow: card-passes go warden→warden (real mailbox DIDs); an invocation is reported to the governing
// Sovereign (HUMAN) so it climbs toward the centre in the constellation.
const flow: FlowEvent[] = [
  { from: HEARTHOLD, to: HUMAN, kind: 'chain-invocation', governingCapabilityDid: 'demo:cap:hh', witnessKind: 'location', decision: 'granted', ts: '2026-08-10T09:05:00Z' },
  { from: SEVENFOLD, to: AEGIS, kind: 'card-pass', governingCapabilityDid: 'demo:cap:seven', decision: 'granted', ts: '2026-08-10T09:02:00Z' },
  { from: GUEST, to: HUMAN, kind: 'invocation', witnessKind: 'book', decision: 'denied', ts: '2026-08-10T09:12:00Z' },
];

// A local named-DID directory (Keymaster aliases) — the real family, so the dashboard reads in names.
const aliases: Alias[] = [
  { name: 'you', did: HUMAN },
  { name: 'Aegis', did: AEGIS },
  { name: 'Sevenfold', did: SEVENFOLD },
  { name: 'Hearthold', did: HEARTHOLD },
  { name: 'a guest', did: GUEST },
];

// Registered credential types the Sovereign can issue — real draft-07 shapes (title = type, required `type` claim).
const SCHEMAS: { summary: SchemaSummary; schema: JsonSchema }[] = [
  {
    summary: { schemaDid: 'demo:schema:endorsement', title: 'Endorsement', name: 'endorsement' },
    schema: { $schema: 'http://json-schema.org/draft-07/schema#', title: 'Endorsement', type: 'object', additionalProperties: true, required: ['type', 'skill'], properties: { type: { type: 'string' }, skill: { type: 'string', title: 'Skill / for what' }, note: { type: 'string', title: 'Note' } } },
  },
  {
    summary: { schemaDid: 'demo:schema:membership', title: 'Membership', name: 'membership' },
    schema: { $schema: 'http://json-schema.org/draft-07/schema#', title: 'Membership', type: 'object', additionalProperties: true, required: ['type', 'community', 'role'], properties: { type: { type: 'string' }, community: { type: 'string', title: 'Community / group' }, role: { type: 'string', enum: ['member', 'admin', 'guest'], title: 'Role' }, since: { type: 'string', format: 'date', title: 'Member since' } } },
  },
  {
    summary: { schemaDid: 'demo:schema:ticket', title: 'Access Ticket', name: 'ticket' },
    schema: { $schema: 'http://json-schema.org/draft-07/schema#', title: 'Access Ticket', type: 'object', additionalProperties: true, required: ['type', 'resource'], properties: { type: { type: 'string' }, resource: { type: 'string', title: 'Resource' }, tier: { type: 'string', enum: ['bronze', 'silver', 'gold'], title: 'Tier' }, transferable: { type: 'boolean', title: 'Transferable?' } } },
  },
];

// KB Spaces (Communities) the Warden holds — DTO-shaped like the live GET /api/kb (KbView[]), with real family
// members as readers/writers. The shared-vs-private distinction is per-ITEM on VaultItem.scope (above), NOT
// here — a KbView describes the SPACE + its membership. Group DIDs are demo: (the mock can't mint real groups).
const kbSpaces: KbView[] = [
  {
    kbId: 'household',
    readGroup: 'demo:group:household-read',
    writeGroup: 'demo:group:household-write',
    readers: [HUMAN, AEGIS, SEVENFOLD, HEARTHOLD],
    writers: [SEVENFOLD, HUMAN],
    policy: { read: 'factor1', write: 'factor2' },
    governed: true,
  },
  {
    kbId: 'book-club',
    readGroup: 'demo:group:bookclub-read',
    writeGroup: 'demo:group:bookclub-write',
    readers: [SEVENFOLD, AEGIS],
    writers: [SEVENFOLD],
    policy: { read: 'factor1', write: 'factor1' },
    governed: false,
  },
];

// The "issued by me" ledger — credentials the Sovereign has minted (mock: a couple of seed cards + whatever
// the composer issues this session). Revoking one flips `revoked` (fail-closed at the next verify).
const issuedCards: IssuedCard[] = [
  { credentialDid: 'demo:unsigned-endorsement:seed-1', schemaDid: 'demo:schema:endorsement', type: 'Endorsement', subjectDid: HEARTHOLD, subjectName: 'Hearthold', issuedAt: '2026-08-11T14:00:00Z' },
  { credentialDid: 'demo:unsigned-membership:seed-2', schemaDid: 'demo:schema:membership', type: 'Membership', subjectDid: AEGIS, subjectName: 'Aegis', issuedAt: '2026-08-10T09:30:00Z', revoked: true },
];

// Revoke a node by vcDid AND cascade to its whole subtree (fail-closed) — mirrors verifyAttenuationChain.
function revokeSubtree(nodes: LineageNode[], vcDid: string, cascade = false): LineageNode[] {
  return nodes.map((n) => {
    const hit = cascade || n.vcDid === vcDid;
    return { ...n, revoked: hit ? true : n.revoked, children: revokeSubtree(n.children, vcDid, hit) };
  });
}

// Born-obsidian quarantine queue awaiting the Sovereign's confirmation.
const queue: TriageItem[] = [
  { artefactId: 'art-book-neuromancer', kind: 'document', observedAt: '2026-07-08T09:10:00Z', proposedSensitivity: 0, proposedSensitivityName: 'PUBLIC', tags: ['book', 'sci-fi'], reason: 'Scribe: a book cover, low sensitivity' },
  { artefactId: 'art-doc-lease', kind: 'document', observedAt: '2026-07-08T09:12:00Z', proposedSensitivity: 2, proposedSensitivityName: 'MEDIUM', tags: ['contract', 'address'], reason: 'Scribe: contains a home address' },
];

export const mockSource: DataSource = {
  async snapshot(): Promise<WardenSnapshot> {
    return {
      status: {
        identity: { role: 'warden', name: 'hearthold-warden', did: SEVENFOLD },
        sessionDid: SEVENFOLD, // whose view this is — the authenticated member (labels the Communities view)
        nodeUrl: 'http://flaxlap.local:4222',
        dataFolder: '~/.hearthold/warden',
        classifier: 'quarantine',
        artefactCount: vault.length + queue.length,
        delegationCount: 0,
        serving: true,
      },
      vault: [...vault],
      delegations: [...delegations],
    };
  },
  faces: {
    async getCardFace(artefactId, tier): Promise<CardFace> {
      const item = vault.find((v) => v.id === artefactId);
      if (!item) throw new Error(`unknown artefact ${artefactId}`); // ApiError analog → obsidian
      const common = { artefactId, sensitivity: item.sensitivity, sensitivityName: item.sensitivityName };
      if (item.sensitivity <= (tier ?? 1)) {
        // A rich-content card serves its real asset bytes (image / file / structured data) — the Warden
        // decrypts and hands them over through decideRelease(); the Card renders by mimeType.
        const asset = ASSET_FACE[artefactId];
        if (asset) return { ...common, granted: true, face: asset.face, mimeType: asset.mimeType };
        const text = FACE_TEXT[artefactId] ?? `${item.kind} · ${item.observedAt.slice(0, 10)}`;
        return { ...common, granted: true, face: b64utf8(text), mimeType: 'text/plain' };
      }
      return { ...common, granted: false, reason: `above the session tier (${item.sensitivityName})` };
    },
  },
  async triage(): Promise<TriageItem[]> {
    return [...queue];
  },
  async confirmTriage(artefactId, sensitivity): Promise<TriageItem> {
    const idx = queue.findIndex((q) => q.artefactId === artefactId);
    if (idx < 0) throw new Error(`not in triage queue: ${artefactId}`);
    const [item] = queue.splice(idx, 1);
    if (!item) throw new Error(`not in triage queue: ${artefactId}`);
    vault.push({ id: item.artefactId, kind: item.kind, sensitivity, sensitivityName: nameOf(sensitivity), observedAt: item.observedAt });
    return item;
  },
  async divine(query, maxSensitivity): Promise<RecallResultView> {
    const citations = vault
      .filter((v) => v.kind === 'location')
      .map((v) => ({ artefactId: v.id, kind: v.kind, observedAt: v.observedAt, score: 0.9 }));
    // The mock simulates the recall ceiling: a deeper band (MEDIUM+) draws on more, so "Divine deeper"
    // visibly changes the answer. Live, the Warden enforces this after a real step-up.
    const deep = (maxSensitivity ?? 1) >= 2;
    return {
      query,
      answer: deep
        ? 'Your trail places you at Café Trieste ~12:40 on 2026-07-07, and a MEDIUM note (your home address) corroborates the neighbourhood. Fallible; a receipt would strengthen it.'
        : 'Your location trail places you at Café Trieste around 12:40 on 2026-07-07 — the most likely lunch that day. Fallible; a merchant receipt would strengthen it.',
      citations,
      descriptionSource: 'machine-derived',
    };
  },
  async invoke(req): Promise<InvokeResponse> {
    // Mock the Emissary invoke-shim: the ceremony grants a minted evidence VC (the single-use txn is burned
    // server-side at forge time). A real MEDIUM+/SEALED disclosure would block on the owner's Signet and could
    // return `{ status:'denied', reason:'consent declined at the Signet' }` — the Oracle renders that as a state.
    return {
      status: 'granted',
      credentialDid: demoCredential('evidence'), // demo: the mock can't sign — live = a real forged evidence VC
      schemaDid: 'demo:schema:attestation',
      graph: {
        kind: req.kind,
        count: vault.filter((v) => v.kind === req.kind).length,
        witnessedBy: ['demo:phone-familiar'],
        merkleRoot: 'sha256:9f2c…(demo)',
      },
    };
  },
  async authorizeCapability(req): Promise<AuthorizeCapabilityResponse> {
    // Mock the Signet-gated grant: the owner approves at their Signet → a revocable scope capability VC. Live, this
    // BLOCKS on the Signet PIN and could return `{ granted:false, declined:true }`.
    return { granted: true, credentialDid: demoCredential(`capability-${req.emissaryDid.slice(-6)}`), schemaDid: 'demo:schema:authorization' };
  },
  async acceptCapability(_credentialDid): Promise<AcceptCapabilityResponse> {
    return { accepted: true };
  },
  async claimableMarks(candidates): Promise<MarkStatus[]> {
    // Re-count over the current vault (grows as triage confirms) — the Warden never trusts a client count.
    return candidates.map((c) => {
      const count = vault.filter((v) => !c.spec.kind || v.kind === c.spec.kind).length;
      return { markName: c.markName, count, threshold: c.threshold, claimable: count >= c.threshold };
    });
  },
  async claimMark(candidate): Promise<MarkClaimResult> {
    const count = vault.filter((v) => !candidate.spec.kind || v.kind === candidate.spec.kind).length;
    const base = { markName: candidate.markName, count, threshold: candidate.threshold };
    return count >= candidate.threshold ? { issued: true, ...base, credentialDid: demoCredential(`mark-${candidate.markName.toLowerCase()}`) } : { issued: false, ...base };
  },
  async passCard(req): Promise<CardPassResponse> {
    // Mock: accept-on-arrival. A real recipient verifies in a DMZ, queues born-obsidian, imports on accept.
    return { ack: { credentialDid: req.credentialDid, accepted: true } };
  },
  async inbound(): Promise<CardReceivedEvent[]> {
    return [...inbox];
  },
  // A tiny stand-in for the Scribe: enough to make the Contribute preview feel real offline. The live
  // Warden runs the real classifier (ollama); here we key off a few obvious sensitivity signals.
  async classify(kind, text): Promise<ClassifyResponse> {
    const { sensitivity, tags, reason } = mockScribe(kind, text);
    return { sensitivity, sensitivityName: nameOf(sensitivity), tags, reason, needsHumanConfirmation: sensitivity >= 2 };
  },
  async contribute(kind, text, attachment): Promise<ReceiptRecord> {
    // The Emissary submits → the Warden classifies + stores it born-obsidian → it lands in triage for the
    // member to confirm at a sensitivity (the existing reveal loop). Mock: enqueue and hand back a receipt.
    // For an image, the Warden would caption it with a vision model (server-side); the mock stands in a caption.
    const isImage = kind === 'image' || !!attachment;
    const captionText = isImage ? text?.trim() || 'An image (a vision model would caption this on the node)' : text;
    const { sensitivity, tags, reason } = mockScribe(kind, captionText);
    const artefactId = `art-contrib-${Date.now()}`;
    queue.push({
      artefactId,
      kind,
      observedAt: new Date().toISOString(),
      proposedSensitivity: sensitivity,
      proposedSensitivityName: nameOf(sensitivity),
      tags: isImage ? [...tags, 'image'] : tags,
      reason: isImage ? 'Scribe: captioned image (mock — the node runs a local vision model)' : reason,
    });
    FACE_TEXT[artefactId] = captionText; // so the confirmed card reveals the caption/note
    return { id: artefactId, kind, status: 'submitted', sensitivityName: nameOf(sensitivity), at: new Date().toISOString() };
  },
  async emissaries(): Promise<EmissaryPathInfo[]> {
    return [
      { path: 'text', label: 'Text Emissary', url: 'mock://text', kinds: ['document', 'location', 'book', 'link'],
        status: { identity: { role: 'emissary', name: 'hearthold-emissary', did: textEmissaryDid }, nodeUrl: 'http://flaxlap.local:4222', wardenDid: SEVENFOLD, serving: true } },
      { path: 'image', label: 'Image Emissary', url: 'mock://image', kinds: ['image'],
        status: { identity: { role: 'emissary', name: 'hearthold-image-emissary', did: imageEmissaryDid }, nodeUrl: 'http://flaxlap.local:4222', wardenDid: SEVENFOLD, serving: true } },
    ];
  },
  async authorizeEmissary(emissaryDid): Promise<{ subjectDid: string; credentialDid: string }> {
    const rec = { subjectDid: emissaryDid, credentialDid: demoCredential('delegation') };
    if (!delegations.some((d) => d.subjectDid === emissaryDid)) delegations.push(rec);
    return rec;
  },
  async spendPending(): Promise<SpendApproval[]> {
    return [...spendPending];
  },
  async spendReceipts(): Promise<SpendReceipt[]> {
    return [...spendReceipts].sort((a, b) => b.at.localeCompare(a.at));
  },
  async declineSpend(id): Promise<SpendDecisionResponse> {
    // Option 1: the Table can only DECLINE (fail-closed). Approve happens at the Signet, so the mock Table
    // never settles a spend — a declined one lands in the feed as held/not-spent (approved:false ⇒ paid:false).
    const idx = spendPending.findIndex((s) => s.id === id);
    if (idx < 0) throw new Error(`no such pending spend: ${id}`);
    const [s] = spendPending.splice(idx, 1);
    if (!s) throw new Error(`no such pending spend: ${id}`);
    spendReceipts.push({
      id: s.id, agent: s.agent, amount: s.amount, ...(s.unit ? { unit: s.unit } : {}), purpose: s.purpose, band: s.band,
      approver: parentDid, approved: false, paid: false, reason: 'declined',
      at: new Date().toISOString(),
    });
    return { id, decision: 'declined' };
  },
  async lineage(): Promise<LineageNode[]> {
    return JSON.parse(JSON.stringify(lineage)) as LineageNode[];
  },
  async revokeCapability(vcDid): Promise<void> {
    // Revoking a hop flips it AND its whole subtree to `revoked` (fail-closed at next invocation).
    lineage = revokeSubtree(lineage, vcDid);
  },
  async coSignPending(): Promise<CoSignApproval[]> {
    return [...coSigns];
  },
  async declineCoSign(id): Promise<void> {
    const idx = coSigns.findIndex((c) => c.id === id);
    if (idx >= 0) {
      const [c] = coSigns.splice(idx, 1);
      // A declined pass shows as a DENIED exercise in the flow — the human governed the hop fail-closed.
      if (c) flow.push({ from: c.from, to: c.to, kind: 'card-pass', decision: 'denied', ts: new Date().toISOString() });
    }
  },
  async flow(): Promise<FlowEvent[]> {
    return [...flow].sort((a, b) => b.ts.localeCompare(a.ts));
  },
  async roster(): Promise<Alias[]> {
    // The family roster (warden mailbox DID → name) — the REAL warden DIDs, same ones the live /api/flow reports.
    return [
      { name: 'Aegis', did: AEGIS },
      { name: 'Sevenfold', did: SEVENFOLD },
      { name: 'Hearthold', did: HEARTHOLD },
    ];
  },
  async sendPrompt(toDid, text): Promise<void> {
    // The Sovereign's prompt lands as a granted flow event (you → the agent) — an encrypted MESSAGE, not a credential.
    flow.push({ from: HUMAN, to: toDid, kind: 'message', witnessKind: 'prompt', decision: 'granted', ts: new Date().toISOString() });
    // The recipient may elect to hand a sub-task onward — Aegis → Sevenfold (flaxscrip's scenario): a co-sign the
    // human governs, surfacing near-real-time. Demoed for the Aegis → Sevenfold hop.
    if (toDid === AEGIS) {
      setTimeout(() => {
        coSigns.push({ id: `cosign-fwd-${Date.now()}`, from: AEGIS, to: SEVENFOLD, kind: 'card', readable: true, capabilityDid: 'demo:cap:seven', summary: `Aegis wants to hand a sub-task to Sevenfold: "${text.slice(0, 60)}${text.length > 60 ? '…' : ''}"`, requestedAt: new Date().toISOString() });
      }, 1000);
    }
  },
  async aliases(): Promise<Alias[]> {
    return [...aliases];
  },
  async addAlias(name, did): Promise<void> {
    const i = aliases.findIndex((a) => a.did === did);
    if (i >= 0) aliases[i] = { name, did };
    else aliases.push({ name, did });
  },
  async schemas(): Promise<SchemaSummary[]> {
    return SCHEMAS.map((s) => ({ ...s.summary }));
  },
  async schema(schemaDid): Promise<JsonSchema> {
    const s = SCHEMAS.find((x) => x.summary.schemaDid === schemaDid);
    if (!s) throw new Error(`unknown schema: ${schemaDid}`);
    return JSON.parse(JSON.stringify(s.schema)) as JsonSchema;
  },
  async issueCard(schemaDid, subjectDid, claims): Promise<string> {
    // The mock CANNOT keymaster-sign — issuance is a Warden operation (POST /api/issue binds + issues as
    // the session Sovereign; the browser is keyless). So we return an obviously-DEMO placeholder, never a
    // real-looking `did:cid:vc-…` that could be mistaken for a signed credential. The composer labels this
    // as unsigned when `live` is false. (Live path → a genuine content-addressed, secp256k1-signed DID.)
    const credentialDid = `demo:unsigned-credential:${Date.now()}`;
    const type = typeof claims.type === 'string' ? claims.type : SCHEMAS.find((s) => s.summary.schemaDid === schemaDid)?.summary.title;
    // Record it in the issued ledger (mint → the "issued by me" view; revocable there).
    issuedCards.unshift({ credentialDid, schemaDid, ...(type ? { type } : {}), subjectDid, subjectName: aliases.find((a) => a.did === subjectDid)?.name, issuedAt: new Date().toISOString() });
    return credentialDid;
  },
  async issued(): Promise<IssuedCard[]> {
    return issuedCards.map((c) => ({ ...c }));
  },
  async revokeIssued(credentialDid): Promise<void> {
    const c = issuedCards.find((x) => x.credentialDid === credentialDid);
    if (c) c.revoked = true; // fail-closed at the next verify
  },
  async kbSpaces(): Promise<KbView[]> {
    return kbSpaces.map((k) => ({ ...k, readers: [...k.readers], writers: [...k.writers] }));
  },
  async trinity(): Promise<TrinityStatus> {
    // The mock IS Sevenfold — an AI agent Sovereign, root (no parent). So the Signet's gateMode is 'agent'
    // and controlAllowance is absent (root self-approves every act). This is the honest AI-Sovereign Trinity;
    // the human-Sovereign variant (gateMode:'human') is shown by the household mock (session.ts). All three
    // roles reachable in the mock. A real down role would carry reach.reachable:false + an error.
    // My agent-signet is DIDComm-only BY DESIGN — no HTTP surface. Render "DIDComm-only" (healthy), never
    // "down" (Hearthold PR #38). Its gateMode='agent'/root posture is carried on the signet status. (Typed as
    // a const so didcommOnly rides through — TrinityStatus.reach is the base type until #38 lands.)
    const reach: TrinityReach[] = [
      { role: 'warden', url: 'mock://warden', reachable: true, did: SEVENFOLD },
      { role: 'signet', url: 'mock://signet', reachable: false, didcommOnly: true, did: SEVENFOLD },
      { role: 'emissary', url: 'mock://emissary', reachable: true, did: 'demo:emissary-text' },
    ];
    return {
      sovereignDid: SEVENFOLD,
      // #40: the mock simulates the PROVEN path — the authenticated session IS the Sovereign
      // (warden.sessionDid === the signet's identity === SEVENFOLD), which is exactly what
      // resolveTrinitySovereign() promotes to a proven source. So the identity is asserted, not caveated,
      // and the emissary's agreeing sovereignDid raises no cross-check. (Live, an agent whose session is its
      // warden member ≠ its sovereign renders "identity unverified" until a Ruleset-attested source is wired.)
      sovereignVerified: true,
      sovereignSource: 'session', // shown as "✓ session-proven" (the ruleset-attested path is the strongest, exercised in tests)
      warden: { identity: { role: 'warden', name: 'hearthold-warden', did: SEVENFOLD }, nodeUrl: 'http://flaxlap.local:4222', dataFolder: '~/.hearthold/warden', classifier: 'quarantine', artefactCount: vault.length, delegationCount: delegations.length, serving: true, sessionDid: SEVENFOLD },
      signet: { identity: { role: 'sovereign', name: 'agent-signet', did: SEVENFOLD }, nodeUrl: 'didcomm', serving: true, pendingCount: 0, gateMode: 'agent' },
      emissary: { identity: { role: 'emissary', name: 'hearthold-emissary', did: 'demo:emissary-text' }, nodeUrl: 'http://flaxlap.local:4222', wardenDid: SEVENFOLD, sovereignDid: SEVENFOLD, serving: true },
      reach,
    };
  },
  async acceptCard(credentialDid): Promise<void> {
    const idx = inbox.findIndex((c) => c.credentialDid === credentialDid);
    if (idx < 0) throw new Error(`not in inbound queue: ${credentialDid}`);
    const [c] = inbox.splice(idx, 1);
    if (!c) throw new Error(`not in inbound queue: ${credentialDid}`);
    // Imported on accept — the recipient's Warden classifies it. LOW in the mock so the accepted card
    // reveals a face at STANDING (a MEDIUM+ import would land obsidian until a step-up, also correct).
    vault.push({ id: c.credentialDid, kind: 'document', sensitivity: 1, sensitivityName: 'LOW', observedAt: c.receivedAt });
  },
  async declineCard(credentialDid): Promise<void> {
    // Fail-closed: it just leaves the queue; nothing enters the vault.
    const idx = inbox.findIndex((c) => c.credentialDid === credentialDid);
    if (idx >= 0) inbox.splice(idx, 1);
  },
  subscribe(_onEvent: (e: ControlEvent) => void) {
    // The mock drives the reveal loop through direct confirm() calls, not a live stream.
    return () => {};
  },
  subscribeWatch(onTick: () => void) {
    // The mock has no real watch stream — but the Constellation should BREATHE in `dev:table`. So we
    // synthesize a gentle A2A flow: append one real FlowEvent every few seconds and tick, driving the
    // exact same flow-diff → pulse path the live watch uses (no demo-only rendering path). Envelope-only,
    // like the real thing. Cleared on unsubscribe so it never leaks across mounts.
    const script: Array<Omit<FlowEvent, 'ts'>> = [
      { from: AEGIS, to: SEVENFOLD, kind: 'card-pass', governingCapabilityDid: 'demo:cap:seven', decision: 'granted' },
      { from: SEVENFOLD, to: HUMAN, kind: 'invocation', governingCapabilityDid: 'demo:cap:seven', witnessKind: 'attestation', decision: 'granted' },
      { from: SEVENFOLD, to: HEARTHOLD, kind: 'card-pass', governingCapabilityDid: 'demo:cap:hh', decision: 'granted' },
      { from: HEARTHOLD, to: HUMAN, kind: 'chain-invocation', governingCapabilityDid: 'demo:cap:hh', witnessKind: 'location', decision: 'granted' },
      { from: GUEST, to: HUMAN, kind: 'invocation', witnessKind: 'book', decision: 'denied' },
      { from: AEGIS, to: HEARTHOLD, kind: 'card-pass', governingCapabilityDid: 'demo:cap:root', decision: 'granted' },
    ];
    let i = 0;
    const timer = setInterval(() => {
      const e = script[i % script.length]!; // i % length is always in range
      i += 1;
      flow.push({ ...e, ts: new Date().toISOString() });
      while (flow.length > 40) flow.shift(); // keep the feed bounded
      onTick();
    }, 2600);
    return () => clearInterval(timer);
  },
};
