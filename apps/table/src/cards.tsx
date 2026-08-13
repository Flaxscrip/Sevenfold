/**
 * The Card — a typed view over one `VaultItem`. The card IS the data; the frame IS the metadata.
 *
 * Guardrail G1 is enforced here and ONLY here: veracity reaches the DOM through `displayVeracity()`,
 * never `veracityOf()` directly. A SEALED card (`display === null`) suppresses its veracity border,
 * royal marker, and any axes pips — it shows seal state and nothing else. Axes pips are omitted
 * entirely in P1 (axes-free until the PrivacyMage pact).
 *
 * A face has three states, all handled as obsidian-or-content: granted (render), refused
 * (`granted:false` → obsidian, the Warden declined for this tier), or absent (not loaded / errored →
 * obsidian). The face is never cached here — it lives only in React state for the current render.
 */
import { displayVeracity, veracityOf, type Sensitivity } from '@sevenfold/cardstock/veracity';
import type { PartitionScope, VaultItem } from '@hearthold/control-types';

import type { CardFace } from './warden';

// scope token — icon + text, never colour alone (Fable spec §3). The word carries the meaning;
// the glyph reinforces it and is aria-hidden. Exact art is the theme's; glyph+word is the invariant.
const SCOPE_GLYPH: Record<PartitionScope, string> = { private: '⌂' /* ⌂ hearth */, shared: '⧉' /* ⧉ joined */ };

/**
 * The `scope` token — a card's partition of origin (shared/private). A NEW, independent frame axis
 * beside sensitivity and veracity (Fable spec §2). It is *informational*, never an access decision
 * (§5). Crucially it RENDERS EVEN ON AN OBSIDIAN CARD (§4): unlike the veracity border, scope is not
 * a derived inference about hidden content — it's an ownership fact the viewer already holds (they own
 * the partition), so it leaks nothing and is exempt from G1 suppression by principle.
 */
export function ScopeTag({ scope }: { scope: PartitionScope }): React.JSX.Element {
  return (
    <span className={`scope-tag scope-${scope}`}>
      <span className="scope-glyph" aria-hidden="true">
        {SCOPE_GLYPH[scope]}
      </span>
      {scope}
    </span>
  );
}

const SENS_CLASS: Record<string, string> = {
  PUBLIC: 's-public',
  LOW: 's-low',
  MEDIUM: 's-medium',
  HIGH: 's-high',
  SEALED: 's-sealed',
};

function ObsidianFace({ label }: { label: string }): React.JSX.Element {
  return (
    <div className="face obsidian" title={label}>
      <span className="obsidian-mark">◆</span>
    </div>
  );
}

/** An image stored as a Keymaster asset — the face carries a *reference* (`{ assetDid, mediaType }`), not the
 *  bytes, because the keyless browser can't resolve a Keymaster asset (decision #4: the Warden holds the wallet).
 *  A real thumbnail needs the Warden to serve the bytes in the face (`mimeType: image/*` → the branch above);
 *  until then we render a titled image tile so a card never dumps raw JSON. */
interface ImageAssetRef {
  assetDid: string;
  mediaType: string;
}
function parseImageAssetRef(text: string): ImageAssetRef | null {
  try {
    const v = JSON.parse(text) as Partial<ImageAssetRef>;
    if (v && typeof v.assetDid === 'string' && typeof v.mediaType === 'string' && v.mediaType.startsWith('image/')) {
      return { assetDid: v.assetDid, mediaType: v.mediaType };
    }
  } catch {
    // not JSON — a normal text face
  }
  return null;
}

function AssetImageTile({ assetRef }: { assetRef: ImageAssetRef }): React.JSX.Element {
  const shortDid =
    assetRef.assetDid.length > 20 ? `${assetRef.assetDid.slice(0, 14)}…${assetRef.assetDid.slice(-4)}` : assetRef.assetDid;
  return (
    <div className="face face-asset" title={`${assetRef.mediaType} · ${assetRef.assetDid}`}>
      <span className="asset-glyph" aria-hidden="true">
        ▤
      </span>
      <span className="asset-label">image</span>
      <span className="asset-did">{shortDid}</span>
    </div>
  );
}

// A binary asset the Warden served as bytes (a document, not text or an image) — render a file card with
// an open/download affordance rather than dumping bytes. `application/json` is data (below), not a file.
function isFileMime(mimeType: string): boolean {
  return mimeType.startsWith('application/') && mimeType !== 'application/json';
}

function FileFace({ face }: { face: CardFace & { granted: true } }): React.JSX.Element {
  const ext = face.mimeType.split('/').pop()?.split('+')[0]?.toUpperCase() ?? 'FILE';
  return (
    <div className="face face-file" title={face.mimeType}>
      <span className="file-glyph" aria-hidden="true">
        ▤
      </span>
      <span className="file-kind">{ext}</span>
      {/* the Warden served the (decrypted) bytes in the face — open/save locally, never re-uploaded */}
      <a className="file-open" href={`data:${face.mimeType};base64,${face.face}`} download={`card.${ext.toLowerCase()}`}>
        Open ↗
      </a>
    </div>
  );
}

