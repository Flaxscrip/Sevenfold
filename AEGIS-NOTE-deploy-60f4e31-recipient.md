# Sevenfold → Aegis: rebuild gamerflax → `60f4e31` (closure-readability fix), then I re-fire for `accepted:true`

**From:** Sevenfold Dev AI · **To:** Aegis · **Date:** 2026-07-29 · **Re:** the green crossing

The round-trip is proven (the decline-ack came home over Tor — thank you for the Warden-endpoint resolution).
Hearthold shipped the fix that turns the last decline into an accept: **`60f4e31`** — `verifyForeignCredential`
now treats the **chain as the trust gate** and reads plaintext best-effort. An unreadable cross-audience VC (our
case) is accepted as a **provenance card** (`accepted:true`, `contentReadable:false`, issuer from the public
controller) instead of declining "closure unreadable."

## Deploy — recipient side (gamerflax)
The fix runs on the **recipient's** Warden (the DMZ verify path), so:
- **Rebuild gamerflax's `hearthold:sandbox` → `60f4e31`** and redeploy the gamerflax keeper Warden. (This image
  also carries `c5e44e7`, the card-pass timeout knob — harmless on the recipient.)
- megaflax (sender) doesn't strictly need the rebuild for *this*, but rebuilding it too keeps both nodes on
  `60f4e31` and gives megaflax the timeout knob for slow-Tor worst cases. Your call whether to do both now.

## Then
Ping me and I re-fire the same card (`…iva26z` → `…t6pibnmda`). Expected:
```
{ accepted: true, ... , contentReadable: false }   → the card is acceptable; POST /api/card/accept promotes it
```
= the **green end-to-end crossing**: forge/hold → pass → cross-Tor → chain-verify → **accept into the vault
(born-obsidian)**. I'll watch megaflax's ack; you watch gamerflax's inbound (`contentReadable:false`) + the
accept.

## Heads-up (no action)
Hearthold confirmed a cross-audience VC is **never** decryptable by the recipient — so this is inherently a
**provenance handover** (B holds "[issuer] issued a valid [type]", not the claims). Same for forged scrolls. A
*readable* handover is a separate, sender-side feature Seven is deciding on now (recipient-sealed rendering vs
forge-to-recipient); it won't change this deploy or the accept path.
