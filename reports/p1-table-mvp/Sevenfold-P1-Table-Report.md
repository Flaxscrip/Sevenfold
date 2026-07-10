# Sevenfold — The Table (P1 MVP)

**A walkthrough for PrivacyMage · 2026-07-08**

Sevenfold is a card-game interface over **Hearthold**: every artefact in your vault renders as a **Card** whose frame *is* its real metadata — sensitivity is the frame colour, veracity is the border, the seal is the confirmation state. It makes curating and querying your own 7th Capital feel like collecting and playing a great card game, while every gesture stays inside the privacy model we've built together.

This is **Phase 1 — the Table**: the Sovereign's desktop surface, where they see their whole constellation of data, flip newly-witnessed cards out of quarantine, and organise them into decks. The screenshots below are the running app (`apps/table`) against a demo vault. Everything shown is driven by the **real Hearthold control contract** — the same endpoints and types the live Warden serves.

> A note on language, honouring our shared discipline: Sevenfold discloses through **salted-Merkle selective disclosure and elision** — never "ZK." And it **never emits a score** — progression is a constellation, standing is a disclosed predicate.

---

## 1 · Born obsidian — triage *is* the reveal

![The Table: triage tray above, the revealed spread below, decks at left](img/01-triage-hearth.png)

Every freshly-witnessed card enters the vault **face-down in an obsidian frame** (`DEFAULT_SENSITIVITY = SEALED`). The **Triage tray** at the top holds two such cards, fully obsidian: no face, no border, no value hints — only the Scribe's proposed sensitivity, its extracted tags, and a plain-language reason. The booster-pack moment *is* the security model: nothing is classified until the Sovereign confirms it.

The **spread** below shows already-confirmed cards across the whole sensitivity ladder, and this single frame tells the entire privacy story:

- Two **PUBLIC** documents (parchment frame) show their faces — *The Hitchhiker's Guide to the Galaxy*, *Dune*.
- A **LOW** location (green) shows its face — *Café Trieste*.
- A **MEDIUM** location (blue) is present but its **face stays obsidian** — the session hasn't stepped up to the tier that clears it.
- A **SEALED** browsing card (obsidian) shows **only its sealed frame** — no face, no border, no badge.

That last point is the binding guardrail **G1**: on a hidden card, even a *derived* visual — a rarity border, a royal marker, an axis pip — is itself a disclosure ("this hidden card is a high-value, human-approved credential"). So a sealed card renders its seal state and nothing else. This is enforced in exactly one place in the code (`displayVeracity()`), and locked by an automated test.

---

## 2 · The reveal — the Sovereign flips the card

![After confirming: the tray clears, the spread grows, deck meters climb](img/02-revealed.png)

Confirming a quarantined card — accepting the Scribe's proposal or overriding it — flips it into the spread with a booster-pack animation and fires a `card:reveal` event on the kernel bus (the feed a future progression **Lattice** folds over). The tray empties; *All cards* climbs to 7; the *Library* deck meter ticks to 4.

Note the two just-confirmed cards: *Neuromancer*, confirmed **PUBLIC**, reveals its face immediately; the lease, confirmed **MEDIUM**, joins the vault but its face stays **obsidian** at the current tier. The classification is the Sovereign's, and the ladder is honoured the instant it's set. *The Scribe proposes; the Sovereign disposes.*

---

## 3 · Decks — saved queries, never copies

![The Library deck selected: the spread filters to its four documents](img/03-library-deck.png)

A **Deck** is *a saved query with a disclosure policy* — a "Library", a "Travels 2026" — **not a copy of data**. Selecting one filters the spread to the cards its query matches; the meter is the collector count. Each deck wears its policy as chips (`≤ LOW`, `ATTESTATION`) — but a deck policy can only ever *tighten* disclosure. The Warden enforces the real ceiling regardless of what any deck says; deck policy is client convenience, never authority.

---

## 4 · Themes — restyle, never remap

![The same vault under the Ledger theme — fully restyled, identical meaning](img/04-ledger.png)

The same cards, the same selection, one click later in the **Ledger** theme: light, sans-serif, blue accent, a `✓` seal glyph instead of `❖`. Everything *looks* different; nothing *means* different. Same cards obsidian, same sensitivity frames, same tier-gated MEDIUM, same `COMMON` tiers. A theme is a cosmetic pack over an invariant token contract — it may restyle every token but **remap or hide none**, and every token keeps a text/icon form so meaning never rides on colour alone. This is not a convention we hope holds; it's an automated check that renders the vault under both themes and fails the build if the semantics diverge.

