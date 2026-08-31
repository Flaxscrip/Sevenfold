/**
 * The Table — the play surface. Loads a vault snapshot + the born-obsidian triage queue, hydrates each
 * revealed card's face through the Warden (tier STANDING on the home plane), and lays cards out as a
 * spread. Triage is the reveal: confirming a quarantined card flips it into the spread and fires
 * `card:reveal` on the kernel bus (the Lattice's future feed, P2). Live `triage-confirmed` /
 * `submission-stored` SSE keeps the queue current when a new observation is witnessed or another
 * surface confirms.
 *
 * Data source: mock by default so `npm run dev:table` runs standalone; `VITE_DATASOURCE=live` drives a
 * running Warden control daemon.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { VaultItem, WardenSnapshot } from '@hearthold/control-types';
import { createBus } from '@sevenfold/cardstock/bus';

import { deckMatches, type Deck } from '@sevenfold/cardstock/deck';
import type { TableState } from '@sevenfold/cardstock/table-state';

import { mockAxesSource } from '@sevenfold/cardstock/lattice';

import { Card } from './cards';
import { DecksPanel } from './decks';
import { LatticePanel } from './lattice';
import { MarksPanel } from './marks';
import { DivinationCard, ScrollCard, type ForgeStatus, type PassStatus } from './oracle';
import { TriageCard } from './triage';
import { InboundCard } from './inbound';
import { ContributePanel } from './contribute';
import { SetupPanel } from './setup';
import { SpendPanel } from './spend';
import { FamilyDashboard, shortDid } from './family';
import { Constellation } from './constellation';
import { CommunitiesView } from './communities';
import { TrinityView, gateDescriptor } from './trinity';
import { ComposeCardPanel } from './compose-card';
import { IssuedLedger } from './issued';
import { liveSource, loadFaces, login, SessionRequiredError, emissaryPathForKind, type Alias, type CardFace, type CardReceivedEvent, type CoSignApproval, type DataSource, type FlowEvent, type IssuedCard, type KbView, type TrinityStatus, type LineageNode, type SchemaSummary, type EmissaryPathInfo, type ForgedEvidence, type MarkCandidate, type MarkClaimResult, type MarkStatus, type ReceiptRecord, type RecallResultView, type SpendApproval, type SpendReceipt, type TriageItem, type WitnessAttachment } from './warden';
import { mockSource } from './mock';
import { loadDecks, saveDecks, loadTableState, saveTableState, loadTheme, saveTheme, type Theme } from './local';

const source: DataSource = (import.meta.env.VITE_DATASOURCE as string | undefined) === 'live' ? liveSource : mockSource;
const IS_LIVE = source === liveSource;

// The AuthzTier the Table's session claims: STANDING on the home plane (decision #2) — clears
// PUBLIC/LOW faces, obsidian above. A live Signet step-up (production wiring) would raise this.
const SESSION_TIER = 1;

// Events that mean "the vault or queue changed underneath us" — refetch when they arrive. `card-received`
// (kebab, the Warden's SSE convention) fires when a counterparty passes us a card — refresh the inbound queue.
const REFRESH_EVENTS = new Set(['triage-confirmed', 'submission-stored', 'card-received', 'spend-requested', 'spend-settled', 'spend-declined']);

// Mark candidates the Table tracks — achievements over a saved-query kind. Small demo thresholds; the
// Warden re-counts on claim. (A Mark is claimed, never imposed — §5.)
const MARK_CANDIDATES: MarkCandidate[] = [
  { markName: 'Librarian', spec: { kind: 'document' }, threshold: 3 },
  { markName: 'Cartographer', spec: { kind: 'location' }, threshold: 2 },
];

export function App(): React.JSX.Element {
  const bus = useMemo(() => createBus(), []);
  // The Lattice's pact-gated seam (which vertex a card lights) — mock today; swap when the axes pact
  // lands, nothing else changes (Lattice-shell spec §2/§7). Local-only: no vertex ever leaves the app.
  const axes = useMemo(() => mockAxesSource(), []);
  const [snapshot, setSnapshot] = useState<WardenSnapshot | null>(null);
  const [faces, setFaces] = useState<Record<string, CardFace>>({});
  const [queue, setQueue] = useState<TriageItem[]>([]);
  // Cards passed from other Sovereigns' nodes — pending-inbound, born obsidian until accept.
  const [inbound, setInbound] = useState<CardReceivedEvent[]>([]);
  // Decks, the selected deck, and theme are client-side game-state (localStorage), not Warden data.
  const [decks, setDecks] = useState<Deck[]>(() => loadDecks());
  const [selectedDeck, setSelectedDeck] = useState<string | null>(() => loadTableState()?.openDecks[0] ?? null);
  const [savedAt, setSavedAt] = useState<string | null>(() => loadTableState()?.savedAt ?? null);
  const [marks, setMarks] = useState<MarkStatus[]>([]);
  const [issuedMarks, setIssuedMarks] = useState<Record<string, MarkClaimResult>>({});
  // The "issued by me" ledger — credentials the Sovereign has minted (mint → hold → pass → revoke).
  const [issued, setIssued] = useState<IssuedCard[]>([]);
  // KB Spaces (Communities) — which knowledge partitions exist + who's in them (the scoped spread comes from the snapshot).
  const [kbSpaces, setKbSpaces] = useState<KbView[]>([]);
  // The Sovereign's Trinity — Warden · Signet · Emissary — composed from the three status routes.
  const [trinity, setTrinity] = useState<TrinityStatus | null>(null);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  // Cards with a step-up reveal in flight (the member is approving on their Signet).
  const [revealing, setRevealing] = useState<Set<string>>(new Set());
  // Triage items whose confirm is in flight — a downgrade co-signs at the member's Signet (blocks).
  const [confirming, setConfirming] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<RecallResultView | null>(null);
  // A "Divine deeper" step-up (recall over MEDIUM+) is in flight — the member is approving on their Signet.
  const [deepening, setDeepening] = useState(false);
  // The forged evidence (a granted invocation's minted VC), and the invocation's in-flight/denied state.
  const [forged, setForged] = useState<ForgedEvidence | null>(null);
  const [forgeStatus, setForgeStatus] = useState<ForgeStatus | null>(null);
  // Send-side state for passing the forged evidence to a peer Sovereign.
  const [pass, setPass] = useState<PassStatus | null>(null);
  const [theme, setTheme] = useState<Theme>(() => loadTheme() ?? 'hearth');
  const [error, setError] = useState<string | null>(null);
  // The authenticated session member (live only). null = the Sovereign's default home view (no session).
  const [member, setMember] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  // A require-session node returned 401 on an unauthenticated read — render a login gate, not the Table.
  const [sessionRequired, setSessionRequired] = useState(false);
  // Which screen is showing: play surface, Contribute, Setup, Spend, Family (the invocation dashboard), or
  // Constellation (the same watch, spatial).
  const [view, setView] = useState<'table' | 'contribute' | 'setup' | 'spend' | 'family' | 'compose' | 'constellation' | 'communities' | 'trinity'>(() => {
    // Deep-linkable initial view (`?view=family`) — handy for sharing a tab and for rendering a specific view.
    const v = new URLSearchParams(window.location.search).get('view');
    return (['table', 'contribute', 'setup', 'spend', 'family', 'compose', 'constellation', 'communities', 'trinity'] as const).some((x) => x === v) ? (v as 'family') : 'table';
  });
  // Each Emissary path (text, image), for the Setup tab + the per-path Contribute gate.
  const [emissaries, setEmissaries] = useState<EmissaryPathInfo[]>([]);
  // Family spend governance: escalated spends awaiting the parent (the halt) + the receipts feed (observation).
  const [spendPending, setSpendPending] = useState<SpendApproval[]>([]);
  const [spendReceipts, setSpendReceipts] = useState<SpendReceipt[]>([]);
  // Invocation dashboard: the family's delegation lineage forest, pending co-signs to decide, and the A2A flow.
  const [lineage, setLineage] = useState<LineageNode[]>([]);
  const [coSigns, setCoSigns] = useState<CoSignApproval[]>([]);
  const [flow, setFlow] = useState<FlowEvent[]>([]);
  // Local named-DID directory (Keymaster aliases) — resolves DIDs → friendly names across the Family view.
  const [aliases, setAliases] = useState<Alias[]>([]);
  // The family roster — warden mailbox DID → agent name (addresses, never authorizes); names the live A2A flow.
  const [roster, setRoster] = useState<Alias[]>([]);
  // Registered credential types the Sovereign can issue (the Compose tab).
  const [schemas, setSchemas] = useState<SchemaSummary[]>([]);

  useEffect(() => {
    document.body.className = `theme-${theme}`;
  }, [theme]);

  // Pull the whole Warden surface: vault snapshot, every card's face (at the session tier), the queue,
  // and Mark progress. Decks/theme/table-state are client-side, not fetched here.
  const refresh = useCallback(async () => {
    // Snapshot first — it IS the gate. A require-session node 401s it → show the login gate and stop before
    // the other scoped reads (marks/claimable is session-gated through the same viewer; racing it in a
    // Promise.all would muddy which rejection we see).
    let snap: WardenSnapshot;
    try {
      snap = await source.snapshot();
    } catch (e) {
      if (e instanceof SessionRequiredError) {
        setSessionRequired(true);
        return;
      }
      throw e; // genuine failures propagate to the caller's catch
    }
    setSessionRequired(false);
    // Snapshot cleared → the rest of the scoped reads are safe to run together. Faces rebuilt fresh from
    // THIS snapshot's visible set (a session change leaves no prior-member residue — the map is replaced).
    const [q, mk, inb, faceMap, emi] = await Promise.all([
      source.triage(),
      source.claimableMarks(MARK_CANDIDATES),
      source.inbound(),
      loadFaces(source.faces, snap.vault, SESSION_TIER),
      source.emissaries(), // each path's identity (best-effort) — Setup lists them, Contribute gates per-path
    ]);
    setSnapshot(snap);
    setQueue(q);
    setMarks(mk);
    setInbound(inb);
    setFaces(faceMap);
    setEmissaries(emi);
    // Family spend surfaces — best-effort (a node without the spend endpoints just shows empty).
    const [sp, sr] = await Promise.all([
      source.spendPending().catch(() => [] as SpendApproval[]),
      source.spendReceipts().catch(() => [] as SpendReceipt[]),
    ]);
    setSpendPending(sp);
    setSpendReceipts(sr);
    // Invocation dashboard (§5 watch) — best-effort on the Sovereign/Signet plane (a node without it shows empty).
    const [lin, cos, flw, als, rst] = await Promise.all([
      source.lineage().catch(() => [] as LineageNode[]),
      source.coSignPending().catch(() => [] as CoSignApproval[]),
      source.flow().catch(() => [] as FlowEvent[]),
      source.aliases().catch(() => [] as Alias[]),
      source.roster().catch(() => [] as Alias[]),
    ]);
    setLineage(lin);
    setCoSigns(cos);
    setFlow(flw);
    setAliases(als);
    setRoster(rst);
    setSchemas(await source.schemas().catch(() => [] as SchemaSummary[]));
    setIssued(await source.issued().catch(() => [] as IssuedCard[]));
    setKbSpaces(await source.kbSpaces().catch(() => [] as KbView[]));
    setTrinity(await source.trinity().catch(() => null));
  }, []);

  const claimMark = useCallback(async (candidate: MarkCandidate) => {
    try {
      const result = await source.claimMark(candidate);
      setIssuedMarks((prev) => ({ ...prev, [candidate.markName]: result }));
      setMarks(await source.claimableMarks(MARK_CANDIDATES));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    void refresh().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [refresh]);

  // Restore a persisted session — a bearer token in sessionStorage survives a reload within the tab.
  useEffect(() => {
    if (!IS_LIVE) return;
    void login.whoami().then((w) => { if (w) setMember(w.did); }).catch(() => undefined);
  }, []);

  // ── Control-plane login (live only). The browser stays keyless: it relays the Warden's challenge to the
  // member's Signet, which signs it after the member approves (PIN) on their own approver. `authenticate`
  // blocks on that human step, so the button shows an "approve on your Signet" pending state meanwhile.
  const logIn = useCallback(async () => {
    setLoggingIn(true);
    setError(null);
    try {
      const r = await login.authenticate();
      if ('declined' in r) {
        setError('login declined at the Signet');
        return;
      }
      setMember(r.did);
      await refresh(); // re-fetch scoped, server-side, to the session member
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoggingIn(false);
    }
  }, [refresh]);

  const logOut = useCallback(async () => {
    try {
      await login.logout();
    } finally {
      setMember(null);
      await refresh();
    }
  }, [refresh]);

  // `card:reveal` marks a card for the flip-in animation. The bus is the kernel seam a future Lattice
  // (P2) folds over; here it drives the booster-pack reveal.
  useEffect(() => bus.on('card:reveal', ({ cardId }) => setRevealed((prev) => new Set(prev).add(cardId))), [bus]);

  // Live stream: a new observation (submission-stored) or a confirm elsewhere means refetch. Re-subscribe
  // on `member` change so the SSE carries the session token (audience filter) after a login/logout.
  useEffect(() => source.subscribe((e) => {
    if (REFRESH_EVENTS.has(e.type)) void refresh().catch(() => undefined);
  }), [refresh, member]);
  // The family WATCH stream — a new flow/lineage frame re-reads the dashboard so it animates as the family talks live.
  useEffect(() => source.subscribeWatch(() => void refresh().catch(() => undefined)), [refresh]);

  const confirm = useCallback(
    async (item: TriageItem, sensitivity: number) => {
      // Confirming below the artefact's stored (fail-safe) sensitivity is a declassification — the Warden
      // now co-signs it at the owner's Signet (blocks). On decline/timeout the confirm throws and the item
      // stays quarantined; we re-enable the card and surface why.
      setConfirming((p) => new Set(p).add(item.artefactId));
      setError(null);
      try {
        await source.confirmTriage(item.artefactId, sensitivity);
        bus.emit('card:reveal', { cardId: item.artefactId }); // kernel event on confirm
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setConfirming((p) => {
          const n = new Set(p);
          n.delete(item.artefactId);
          return n;
        });
      }
    },
    [bus, refresh],
  );

  const confirmAll = useCallback(async () => {
    try {
      for (const item of queue) {
        await source.confirmTriage(item.artefactId, item.proposedSensitivity);
        bus.emit('card:reveal', { cardId: item.artefactId });
      }
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [queue, bus, refresh]);

  // Accept a passed card: the Warden imports it into the vault (verify already happened at delivery, in a
  // DMZ), it leaves the inbound queue, and the imported card flips into the spread via `card:reveal`.
  const acceptInbound = useCallback(
    async (evt: CardReceivedEvent) => {
      try {
        await source.acceptCard(evt.credentialDid);
        bus.emit('card:reveal', { cardId: evt.credentialDid });
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [bus, refresh],
  );

  // Decline an inbound card — fail-closed, nothing enters the vault; it leaves the queue.
  const declineInbound = useCallback(
    async (evt: CardReceivedEvent) => {
      try {
        await source.declineCard(evt.credentialDid);
        await refresh();
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [refresh],
  );

  // Reveal an obsidian MEDIUM+ card: request its face on demand. The Warden turns this into a REAL step-up
  // to the member's Signet (server-side; the client tier is ignored), escalated to the card's REQUIRED tier
  // — MEDIUM→CHALLENGE, HIGH→HUMAN, SEALED→MULTIFACTOR (Hearthold `5712cd1`). On approval the face returns
  // granted and flips in; a decline/refusal stays obsidian with the Warden's reason. Face state only (never
  // persisted, G2); a later refresh re-gates it.
  const revealCard = useCallback(
    async (item: VaultItem) => {
      setRevealing((prev) => new Set(prev).add(item.id));
      setError(null);
      try {
        // Request at the top tier: the live Warden ignores it and runs the real step-up; the mock reads it
        // as clearance so a MEDIUM demo card reveals.
        const face = await source.faces.getCardFace(item.id, 4);
        setFaces((prev) => ({ ...prev, [item.id]: face }));
        if (face.granted) bus.emit('card:reveal', { cardId: item.id });
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setRevealing((prev) => {
          const next = new Set(prev);
          next.delete(item.id);
          return next;
        });
      }
    },
    [bus],
  );

  // Decks persist to browser storage (client-side game-state) — upsert by name, discrete edits.
  const createDeck = useCallback((deck: Deck) => {
    setDecks((prev) => {
      const next = [...prev.filter((d) => d.name !== deck.name), deck];
      saveDecks(next);
      return next;
    });
  }, []);

  const deleteDeck = useCallback((name: string) => {
    setDecks((prev) => {
      const next = prev.filter((d) => d.name !== name);
      saveDecks(next);
      return next;
    });
    setSelectedDeck((cur) => (cur === name ? null : cur));
  }, []);

  const pickTheme = useCallback((t: Theme) => {
    setTheme(t);
    saveTheme(t);
  }, []);

  // Explicit "Save Table" gesture — a session snapshot of the arrangement (decision #8; never a
  // per-gesture motion log). Placements await the spatial drag surface (P2); openDecks captures the
  // open deck today.
  const saveTable = useCallback(() => {
    const state: TableState = {
      version: 1,
      savedAt: new Date().toISOString(),
      placements: [],
      openDecks: selectedDeck ? [selectedDeck] : [],
    };
    saveTableState(state);
    setSavedAt(state.savedAt);
  }, [selectedDeck]);

  // ── Divination → Forge → Burn ─────────────────────────────────────────────
  const divine = useCallback(async () => {
    const q = query.trim();
    if (!q) return;
    try {
      const result = await source.divine(q);
      setDraft(result);
      setForged(null); // a fresh divination clears any prior forge
      setForgeStatus(null);
      setPass(null);
      bus.emit('query:divine', { query: q });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }, [query, bus]);

  // Re-run the divination over sensitive content: request the top band (the Warden ceilings the answer to
  // whatever the step-up actually clears). Blocks on the member's Signet tap — same UX as a card reveal.
  const divineDeeper = useCallback(async () => {
    if (!draft) return;
    setDeepening(true);
    setError(null);
    try {
      const result = await source.divine(draft.query, 4);
      setDraft(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeepening(false);
    }
  }, [draft]);

  // Forge = a capability INVOCATION through the delegated Emissary (`:4312/api/invoke`) — the keyless browser can't
  // sign it. Blocks while the Warden gets the owner's consent-discharge at the Signet (MEDIUM+/SEALED), so the button
  // shows "Forging… approve on your Signet". Returns a minted evidence VC (txn burned) or a `denied` reason.
  // A self-forge: a proof's audience is fixed by the Emissary's capability grant, never chosen here. Peer sharing is
  // a pass-time choice (readable) on the ScrollCard.
  const forge = useCallback(async () => {
    if (!draft) return;
    const kind = draft.citations[0]?.kind ?? 'location';
    setForged(null);
    setPass(null);
    setError(null);
    setForgeStatus({ phase: 'invoking' });
    try {
      const res = await source.invoke({ action: 'prove', claim: draft.answer, kind });
      if (res.status === 'granted') {
        const evidence: ForgedEvidence = {
          claim: draft.answer,
          kind,
          credentialDid: res.credentialDid,
          schemaDid: res.schemaDid,
          ...(res.graph !== undefined ? { graph: res.graph } : {}),
          at: new Date().toISOString(),
        };
        setForged(evidence);
        setForgeStatus(null);
        bus.emit('scroll:forge', { attestationId: res.credentialDid });
      } else {
        // A `denied` is a first-class outcome (consent declined / no discharge channel / ceiling) — not an error banner.
        setForgeStatus({ phase: 'denied', reason: res.reason });
      }
    } catch (e) {
      setForgeStatus({ phase: 'denied', reason: e instanceof Error ? e.message : String(e) });
    }
  }, [draft, bus]);

  // Pass the forged evidence to a peer Sovereign — the Warden delivers over DIDComm; the co-sign fires server-side
  // at the member's Signet during the call. "Sent ≠ gone": the sender keeps the evidence.
  const passEvidence = useCallback(
    async (toDid: string, readable: boolean) => {
      if (!forged?.credentialDid || !toDid) return;
      setPass({ phase: 'passing' });
      try {
        // `readable` seals the claims to the peer (a bigger disclosure the co-sign names); default is provenance.
        const { ack } = await source.passCard({ toDid, credentialDid: forged.credentialDid, ...(readable ? { readable: true } : {}) });
        setPass({ phase: 'done', ack });
      } catch (e) {
        setPass({ phase: 'error', message: e instanceof Error ? e.message : String(e) });
      }
    },
    [forged],
  );

  // Contribute a member-authored observation → the Warden classifies + stores it born-obsidian → it lands
  // in the Triage tray for the member to confirm at a sensitivity (the existing reveal loop). No bus event
  // here: the reveal fires `card:reveal` when the member confirms it out of triage, not on contribution.
  const contribute = useCallback(
    async (kind: string, text: string, attachment?: WitnessAttachment): Promise<ReceiptRecord> => {
      const receipt = await source.contribute(kind, text, attachment);
      await refresh(); // the Emissary's submission surfaces as a born-obsidian item in the Triage tray
      return receipt;
    },
    [refresh],
  );

  // Authorize an Emissary to submit — the Sovereign co-signs at the Signet (blocks). Then refresh so the
  // new delegation shows in Setup and unlocks Contribute.
  const authorizeEmissary = useCallback(
    async (emissaryDid: string): Promise<void> => {
      await source.authorizeEmissary(emissaryDid);
      await refresh();
    },
    [refresh],
  );

  // Grant a delegated Emissary a forge (invocation) capability: authorize-capability at the Signet (blocks on the
  // owner's PIN) → hand the granted VC to the Emissary via accept-capability, so it can drive the Oracle's Forge.
  const grantForgeCapability = useCallback(async (emissaryDid: string): Promise<void> => {
    const res = await source.authorizeCapability({ emissaryDid });
    if (!res.granted) throw new Error('the capability grant was declined at your Signet');
    await source.acceptCapability(res.credentialDid);
  }, []);

  // Decline an escalated agent spend — fail-closed, no PIN (Option 1: approve + PIN live at the Signet). Then
  // refresh so it moves from the halt into the receipts feed.
  const declineSpend = useCallback(
    async (id: string): Promise<void> => {
      await source.declineSpend(id);
      await refresh();
    },
    [refresh],
  );

  // Invocation dashboard governance. Revoke a capability hop (fail-closed at next use) — a Sovereign act that never
  // grants, so it's safe from the Table. Decline a co-sign — fail-closed, no PIN (Option 1); approve lives at the Signet.
  const revokeCapability = useCallback(
    async (credentialDid: string): Promise<void> => {
      await source.revokeCapability(credentialDid);
      await refresh();
    },
    [refresh],
  );
  const declineCoSign = useCallback(
    async (id: string): Promise<void> => {
      await source.declineCoSign(id);
      await refresh();
    },
    [refresh],
  );
  // Compose + send a prompt-card to a family agent, then refresh; a follow-up refresh picks up the recipient electing
  // to pass work onward (near-real-time) — the forward hop + its co-sign land in the flow / co-sign pane.
  const sendPrompt = useCallback(
    async (toDid: string, text: string): Promise<void> => {
      await source.sendPrompt(toDid, text);
      await refresh();
      setTimeout(() => void refresh(), 1800);
    },
    [refresh],
  );
  // Issue a credential the Sovereign asserts (schema-driven). The daemon signs as the session Sovereign; refresh so the
  // issued card shows in the vault. Returns the VC DID.
  const issueCard = useCallback(
    async (schemaDid: string, subjectDid: string, claims: Record<string, unknown>): Promise<string> => {
      const did = await source.issueCard(schemaDid, subjectDid, claims);
      await refresh();
      return did;
    },
    [refresh],
  );
  // Revoke a credential the Sovereign issued — fail-closed at the next verify. Refresh so the ledger reflects it.
  const revokeIssuedCard = useCallback(
    async (credentialDid: string): Promise<void> => {
      try {
        await source.revokeIssued(credentialDid);
        setIssued(await source.issued().catch(() => [] as IssuedCard[]));
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [],
  );
  // DID → friendly name: local aliases first, then the family roster (warden mailbox DIDs), else the short DID.
  const nameOf = (did: string): string => aliases.find((a) => a.did === did)?.name ?? roster.find((r) => r.did === did)?.name ?? shortDid(did);
  // Who you can address = the named directory + the roster + the lineage holders (aliases win).
  const familyRecipients = (() => {
    const m = new Map<string, string>();
    roster.forEach((r) => m.set(r.did, r.name));
    aliases.forEach((a) => m.set(a.did, a.name));
    const walk = (ns: LineageNode[]): void => ns.forEach((n) => { if (!m.has(n.holder)) m.set(n.holder, n.holderName ?? shortDid(n.holder)); walk(n.children); });
    walk(lineage);
    return [...m].map(([did, name]) => ({ did, name }));
  })();

  // Per-path Contribute gate: is the Emissary that witnesses THIS kind reachable AND authorized (its DID is in
  // the Warden's delegation record)? `image` routes to the image Emissary, text kinds to the text one.
  const emissaryReady = useCallback(
    (kind: string): boolean => {
      const path = emissaryPathForKind(kind);
      const emi = emissaries.find((e) => e.path === path);
      const authorized = new Set((snapshot?.delegations ?? []).map((d) => d.subjectDid));
      return !!emi?.status && authorized.has(emi.status.identity.did);
    },
    [emissaries, snapshot],
  );

  // A selected deck filters the spread to its matching cards; meters still count over the full vault.
  const activeDeck = decks.find((d) => d.name === selectedDeck) ?? null;
  const shown = snapshot ? (activeDeck ? snapshot.vault.filter((v) => deckMatches(activeDeck.spec, v)) : snapshot.vault) : [];

  // The Lattice reads the whole collection's card ids (refs only — never faces). Vertices freshly lit
  // THIS session (via `card:reveal`) drive the ignite pulse — the reveal's second audience.
  const cardRefs = useMemo(() => snapshot?.vault.map((v) => v.id) ?? [], [snapshot]);
  const ignited = useMemo(() => {
    const s = new Set<number>();
    for (const id of revealed) {
      const v = axes.vertexOf(id);
      if (v !== null) s.add(v);
    }
    return s;
  }, [revealed, axes]);

  // A require-session node refused an unauthenticated read: the login IS the front door. Gate the whole
  // Table — no frames, no metadata — until identity is proven. (Hearthold's require-session mode.)
  if (IS_LIVE && sessionRequired && !member) {
    return (
      <div className="app">
        <header>
          <h1>
            Sevenfold <small>The Table · live</small>
          </h1>
        </header>
        <section className="login-gate">
          <p className="gate-lead">This Table requires a session.</p>
          <p className="gate-sub">Log in as a member — approve on your Signet. Nothing is shown until identity is proven.</p>
          <button className="login-btn" onClick={() => void logIn()} disabled={loggingIn}>
            {loggingIn ? 'Approve on your Signet…' : 'Log in'}
          </button>
          {error && <p className="error">{error}</p>}
        </section>
      </div>
    );
  }

  return (
    <div className="app">
      {/* An unmissable banner when the Table is on the MOCK source — every card/identity/posture below is
          FABRICATED demo data, not the real node. Aegis flagged (2026-08-27) that a subtle "demo vault"
          subtitle lets fake-but-healthy-looking data pass for real — the same identity-confusion class the
          whole project guards. Loud by design; disappears entirely on VITE_DATASOURCE=live. */}
      {!IS_LIVE && (
        <div className="mock-banner" role="status">
          ⚠ Demo data — this is the <b>mock source</b>, not a live node. Every card, identity, and Signet
          posture shown is <b>fabricated</b>. Run with <code>VITE_DATASOURCE=live</code> for real data.
        </div>
      )}
      <header>
        <h1>
          Sevenfold <small>The Table {IS_LIVE ? '· live' : '· demo vault'}</small>
        </h1>
        <div className="header-controls">
          {IS_LIVE &&
            (member ? (
              <span className="member-badge" title={member}>
                <span aria-hidden="true">◈</span> {member.slice(0, 12)}…{member.slice(-6)}
                {/* The authenticating gate — proof-of-human (PIN) vs proof-of-agent (self-approval). Distinct
                    chrome; an agent session must NEVER be mistaken for the human PIN path (surface B). Read
                    from the session's own Signet gateMode (the Trinity we already fetched), never asserted. */}
                {(() => {
                  const gate = gateDescriptor(trinity?.signet);
                  return gate.mode === 'unknown' ? null : <span className={`gate-chip gate-${gate.mode}`} title={gate.label}>{gate.mode === 'human' ? 'proof-of-human' : 'agent-authed'}</span>;
                })()}
                <button className="logout-btn" onClick={() => void logOut()}>
                  Log out
                </button>
              </span>
            ) : (
              <button className="login-btn" onClick={() => void logIn()} disabled={loggingIn} title="Log in as a member — approve on your Signet">
                {loggingIn ? 'Approve on your Signet…' : 'Log in'}
              </button>
            ))}
          <button className="save-table" onClick={saveTable} title={savedAt ? `last saved ${new Date(savedAt).toLocaleTimeString()}` : 'not yet saved'}>
            Save Table{savedAt ? ' ✓' : ''}
          </button>
          <div className="theme-toggle">
            <button className={theme === 'hearth' ? 'active' : ''} onClick={() => pickTheme('hearth')}>
              Hearth
            </button>
            <button className={theme === 'ledger' ? 'active' : ''} onClick={() => pickTheme('ledger')}>
              Ledger
            </button>
            <button className={theme === 'dungeon' ? 'active' : ''} onClick={() => pickTheme('dungeon')}>
              Dungeon
            </button>
          </div>
        </div>
      </header>

      <nav className="table-nav">
        <button className={view === 'table' ? 'active' : ''} onClick={() => setView('table')}>
          Table
        </button>
        <button className={view === 'contribute' ? 'active' : ''} onClick={() => setView('contribute')}>
          Contribute
        </button>
        <button className={view === 'setup' ? 'active' : ''} onClick={() => setView('setup')}>
          Setup
        </button>
        <button className={view === 'spend' ? 'active' : ''} onClick={() => setView('spend')}>
          Spend{spendPending.length > 0 && <span className="halt-count">{spendPending.length}</span>}
        </button>
        <button className={view === 'family' ? 'active' : ''} onClick={() => setView('family')}>
          Family{coSigns.length > 0 && <span className="halt-count">{coSigns.length}</span>}
        </button>
        <button className={view === 'constellation' ? 'active' : ''} onClick={() => setView('constellation')}>
          Constellation
        </button>
        <button className={view === 'communities' ? 'active' : ''} onClick={() => setView('communities')}>
          Communities
        </button>
        <button className={view === 'trinity' ? 'active' : ''} onClick={() => setView('trinity')}>
          Trinity
        </button>
        <button className={view === 'compose' ? 'active' : ''} onClick={() => setView('compose')}>
          Compose
        </button>
      </nav>

      {error && <p className="error">Warden error: {error}</p>}

      {view === 'contribute' && (
        <ContributePanel
          onContribute={contribute}
          onClassify={(k, t) => source.classify(k, t)}
          needsLogin={IS_LIVE && !member}
          emissaryReady={emissaryReady}
        />
      )}

      {view === 'setup' && (
        <SetupPanel emissaries={emissaries} delegations={snapshot?.delegations ?? []} onAuthorize={authorizeEmissary} onGrantCapability={grantForgeCapability} needsLogin={IS_LIVE && !member} />
      )}

      {view === 'spend' && (
        <SpendPanel pending={spendPending} receipts={spendReceipts} onDecline={declineSpend} needsLogin={IS_LIVE && !member} />
      )}

      {view === 'family' && (
        <FamilyDashboard forest={lineage} coSigns={coSigns} flow={flow} recipients={familyRecipients} nameOf={nameOf} onSend={sendPrompt} onRevoke={revokeCapability} onDeclineCoSign={declineCoSign} />
      )}

      {view === 'constellation' && (
        // `selfDid` MUST be a DID, never a name match: the status/roster `name` field is the software ROLE
        // ("hearthold-warden"), identical across every family — only the DID identifies who you are (Aegis,
        // 2026-08-24; same class IDENTITY.md guards). Prefer the authenticated session DID (whoami); fall
        // back to the roster's Sevenfold *DID* only for the no-session mock.
        <Constellation forest={lineage} flow={flow} nameOf={nameOf} onRevoke={revokeCapability} selfDid={member ?? roster.find((r) => r.name === 'Sevenfold')?.did} />
      )}

      {view === 'communities' && (
        <CommunitiesView spaces={kbSpaces} vault={snapshot?.vault ?? []} faces={faces} sessionDid={snapshot?.status.sessionDid ?? null} nameOf={nameOf} />
      )}

      {view === 'trinity' && <TrinityView trinity={trinity} nameOf={nameOf} />}

      {view === 'compose' && (
        <>
          <ComposeCardPanel schemas={schemas} recipients={familyRecipients} onFetchSchema={(did) => source.schema(did)} onIssue={issueCard} live={IS_LIVE} />
          <IssuedLedger issued={issued} onRevoke={revokeIssuedCard} nameOf={nameOf} />
        </>
      )}

      {view === 'table' && (
      <>
      <section className="oracle">
        <form
          className="divine-bar"
          onSubmit={(e) => {
            e.preventDefault();
            void divine();
          }}
        >
          <input placeholder="Ask your vault…  (e.g. where did I have lunch yesterday?)" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="submit">Divine</button>
        </form>
        {(draft || forged) && (
          <div className="oracle-cards">
            {draft && (
              <DivinationCard
                draft={draft}
                onForge={() => void forge()}
                onDeepen={!IS_LIVE || member ? () => void divineDeeper() : undefined}
                deepening={deepening}
                forgeReady={!IS_LIVE || emissaries.some((e) => e.path === 'text' && !!e.status)}
                forgeStatus={forgeStatus}
              />
            )}
            {forged && (
              <ScrollCard
                forged={forged}
                onPass={(toDid, readable) => void passEvidence(toDid, readable)}
                pass={pass}
              />
            )}
          </div>
        )}
      </section>

      {inbound.length > 0 && (
        <section className="triage-tray inbound-tray">
          <div className="tray-head">
            <h2>Passed to you — {inbound.length} inbound</h2>
          </div>
          <div className="spread">
            {inbound.map((evt) => (
              <InboundCard key={evt.credentialDid} evt={evt} onAccept={() => void acceptInbound(evt)} onDecline={() => void declineInbound(evt)} />
            ))}
          </div>
        </section>
      )}

      {queue.length > 0 && (
        <section className="triage-tray">
          <div className="tray-head">
            <h2>Triage — {queue.length} obsidian</h2>
            <button className="confirm-all" onClick={() => void confirmAll()} title="Each declassification is co-signed at your Signet — expect an approval per card">
              Confirm all (as proposed)
            </button>
          </div>
          <div className="spread">
            {queue.map((item) => (
              <TriageCard key={item.artefactId} item={item} onConfirm={(s) => void confirm(item, s)} pending={confirming.has(item.artefactId)} />
            ))}
          </div>
        </section>
      )}

      <div className="body">
        <div className="sidebar">
          <DecksPanel
            decks={decks}
            vault={snapshot?.vault ?? []}
            selected={selectedDeck}
            onSelect={setSelectedDeck}
            onCreate={createDeck}
            onDelete={deleteDeck}
          />
          <MarksPanel candidates={MARK_CANDIDATES} statuses={marks} issued={issuedMarks} onClaim={(c) => void claimMark(c)} />
          <LatticePanel cardRefs={cardRefs} axes={axes} ignited={ignited} />
        </div>

        <main className="spread">
          {shown.map((item) => {
            const f = faces[item.id];
            // Offer a step-up reveal for an obsidian MEDIUM+ card, but only where a session exists to step up
            // to: live+logged-in, or the mock (which simulates the approval).
            const canReveal = item.sensitivity >= 2 && !f?.granted && (!IS_LIVE || !!member);
            return (
              <Card
                key={item.id}
                item={item}
                face={f}
                revealing={revealed.has(item.id)}
                onReveal={canReveal ? () => void revealCard(item) : undefined}
                revealPending={revealing.has(item.id)}
                gateMode={trinity?.signet?.gateMode}
              />
            );
          })}
          {snapshot && shown.length === 0 && (
            <p className="empty">{activeDeck ? 'No cards match this deck yet.' : 'The vault is empty.'}</p>
          )}
        </main>
      </div>
      </>
      )}

      <footer className="legend">
        <span><i className="dot s-public" /> PUBLIC</span>
        <span><i className="dot s-low" /> LOW</span>
        <span><i className="dot s-medium" /> MEDIUM</span>
        <span><i className="dot s-high" /> HIGH</span>
        <span><i className="dot s-sealed" /> SEALED</span>
      </footer>
    </div>
  );
}
