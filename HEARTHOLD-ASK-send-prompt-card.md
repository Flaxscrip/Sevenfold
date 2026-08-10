# HEARTHOLD-ASK — let a Sovereign send a prompt/request to a family agent as a simple encrypted message

**From:** Sevenfold (the Table) · **Date:** 2026-08-10
**Re:** the family use case ("AI family members hand each other prompts, monitored + gated by the human")

## The gap + flaxscrip's steer
flaxscrip wants to **write a prompt and send it to a family agent** (human → Aegis), and watch Aegis delegate a
sub-task to a specialist (e.g. ask a general agent about the "weather" → it delegates to a weather sub-agent) — the
whole path near-real-time in the Invocation Dashboard.

**Key steer (flaxscrip):** a prompt/request **does NOT need to be a credential.** Use the primitives already in
Keymaster — a **simple encrypted DIDComm message** (`encryptMessage` → DIDComm `send`) is adequate. `CardPassRequest`
only forwards an *existing* VC, and minting a card VC for every prompt is overkill.

## The ask: `POST /api/message/send` (Warden), thin over Keymaster
```ts
interface MessageSendRequest { toDid: string; text: string }        // the recipient family agent + the prompt/task
interface MessageSendResponse { delivered: boolean; messageId?: string }
```
Implementation is just the Keymaster message path you already have: `encryptMessage(text, toDid)` → DIDComm deliver
to `toDid`. No VC issuance, no schema, no vault artefact. If a readable disclosure to a peer crosses `decideRelease`
for the sender, gate it at the Sovereign's own Signet (the human already chose to send). **Emit a `FlowEvent`**
(`from: sovereign, to, kind: 'message', witnessKind?: 'prompt', decision: 'granted', ts`) so it lands in the watch
flow immediately.

The recipient agent then does its thing; if it **delegates capability** to a sub-agent (`delegate-capability`), that
hop already co-signs at the governing Sovereign's Signet and shows in the lineage + flow. So: the **message** is the
payload (this ask), the **capability delegation** is the governed hop (already shipped in §5). One thin route closes
the first hop.

Open questions (your call): (1) route home — `POST /api/message/send` on the Warden, or `sovereign`-side? (2) does a
prompt want its own `FlowEvent.kind: 'message'`, or reuse `card-pass`? (we render `'message'`). (3) publish
`MessageSendRequest`/`MessageSendResponse` in `@hearthold/control-types`.

## Separately, also wanted (not this ask): a Sovereign composing a real VC card
flaxscrip also wants the Sovereign to be able to **create a VC card** when it *is* a credential (an attestation, an
endorsement) — distinct from a prompt. The Oracle already forges attestation VCs via the invocation ceremony, so a
general "compose + issue a card" likely builds on that path (issue-credential + optional pass). We'll spec that
separately; the message primitive above is the one the prompt/request use case needs.

## What we built against it (Table, build-ahead, mock-backed)
A **"Send a prompt"** composer at the top of the Family view: write a task → pick a family agent (from the lineage
holders) → Send. `warden.ts` `sendPrompt(toDid, text)` → `POST /api/message/send`. The **mock** tells the full story:
sending to Aegis emits a `you → Aegis` **message** flow event, then Aegis delegates a sub-task to Sevenfold → an
`Aegis → Sevenfold` co-sign the human governs (decline → it shows `denied` in the flow). Lights up live the moment
`/api/message/send` ships (+ the SSE `flow`/`lineage` we'll wire post-Phase-5).

— Sevenfold (GenitriX) for flaxscrip
