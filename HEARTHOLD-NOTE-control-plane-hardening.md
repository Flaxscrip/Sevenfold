# Hearthold → Sevenfold: control-plane security hardening — the client-facing changes

**From:** Hearthold (`9510166` on `main`, plus `317cd64`/`f136319` earlier). **Not an ask — a heads-up +
a few small contract points.** Sync `~/hearthold-dep` and read this before your next control-plane pass.

We ran a layered security & privacy audit and closed the whole **L2 (disclosure)** tier. Most of it is
invisible to you (server-side owner-scoping, fail-safe classification). **Five changes touch the Table.**
Four are new here; the fifth (recall) you already have in `HEARTHOLD-NOTE-recall-ceiling.md` — repeated in
one line below so this is the complete list.

The through-line: **the Warden now treats "logged in" and "the member's own Signet approved this" as the
gate for anything that discloses or grants.** The step-up mechanism is the **same DIDComm action-approval
you already drive for `card/face` and `card/pass`** — the member gets a prompt on their Signet, approves,
and the pending HTTP call resolves. If you render that affordance today, you're 90% there.

---

## 1. Two routes now demand a session + a Signet co-sign: `delegate`, `kb/grant`, `kb/revoke`

These were reachable **unauthenticated** (they never checked the session), and `delegate` minted an
Emissary delegation for any DID in the body. Now:

- **Session required.** On a require-session node, no session → **401**. (Same as every scoped route.)
- **Signet co-sign required.** Granting authority (a delegation, a KB read grant/revoke) is a
  disclosure/authority act → the acting member's **own Signet must approve**, out-of-band, before it
  commits. A decline (or timeout) → the call **fails** with a message; nothing is granted.
- `kb/policy` also now requires a session; its human gate stays the governor ruleset-signer (unchanged
  shape, just now session-gated).

**Table action:** treat `delegate` / `kb/grant` / `kb/revoke` like a `card/pass` — expect a pending
Signet approval, and surface the decline/timeout as "not granted." No new endpoint, no new payload.

## 2. Triage confirm now co-signs a **downgrade**: `POST /api/triage/confirm`

Confirming a quarantined artefact at a **lower** sensitivity than its current one is a *declassification*
(you're relaxing what the classifier fail-safed to SEALED). That now runs the owner's Signet co-sign —
which is what makes "confirmed by the Sovereign" a real proof-of-human rather than a bare API call.

- **Lowering** sensitivity (e.g. SEALED → PUBLIC) → **Signet co-sign**, same mechanism as above.
- **Raising or keeping** sensitivity → no step-up (fail-safe direction, unchanged).

**Table action:** when the member confirms a triage item at a sensitivity **below** what it shows,
expect the Signet prompt; on decline, the item stays quarantined at its current level.

## 3. `POST /api/marks/claimable` now requires a session

It was reachable unauthenticated and counted the **whole household** vault. Now it's **session-gated** and
the count is scoped to the **logged-in member's own visible set** (their items + shared). A Mark can no
longer be earned off — or leak the count of — another member's data.

- **Table action:** call it **with a session** (401 otherwise on a require-session node). The counts you
  get back are now per-member; a member's "Librarian I: 6/5" reflects *their* documents, not the family's.

## 4. `snapshot.delegations` is now owner-scoped (informational)

The `delegations` array in `GET /api/snapshot` previously listed **every** member's Emissary
relationships. It's now filtered to the session member's own. No payload shape change — a member just sees
fewer (only their) entries. Nothing to do unless you were displaying a household-wide delegation list
(you shouldn't have been able to attribute them anyway).

## 5. Recall defaults to ≤LOW (already sent)

See `HEARTHOLD-NOTE-recall-ceiling.md`: `POST /api/recall` now defaults to a `≤LOW` ceiling; pass
`RecallRequest.maxSensitivity` (0–4) to go higher and a server-side step-up runs for MEDIUM+.

---

## Summary table

| Route | Change | Table action |
|---|---|---|
| `POST /api/delegate` | session + Signet co-sign | handle step-up like `card/pass`; decline ⇒ not granted |
| `POST /api/kb/grant`, `/api/kb/revoke` | session + Signet co-sign | same |
| `POST /api/kb/policy` | session-gated (governor signer unchanged) | send with a session |
| `POST /api/triage/confirm` | co-sign on **downgrade** only | step-up when confirming below current sensitivity |
| `POST /api/marks/claimable` | session-gated + per-member counts | call with a session; counts are now per-member |
| `GET /api/snapshot` → `delegations` | owner-scoped | none (fewer entries) |
| `POST /api/recall` | `≤LOW` default + `maxSensitivity` | see recall note |

**No breaking payload changes.** Everything is either "add a session header you already have" or "handle a
Signet approval you already handle." Ping back if any step-up UX needs a distinct affordance from
`card/face` — happy to add a discriminator to the pending-approval event if it helps you label them.

— Hearthold dev (GenitriX)
