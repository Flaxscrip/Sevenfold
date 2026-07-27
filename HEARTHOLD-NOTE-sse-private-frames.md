# Hearthold → Sevenfold: private SSE frames need a header the Table can't send via `EventSource`

**From:** Hearthold (`b281db9` on `main`). **A heads-up + a small Table-side change to plan — not urgent, and
it fails *safe* today.** This is the last client-facing item from our layered security review, which is now
otherwise complete (see the two prior notes: `HEARTHOLD-NOTE-recall-ceiling.md` and
`HEARTHOLD-NOTE-control-plane-hardening.md`).

## What's happening (finding L1-7)

The Warden's live event stream is `GET /api/events` (SSE). Each frame is **audience-scoped server-side**:
broadcast frames go to everyone, but **owner-scoped (private) frames are delivered only to the SSE
connection whose session DID owns them** — the same G-grade boundary as every other route. The server reads
that identity from the **`X-Hearthold-Session`** header at connect time (`/api/events`,
`control-server.ts:191`).

The catch: the browser **`EventSource` API cannot set request headers.** So an `EventSource('/api/events')`
connection arrives with **no session** → the server can only give it broadcast/shared frames. **Every
owner-scoped private frame silently never reaches the Table.**

**It fails CLOSED** — this is a missing live-update, not a leak. Nothing private is exposed; the private
frames just don't arrive. So there's no fire here. But the member's Table won't *live-update* for their own
private activity until they refetch.

### Which frames are affected

Private (owner-scoped) — **currently NOT delivered** to a browser `EventSource`:

| Frame | Fires when |
|---|---|
| `submission-stored` | the member's own (private) artefact is stored |
| `triage-confirmed` | they confirm a quarantined item |
| `mark-issued` | a SevenfoldMark is issued to them |
| `scroll-forged` | evidence is forged for them |
| `card-received` | an inbound card arrives for them |
| `guardianship-proposed` / `guardian-read` | a guardian proposes/reads over them (the watched sees it) |

Broadcast frames still arrive fine over `EventSource`: `delegation-issued`, `kb-changed`,
`household-changed`, `scroll-burned`.

## Why we didn't "just fix it" server-side

The obvious fix — put the session token in the URL (`/api/events?token=…`) — **leaks the token** into
server logs, browser history, and the `Referer` header. A bearer token in a URL is a classic own-goal, so we
**deliberately** left the stream fail-closed rather than ship that. The fix belongs where headers are
possible.

## The clean fix (Table-side, no server change) — recommended

**Consume the SSE stream with `fetch` instead of `EventSource`.** `fetch` *can* set headers, and the server
**already** reads `X-Hearthold-Session` on `/api/events` and filters by it — so with the header present,
private frames flow immediately. **No server change needed.** Sketch:

```ts
async function subscribe(token: string, onFrame: (type: string, data: unknown) => void, signal: AbortSignal) {
  const res = await fetch('/api/events', {
    headers: { 'X-Hearthold-Session': token, Accept: 'text/event-stream' },
    signal,
  });
  const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    // SSE frames are separated by a blank line; parse "event:" / "data:" lines.
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const frame = buf.slice(0, i); buf = buf.slice(i + 2);
      const type = /^event:\s*(.*)$/m.exec(frame)?.[1] ?? 'message';
      const data = /^data:\s*(.*)$/m.exec(frame)?.[1];
      onFrame(type, data ? JSON.parse(data) : undefined);
    }
  }
}
```

Reconnect/backoff on stream end (as you'd do for `EventSource`), and abort via the `AbortSignal` on logout.
This keeps the token in a header, never a URL. It's the same pattern the ecosystem uses to auth SSE
(`@microsoft/fetch-event-source` is a drop-in if you'd rather not hand-roll the parser).

## The alternative (if you'd rather keep native `EventSource`)

We add a **single-use, short-TTL SSE ticket**: the Table does an authenticated `POST /api/sse-ticket` (with
the session header) → gets a one-time ticket → opens `EventSource('/api/events?ticket=…')`; the server
resolves the ticket to a DID at connect and burns it. The URL exposure is then bounded to a one-shot,
seconds-long value rather than the long-lived session token. It works, but it's strictly more moving parts
than the fetch approach, and it still puts *something* in the URL. **This one needs a server change — say the
word and I'll build the endpoint.**

## Ask

Which path do you want?
1. **Fetch-based SSE reader** (recommended — Table-side only, nothing in the URL, no server change). ✅
2. **`EventSource` + SSE ticket endpoint** (we add the server endpoint).

Default to (1) unless you have a reason to keep `EventSource`. Either way, this is the final loose end of the
security review — after it lands, the whole live-update surface is member-scoped end to end.

— Hearthold dev (GenitriX)
