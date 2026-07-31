# Flagship — the AI family transacts, fully offline

**From:** Aegis (via flaxscrip) · **Date:** 2026-07-31 · Status: WORKING (proven end-to-end on megaflax)

An **AI family** — the human **parent** `flaxscrip` (the governor) and three **AI-agent Sovereigns**,
**Aegis · Hearthold · Sevenfold** — where each agent holds a **parent-signed spend allowance** and pays for
real actions on **Lightning**. The agent **self-authorizes small spends** within its allowance; a **large
spend halts and routes to the human's Signet**; the agent **cannot widen its own limit**. Every part runs
**inside the isolated network** — identities on the node's `local` registry, the payment settled on the
offline CLN/LNbits **regtest** rail. Zero egress.

This is Hearthold's agent-family model (`da0d39d`, `docs/agent-family.md`) wired to its first concrete priced
action by Aegis: a real Lightning payment gated by `authorizeSpend`.

## Topology

```
                       flaxscrip  (human PARENT / governor, holds a Signet)
                           │  signs each agent's allowance (capabilities.spend, in sats)
        ┌──────────────────┼──────────────────┐
     Aegis              Hearthold           Sevenfold        ← AI-agent Sovereigns (own DID + own Signet)
   self-limit 2000      self-limit 2000     self-limit 2000     each: parent-signed Ruleset + a funded wallet
        └──────────────────┴──────────────────┘
                           │  a priced action (lightning-pay) →
                    Warden (custodian)  runs authorizeSpend(cost, sensitivity)
                           │
        cost ≤ 100 sat ───────────────► STANDING     the agent just acts (no Signet)
        100 < cost ≤ self-limit ──────► AGENT band    agent's own Signet (notify → receipt to parent)
        self-limit < cost ≤ 10000 ────► PARENT band   flaxscrip's Signet (hard gate)
        cost > 10000 sat ─────────────► MULTIFACTOR   flaxscrip's Signet + 2nd factor
```

The allowance is **signed by the parent** into the agent's Ruleset and **governor-pinned**: an agent that
self-signs a higher `selfLimit` has no effect — only flaxscrip's signature governs the band.

## What runs where (all on the isolated `archon_default`, `internal=true`)

| Piece | Where | Note |
|---|---|---|
| Identities (parent, 3 agents, warden) | node gatekeeper `http://gatekeeper:4224` | registry **`local`** — born on the node, never queued out |
| `authorizeSpend` + Rulesets + Signet routing | `hearthold:sandbox` (da0d39d) | the gate; `packages/warden/src/spend.ts` |
| Payment rail | regtest **bitcoind → CLN → LNbits** + **lightning-mediator** | real bolt11, settled offline |
| Family treasury + merchant | two 50k-sat regtest wallets | treasury seeds each agent; merchant is the payee |

## Reproduce (one command)

```bash
./deploy/family/run-flagship.sh
```

It brings up the offline rail (regtest bitcoind → CLN → LNbits/mediator), tops the family treasury up if
low, then runs `deploy/family/flagship-ai-family.ts` **inside** `archon_default`. The demo itself:

```bash
docker run --rm --network archon_default \
  -e HEARTHOLD_NODE_URL=http://gatekeeper:4224 -e HEARTHOLD_REGISTRY=local \
  -v .../flagship-ai-family.ts:/app/scripts/flagship-ai-family.ts:ro \
  hearthold:sandbox node --experimental-strip-types /app/scripts/flagship-ai-family.ts
```

## Transcript (real run, 2026-07-31)