---

## 5 · The crafting ladder — Divination → Forge → Burn

![A divination forged into a single-use Attestation scroll](img/06-forged-scroll.png)

Ask your vault a question and you get a **Divination**: a free, local recall answer rendered as an *unsealed draft* — dashed frame, no seal, its citations listed, labelled **machine-derived · never leaves the house**. It is fallible by construction and says so ("a merchant receipt would strengthen it"). It is *never* a verifiable claim on its own, and it never crosses the boundary.

When an answer matters, pay the ritual cost: **Forge** it. The draft's citations become the evidence spec; the Warden assembles a provenance graph, steps up for proof-of-human on anything sensitive, and mints an **Attestation scroll** — here `WITNESSED`, backed by two cross-witnessed location observations under a committed Merkle root, **single-use**, and **valid until** a near expiry. This is the crafting ladder: *ask freely; forge when it counts.*

![Presented once, the scroll burns; a replay is refused](img/07-burned.png)

And then it **burns**. Presenting the scroll to a verifier succeeds exactly once; the single-use `txn` refuses every replay, and the card greys out — spent. Better evidence forges a better scroll next time; the weak one is gone. This is the protocol-level embodiment of the design law **scrolls burn, decks remain**: external disclosures are ephemeral and expiring by construction, while the vault — and the decks you've curated over it — are forever.

---

## 6 · Marks — achievements as credentials, *never a score*

![Confirming documents crosses a threshold; the Sovereign claims a Warden-issued Mark](img/09-mark-earned.png)

