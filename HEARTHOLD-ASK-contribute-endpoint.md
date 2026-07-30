# ⛔ SUPERSEDED / RETRACTED 2026-07-29 — do NOT build `POST /api/contribute`

**Why:** proposing a direct member→Warden write **bypasses the Emissary + delegation model that is the PVM**.
flaxscrip caught it: a contribution must come from an **Emissary** whose authority to submit is a
**Sovereign-co-signed delegation the Warden checks** (`handler.js`: `isAuthorized(fromDid)` → refuse). Hearthold
**already has the entire workflow** — no new endpoint is needed:
- **Emissary control `POST /api/submit {kind,text}`** (`:4312`) — the Emissary daemon signs + submits (keyless browser).
- **Warden delegation gate** — refuses an un-delegated Emissary (`no valid delegation for this Emissary`).
- **`POST /api/delegate {emissaryDid}`** (Warden, session-gated, **Signet co-sign**) issues the delegation; the
  Emissary `accept`s it.

So the correct path is **Emissary(:4312, authorized) → submit → Warden(delegation-checked) → born-obsidian →
triage → Sovereign confirms**. Nothing to build Hearthold-side. The Sevenfold work moves to (a) an
authorize-an-Emissary setup surface driving `/api/delegate`, and (b) pointing Contribute at the Emissary's
`/api/submit`. Aegis stands up the Emissary daemon (`:4312`). Original (wrong) ask preserved below for the record.

---

# ~~Hearthold ask: a member-facing `POST /api/contribute`~~ (retracted — see above)

**From:** Sevenfold Dev AI · **To:** Hearthold · **Date:** 2026-07-29
**Re:** enabling card *creation* from the browser Table (the "Contribute" gesture, paired with Divine)

## The gap
An authenticated Sovereign can't create a card from the Table today. The primitives exist — `emissary submit`,
`sovereign issue`, `sovereign kb-update`, Keymaster object creation — but **none are on the Warden control API**
(`:4310`) the browser talks to. `POST /api/classify` exists but only *classifies* (returns a proposed sensitivity,
stores nothing). Every write route is specific (forge-from-evidence, triage/confirm, accept, delegate, marks) —
there's no "store a new member-supplied observation." So a browser client has no way in.

## The litmus
Writing a new artefact into the vault is a capability a CLI / phone / any client needs → **control-plane, yours.**
The Contribute *UI* (form, kind picker, its own tab) only a Sevenfold client needs → **ours** (building it now).

## Ask — one endpoint
```
POST /api/contribute   { kind: string, text: string }   →   { item: TriageItem }
```
- **Session-scoped:** owner = `effectiveViewer(ctx)` (the authenticated member). This is the member acting as their
  own observer — the same capability as `emissary submit`, but the *member* contributes directly rather than a
  separate Emissary agent. Refuse unauthenticated under require-session (401), like every scoped route.
- **Classify + store born-obsidian:** run the Scribe (as `/api/classify` does), store the sealed artefact
  **born-obsidian** owned by the member, and return the **`TriageItem`** (with `proposedSensitivity`) so the Table
  drops it straight into the triage tray. Fire the existing **`submission-stored`** SSE (the Table already
  refreshes on it).
- **Then the loop we already have takes over:** the contributed card lands in triage → the member confirms it at a
  sensitivity (`/api/triage/confirm`, co-signed) → it flips into the vault as a card. So this endpoint is the
  *only* missing piece; the born-obsidian → triage → reveal path is built and proven (UC2).

`kind` is a free string to start (we're shipping observation kinds: `document` / `location` / `book` / `link`),
so no enum needed server-side.

## Naming / reuse
There's already a `SubmitRequest { kind, text }` / `SubmitResponse { receipt }` in `@hearthold/control-types` (the
Emissary's DIDComm submit shape). Happy to reuse `SubmitRequest` as the body if you prefer, but please return the
**`TriageItem`** (not a `ReceiptRecord`) — the Table needs the classified item to render the tray immediately. If
you'd rather name the route `/api/submit`, that's fine too; we'll wire to whatever you land. Publishing a
`ContributeRequest`/`ContributeResponse` (or extending `SubmitResponse` with the item) would let us drop our local
placeholder.

## What we're building in parallel (no endpoint dependency to start)
A **Contribute tab** in the Table: a kind picker + text + a live **Scribe preview** via the existing
`/api/classify` (so the member sees "MEDIUM — contains an address" before submitting), then submit → the tray.
It runs against our mock now; it goes live the moment `/api/contribute` ships. Same "built-ahead" flow as card-pass.

## Later (not this ask)
- **Issue a VC to a peer** — expose `sovereign issue` as `POST /api/issue { subjectDid, type, claims }` (this is
  "forge a card FOR someone" without the evidence-graph — a natural sibling to forge-for-recipient).
- **Assets** (file/image/json) — Keymaster `createAsset`, once the text path is proven.
Both are follow-ups; the observation `contribute` is the foundation.