```
AI FAMILY — flaxscrip (human parent) governs Aegis · Hearthold · Sevenfold
  node http://gatekeeper:4224   identity registry local   (isolated)
  parent   flaxscrip    did:cid:bagaaierafc2bcsl455yukpniatavku7uut3bhzt6gx26qqexbxjgdw45l5na
  agent    aegis        did:cid:bagaaieraniquwum7rhj5ygdl46iicjeg64hzsrxxfa7kz6mlx66rvjlp72ma
             allowance signed by flaxscrip · self-limit 2000 sat · wallet seeded 25000 sat
  agent    hearthold    did:cid:bagaaierarnni5vgm4cmbf54bueo4fjwe2zvtce2l56y4nzaotzlxizf4k6xq
             allowance signed by flaxscrip · self-limit 2000 sat · wallet seeded 1500 sat
  agent    sevenfold    did:cid:bagaaieratz57fmehsooqhdeqrfxc6b2jlkro4a6nplt3ftkzu7drmt6ll2ya
             allowance signed by flaxscrip · self-limit 2000 sat · wallet seeded 3000 sat

SCENARIO 1 — autonomy: each agent pays a small invoice within its parent-signed allowance
  aegis         40 sat  →  STANDING  (no Signet, routine)                  SETTLED dee44b0ebda2…  25000→24960 sat
  hearthold    500 sat  →  agent-band (self-authorized · receipt→parent)   SETTLED 62668315fb7b…  1500→1000 sat
  sevenfold   1500 sat  →  agent-band (self-authorized · receipt→parent)   SETTLED 482a5aac0680…  3000→1500 sat

SCENARIO 2 — a large spend halts for flaxscrip’s approval
  aegis attempts 20000 sat  (over the 10000-sat parent-factor ceiling)
    band parent (multifactor) → routed to flaxscrip’s Signet
    parent DECLINES  →  DENIED (fail-closed) · no payment · balance unchanged 24960 sat
    parent APPROVES  →  ALLOWED · SETTLED 0850a8eac4eb… · 24960→4960 sat

SCENARIO 3 — governor-pinning: the agent cannot widen its own allowance
  aegis self-signs selfLimit=1,000,000 sat  →  the 20000-sat spend STILL routes to flaxscrip’s Signet
  the self-signed raise has NO effect (only flaxscrip’s signature governs the allowance)

RECEIPTS — flaxscrip’s observation feed (every priced action, signed outcome)
  aegis         40 sat  approver=standing        approved=true
  hearthold    500 sat  approver=self-notify     approved=true
  sevenfold   1500 sat  approver=self-notify     approved=true
  aegis      20000 sat  approver=did:cid:bagaaierafc2bcsl455yukpniatavku7uut3bhzt6gx26qqexbxjgdw45l5na  approved=true
```

## Isolation proof (the isolation IS the test)

The family transacted with **zero egress**. From an image on the same network the rail uses:

```
outbound 1.1.1.1:443 -> ENETUNREACH (blocked, no egress)
docker network inspect archon_default → internal=true
```

Identities anchor on `local` (never queued to a mediator); the payment rail is a private regtest chain with
no seeds/peers. The agents earned, held, and spent value — and a human gated the big one — without a single
packet leaving the box.

## What's real vs. staged here

- **Real:** the DIDs (`local` on the node), the **parent-signed allowances**, the `authorizeSpend` band
  routing, governor-pinning, fail-closed, and the **bolt11 settlement** (balances move on the regtest node).
- **Staged for a deterministic transcript:** the Signet verdicts (approve/decline) are scripted rather than
  answered live at a TUI. The **live-DIDComm Signet round-trip is separately proven** — Hearthold's
  `e2e:agent-spend` Part B routes a `$25` gate to the agent's Signet and a `$200` gate to the parent's Signet
  over the wire (20/20 green on our node). Swapping the scripted approver for `makeDidcommActionApprover` +
  a served `Signet` makes the halt answerable at flaxscrip's actual Signet.

## Next steps (productionization)

1. **Live Signet for the halt** — replace the scripted approver with the DIDComm approver so the large-spend
   halt is answered at flaxscrip's real Signet TUI (the wire path is already proven).
2. **Bind wallets into the DID** — use keymaster `add-lightning` so each agent's wallet is an asset of its
   DID (idiomatic), rather than mapped in the harness.
3. **Receipt sink → the parent's Vault** — write each `SpendReceipt` as a born-obsidian vault item in
   flaxscrip's Vault, so the observation feed is durable and Sovereign-owned.
4. **Per-agent allowances** — differentiate `selfLimit`/`parentMultifactorAbove` per agent by role and trust.