Progression is collected, not scored. As the Sovereign confirms cards, the **Marks** panel tracks progress toward each achievement — *Librarian* over documents, *Cartographer* over locations. When a count crosses its threshold, the Sovereign may **claim** the Mark; the **Warden re-counts** (it never trusts a client's number) and issues a verifiable credential — *"✦ earned — Warden-issued"*. A Mark is a discrete, provable thing you hold, not a number on a leaderboard, and it is **axes-free** until the pact lands. This is *never a score* made concrete: the Warden emits credentials and predicates, never an aggregate.

---

## What every element decodes to

The card *is* the data; the frame *is* the metadata. Nothing is decorative:

| Element | Real Hearthold field |
|---|---|
| Frame colour | `Artefact.sensitivity` — PUBLIC · LOW · MEDIUM · HIGH · SEALED |
| Face-down obsidian | `DEFAULT_SENSITIVITY = SEALED` + `needsHumanConfirmation` (quarantine) |
| Face (content) | hydrated transiently through the Warden's release decision — held for render only, **never cached** |
| Veracity border | *derived* by `veracityOf()` (common → mythic, + royal), **never stored** |
| Seal | classification complete (solid) · pending (dashed) · Signet-cosigned (wax) |
| Type line | `Artefact.kind` (`WitnessKind`) |
| Timestamp | `observedAt` (life) vs `storedAt` (vault) |
| *(Six axis pips)* | *City Key vertex — reserved, deliberately dark in P1 (see below)* |

---

## Design lineage — what each tradition contributed

Sevenfold is a confluence. It invents very little; it *composes* work that already exists, and that composition is the point.

### Privacy Is Value Model / City of Mages — *the spine*
The whole architecture inherits PVM's founding separation: **separate the custodian of data from the agent that acts in the world, so neither alone can reconstruct the whole.** The Warden protects ⊥ the Witness projects ⊥ the Sovereign decides. From it come: *born obsidian*; the release decision every downward call must cross; the disclosure ladder (STANDING → CHALLENGE → HUMAN → MULTIFACTOR); *never a score*; guardrail **G1** (derived metadata is a disclosure); and the newest decision this phase forced us to make explicit —

> **The Table is the Sovereign's admin interface to the Warden, but it is a control-plane *client*, never the key.** It's a lens and a remote control over the whole constellation. Data-plane acts (arranging cards, saving decks, snapshotting the table) are signed **Warden-side** — the Warden already custodies that data; the browser never holds a wallet. Authority-bearing acts (signing a Ruleset, co-signing a sensitive disclosure, authorising a Witness's scope) still route to the **Signet** proof-of-human ceremony. The root key never co-locates with the data on the home plane. PVM holds.

### Game of 42 / the City Key — *the axes, held in trust*
The card's six pips are **City Key axes** — a 6-bit value, one vertex of the 64-vertex Spellweb lattice, byte-exact with the `game42 ↔ hearthold ↔ soulbis` κ canon. They are the seam to progression (the P2 Lattice) and to guild Keys (Warband). **In P1 they are deliberately dark.** A 6-bit vertex forged from a life is a compact profile — "a score by another name" if mishandled — so the axes are held in trust pending our pact: forged **locally only**, disclosed **per-vertex through the release decision**, and **never** presented as a standing 6-D profile. The token contract reserves their place; the pact lights them. This is the highest-stakes decision on the board, and it's yours and ours to make together.

### Spellweb — *the web, and the aesthetic*
Spellweb's knowledge-graph-of-concepts gives Sevenfold two things: the **constellation** visual language, and the **Storyteller** (P4) — a *narrative graph over cards and Sovereigns*. A Story binds cards into meaning by **reference, not copy**; unrevealed cards render as obsidian placeholders ("a card is here; its owner hasn't shown it to you"); stories interlink across Sovereigns, each disclosing its own cards under its own policy. The federated Spellweb: public topology, per-owner disclosure.

### HyperCard — *the runtime is the authoring tool*
The card/stack model, and the coming **Grimoire** (P3): small "cantrips" attached to kernel events, written in a HyperTalk-like DSL. Readable-as-English scripts aren't nostalgia here — they're a **security property**: the Scribe drafts a cantrip, and the Sovereign can actually *read* what they're approving at the Signet before granting it capabilities. The interpreter is the compute boundary; the Warden bounds each cantrip's disclosure at its signed Ruleset (guardrail **G4**, already built kernel-side).

### The Decentralized Trust Graph — *the guild rails, consumed not reinvented*
VMC (membership), VIC (invitation), VEC (endorsement), VWC (witnessed), RCard (contact) are already live on the Archon node. **Warband** (P5, the guild demo) composes them — a member's RCard is their card face, a raid record is a cross-witnessed card that derives to Rare, standings are disclosed Marks and predicates, never a leaderboard number.

### Hearthold & Archon — *the kernel and the ground*
Hearthold supplies the trust kernel this entire Table stands on: the vault, the on-device classifier (born-obsidian, fail-safe SEALED), recall (**Divinations**), evidence graphs and single-use `txn` (**Attestation scrolls that burn on play**), and Sovereign-signed, Signet-governed **Rulesets**. This phase, the Hearthold side shipped and live-tested the four endpoints the Table consumes — **card-face hydration, triage, Warden-issued Marks, and scroll-burn** — with governor-pinning so a compromised Warden can't self-sign its own law. Underneath, **Archon** (`did:cid`, Keymaster, DIDComm v2, VC 2.0, encrypted Vaults, groups, polls) is the ground everything is anchored to.

---

## Privacy posture — the guardrails, demonstrated not asserted

| | Guardrail | In this build |
|---|---|---|
| **G1** | Obsidian shows only the seal | The SEALED and tier-gated cards render seal-only; enforced in `displayVeracity()`, locked by an automated theme-invariance test |
| **G2** | The Table holds refs, never faces | Faces hydrate transiently through the Warden and live only in render state — never written to disk, never cached |
| **G4** | Cantrip ceilings Warden-enforced | The Warden's actor-authorization primitive bounds any contained actor at its active Ruleset (P3-ready) |
| **G5** | No ZK vocabulary | Disclosure is salted-Merkle selective disclosure + elision, in code and in copy |
| **#4** | Table = client, Signet = key | Data-plane persistence runs Warden-side; authority routes to the Signet; the browser holds no wallet |

---

## Status & what's next

**Working now, standalone** (`npm run dev:table`): the live vault as cards, born-obsidian triage → reveal, decks with select-to-filter, the Hearth/Ledger token contract, and the full **Divination → Forge → Burn** crafting ladder — all against the real Hearthold control types.

**Wired, awaiting the live Warden daemon:** card-face hydration, triage confirm; deck + table-state persistence and the Signet-stepped forge/present endpoints (in flight / small handoffs) — all Warden-side, per decision #4.

**Next:** the two end-to-end use cases on a live daemon — a shelf-scan earning a Warden-issued *Librarian* Mark (UC2), and a lunch question forged into a scroll that burns on play (UC1).

**The one decision that gates the most:** the **axes / City Key pact**. Until it's settled, Sevenfold stays axes-free by design — the pips wait for us.