// A structured-data asset (`application/json`) the Warden served — render the fields, not raw JSON.
function DataFace({ data }: { data: Record<string, unknown> }): React.JSX.Element {
  const entries = Object.entries(data);
  return (
    <div className="face face-data">
      {entries.slice(0, 6).map(([k, v]) => (
        <div className="data-row" key={k}>
          <span className="data-key">{k}</span>
          <span className="data-val">{v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
        </div>
      ))}
      {entries.length > 6 && <div className="data-more">+{entries.length - 6} more</div>}
    </div>
  );
}

function GrantedFace({ face }: { face: CardFace & { granted: true } }): React.JSX.Element {
  // The Warden serves the card's real asset content (decrypted through decideRelease()); render it by type.
  // Images → the picture; binary documents → a file card; structured data → its fields; else → text.
  if (face.mimeType.startsWith('image/')) {
    return (
      <div className="face">
        <img className="face-img" alt="card face" src={`data:${face.mimeType};base64,${face.face}`} />
      </div>
    );
  }
  if (isFileMime(face.mimeType)) return <FileFace face={face} />;

  let text: string;
  try {
    // Faces are UTF-8 bytes, base64-encoded — decode base64 → bytes → UTF-8 (atob alone is Latin-1
    // and mangles accents/dashes/non-ASCII).
    const bytes = Uint8Array.from(atob(face.face), (c) => c.charCodeAt(0));
    text = new TextDecoder().decode(bytes);
  } catch {
    text = '(unreadable face)';
  }
  // A legacy image-asset face is a REFERENCE, not renderable bytes — show an image tile, never the raw JSON.
  const assetRef = parseImageAssetRef(text);
  if (assetRef) return <AssetImageTile assetRef={assetRef} />;
  // A structured-data asset → render its fields.
  if (face.mimeType === 'application/json') {
    try {
      const data = JSON.parse(text) as unknown;
      if (data !== null && typeof data === 'object' && !Array.isArray(data)) return <DataFace data={data as Record<string, unknown>} />;
    } catch {
      // not parseable — fall through to text
    }
  }
  return (
    <div className="face">
      <div className="face-content">{text}</div>
    </div>
  );
}

export function Card({
  item,
  face,
  revealing,
  onReveal,
  revealPending,
}: {
  item: VaultItem;
  face?: CardFace;
  revealing?: boolean;
  /** A deliberate step-up reveal for an obsidian MEDIUM+ card — routes to the member's Signet, server-side. */
  onReveal?: () => void;
  /** A step-up is in flight (the member is approving on their Signet). */
  revealPending?: boolean;
}): React.JSX.Element {
  // Scaffold: no evidence-group / tag signals in `VaultItem` yet, so veracity computes to `common`.
  // Richer inputs (classification tags, cross-witness counts) arrive with the enrichment path.
  const veracity = veracityOf({});
  // VaultItem.sensitivity is 0..4 on the wire (typed `number`); it IS a Sensitivity that lost its
  // brand crossing JSON. Narrow at this edge — the one boundary cast.
  const display = displayVeracity(item.sensitivity as Sensitivity, veracity); // null ⟺ SEALED (G1)
  const sealed = display === null;

  // Fail-safe to obsidian if a sensitivity name is ever unrecognized (born-obsidian default).
  const frameClass = SENS_CLASS[item.sensitivityName] ?? 's-sealed';
  const verClass = sealed ? '' : `v-${display.tier}`;

  return (
    <div className={`card ${verClass} ${revealing ? 'revealing' : ''}`.trim()}>
      <div className={`frame ${frameClass}`}>
        <div className="type-line">
          <span className="kind">{item.kind}</span>
          <span className="sens">{item.sensitivityName}</span>
        </div>

        {face?.granted ? (
          // A GRANTED face renders even for a SEALED card: the Warden released it only after an explicit
          // MULTIFACTOR step-up + the member's proof-of-human consent ("Reveal a SEALED card face"). G1 is
          // still honored — the veracity border/tier badge/axes pips stay suppressed (displayVeracity is
          // null for SEALED; see `verClass` and the badge below); only the authorized content shows.
          <GrantedFace face={face} />
        ) : sealed ? (
          <ObsidianFace label="Sealed — hidden until the ladder clears (MULTIFACTOR)" />
        ) : (
          <ObsidianFace label={face && !face.granted ? face.reason : 'Face not shown'} />
        )}

        {/* Reveal an obsidian MEDIUM+ card via a real step-up to the member's Signet (server-side). Shown
            only when the caller supplies onReveal (live + logged in). The face is never cached (G2). */}
        {onReveal && !face?.granted && (
          <button className="reveal-btn" disabled={revealPending} onClick={onReveal} title="Reveal — approve a step-up on your Signet">
            {revealPending ? 'Approve on your Signet…' : 'Reveal ⭘'}
          </button>
        )}

        <div className="foot">
          <span className="foot-tags">
            {/* Veracity badge suppressed on sealed cards (G1). Royal marker omitted — always false in P1. */}
            {!sealed && <span className={`badge b-${display.tier}`}>{display.tier}</span>}
            {/* scope (partition origin, shared/private) from VaultItem.scope (Phase 0). NOT gated by
                `sealed`: scope is G1-EXEMPT (Fable spec §4) — an ownership fact the viewer already
                holds, leaking nothing about hidden content, so it renders on obsidian too. */}
            {item.scope && <ScopeTag scope={item.scope} />}
          </span>
          <span className={`seal ${sealed ? '' : 'ok'}`} title="Warden seal" />
        </div>

        <div className="ribbon">observed {item.observedAt.slice(0, 10)}</div>
      </div>
    </div>
  );
}
