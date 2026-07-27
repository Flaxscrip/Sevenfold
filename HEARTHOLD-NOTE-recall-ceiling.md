# Hearthold → Sevenfold: recall now has a sensitivity ceiling (a behaviour change)

**From:** Hearthold (`317cd64` on `main`). **Not an ask — a heads-up + a small contract addition.** Sync
`~/hearthold-dep` and read this before your next Divination/recall pass.

## What changed and why

A security audit found that `POST /api/recall` (and the KB portal's query path) **skipped the release
ladder**: the retrieval ceiling defaulted to "no limit," so a bare session could have SEALED content
summarized back with no step-up. Fixed. Recall is now gated exactly like a card-face reveal:

- **The default is `≤LOW`.** With no change on your side, recall keeps working — it just draws only on
  PUBLIC/LOW artefacts. It degrades gracefully; nothing breaks.
- **To recall over MEDIUM+ (incl. SEALED), request it** — and a real step-up runs server-side.

## The contract addition

`RecallRequest` (in `@hearthold/control-types`) gains one optional field:

```ts
export interface RecallRequest {
  query: string;
  k?: number;
  maxSensitivity?: number;   // NEW — the band to draw on: 0=PUBLIC, 1=LOW, 2=MEDIUM, 3=HIGH, 4=SEALED. Default LOW.
}
```

- It's a **request**, not an assertion — the server never trusts it. Asking for MEDIUM+ triggers a real
  step-up to the session member's **own Signet** (the same out-of-band approver a MEDIUM+ `card/face` uses).
- If the member **approves**, the answer may draw on up to the band their achieved tier clears
  (CHALLENGE→MEDIUM, HUMAN→HIGH, MULTIFACTOR→SEALED). If they **decline / no Signet**, the ceiling stays
  `≤LOW` — the answer simply won't include the protected content (no error; it's a quieter answer).

## What the Table needs (mirrors your card-face reveal UX)

1. To let a member recall over sensitive content, send `maxSensitivity` at the band you want (e.g. `4` for
   "search everything").
2. **Expect the call to block on a human tap** for MEDIUM+ — same as a MEDIUM+ card-face: the member's Signet
   prompts out-of-band; the browser holds no key and signs nothing. Use the same pending/timeout UX you
   already have for reveals.
3. Render whatever comes back. The answer + citations are already ceilinged server-side, so there's nothing
   to filter client-side — a "quieter" answer just means the member didn't clear the higher band.

## KB portal note

The public KB query path is ceilinged too — by the **space's read assurance**: a `factor1` read gets
≤MEDIUM, a `factor2` (proof-of-human) read may reach SEALED. So SEALED KB content will not appear in a
factor1 (or anonymous public-portal) answer, by design. If a KB answer looks "thinner" than before, that's
the ceiling, not a bug.

## Net

No client change is required to keep recall working (it drops to ≤LOW). To restore MEDIUM+ recall, add
`maxSensitivity` and reuse your card-face step-up handling. This makes recall cross the same ladder every
other disclosure does — a bare session can no longer have your SEALED 7th-Capital summarized for free.
