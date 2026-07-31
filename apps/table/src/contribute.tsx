/**
 * The Contribute screen — the write gesture, paired with Divine (read). Where Divine asks the Oracle a
 * question, Contribute *witnesses* a new observation into the vault: the member authors a card. It flows
 * into the loop we already have — a contributed observation is classified by the Scribe and lands
 * BORN-OBSIDIAN in the triage tray, where the member confirms it at a sensitivity (that gesture IS the
 * reveal). So this screen only has to capture {kind, text | image}; triage → card is the existing path.
 *
 * Text: the Scribe preview (`onClassify`, the real `POST /api/classify`) shows the proposed sensitivity live
 * as the member types. Image (`kind:'image'`, `SEVENFOLD-ASK-table-image-contribute.md`): the member picks/drops
 * a picture; the NODE captions it with a local vision model and the same classifier + ingestion gate + triage
 * apply — so there's no client-side preview and the client never asserts a caption or sensitivity. Contributing
 * is a scoped write gated on a live session and an authorized Emissary; an image is "queued for review," never
 * "added" (the a30f214 quarantine gate makes that true).
 */
import { useEffect, useRef, useState } from 'react';

import type { ClassifyResponse, ReceiptRecord, WitnessAttachment } from './warden';

// Observation kinds we ship. `kind` is a free string on the wire, so this list is the only thing to extend.
const KINDS = ['document', 'location', 'book', 'link', 'image'] as const;

const SENS_CLASS = ['s-public', 's-low', 's-medium', 's-high', 's-sealed'];

/** Downscale + re-encode an image to a modest JPEG entirely client-side (canvas), so we stay under the node's
 *  attachment cap and never ship a huge original. Returns the base64 body + a preview data-URL. */
async function fileToAttachment(file: File, maxDim = 1024, quality = 0.82): Promise<WitnessAttachment & { previewUrl: string }> {
  const dataUrl = await new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('could not read the file'));
    r.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('could not decode the image'));
    i.src = dataUrl;
  });
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable in this browser');
  ctx.drawImage(img, 0, 0, w, h);
  const outUrl = canvas.toDataURL('image/jpeg', quality);
  return { mediaType: 'image/jpeg', bytesB64: outUrl.split(',')[1] ?? '', previewUrl: outUrl };
}

export function ContributePanel({
  onContribute,
  onClassify,
  needsLogin = false,
  emissaryReady = () => true,
}: {
  /** Contribute via the Emissary (born-obsidian → triage). Returns the Emissary's submit receipt. */
  onContribute: (kind: string, text: string, attachment?: WitnessAttachment) => Promise<ReceiptRecord>;
  /** The Scribe's live preview — classify text WITHOUT storing (not used for images: the node captions them). */
  onClassify: (kind: string, text: string) => Promise<ClassifyResponse>;
  /** Live + no session: contributing is a scoped write, so gate it behind login. */
  needsLogin?: boolean;
  /** Is the Emissary for THIS kind's path authorized? Per-path: `image` needs the image Emissary, text kinds the
   *  text one. When its path isn't authorized, Contribute directs the member to Setup for that path. */
  emissaryReady?: (kind: string) => boolean;
}): React.JSX.Element {
  const [kind, setKind] = useState<string>('document');
  const [text, setText] = useState('');
  const [attachment, setAttachment] = useState<(WitnessAttachment & { previewUrl: string }) | null>(null);
  const [preview, setPreview] = useState<ClassifyResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ReceiptRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isImage = kind === 'image';

  // Debounced Scribe preview — text kinds only (an image is captioned + classified on the node, not here).
  useEffect(() => {
    const t = text.trim();
    if (isImage || !t) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const h = setTimeout(() => {
      onClassify(kind, t)
        .then((r) => !cancelled && setPreview(r))
        .catch(() => !cancelled && setPreview(null));
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(h);
    };
  }, [kind, text, isImage, onClassify]);

  const takeFile = async (file: File | undefined): Promise<void> => {
    if (!file) return;
    setError(null);
    setDone(null);
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.');
      return;
    }
    try {
      setAttachment(await fileToAttachment(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const ready = isImage ? attachment !== null : text.trim() !== '';

  const submit = async (): Promise<void> => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const receipt = await onContribute(kind, text.trim(), isImage ? attachment ?? undefined : undefined);
      setDone(receipt);
      setText('');
      setAttachment(null);
      setPreview(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="contribute">
      <div className="contribute-head">
        <h2>Contribute a card</h2>
        <p className="contribute-lead">Witness a new observation into your vault. The Scribe proposes a sensitivity; you confirm it in Triage.</p>
      </div>

      {needsLogin ? (
        <p className="contribute-gate">Log in as a member to contribute — a card is a scoped write to your vault.</p>
      ) : !emissaryReady(kind) ? (
        <p className="contribute-gate">The {isImage ? 'Image' : 'Text'} Emissary isn't authorized yet. Authorize it in <strong>Setup</strong> — this path needs its own witness to submit.</p>
      ) : (
        <form
          className="contribute-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="kind-picker" role="radiogroup" aria-label="card kind">
            {KINDS.map((k) => (
              <button
                type="button"
                key={k}
                className={`kind-chip ${kind === k ? 'on' : ''}`}
                aria-pressed={kind === k}
                onClick={() => {
                  setKind(k);
                  setDone(null);
                }}
              >
                {k}
              </button>
            ))}
          </div>

          {isImage ? (
            <>
              {/* Image pick/drop — captioned + classified on the node (a local vision model), so no client-side
                  Scribe preview and no client-asserted sensitivity. Downscaled client-side before submit. */}
              <div
                className={`image-drop ${attachment ? 'has-image' : ''}`}
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void takeFile(e.dataTransfer.files?.[0]);
                }}
                role="button"
                tabIndex={0}
              >
                {attachment ? (
                  <img className="image-preview" src={attachment.previewUrl} alt="selected preview" />
                ) : (
                  <span className="image-drop-hint">Drop an image here, or click to choose</span>
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="image-file-input"
                onChange={(e) => void takeFile(e.target.files?.[0])}
              />
              <input
                className="contribute-note"
                placeholder="Optional note / caption…"
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
              <p className="scribe-idle image-note">The node captions + classifies this image (a local vision model) — the sensitivity is its call, not the browser's.</p>
            </>
          ) : (
            <>
              <textarea
                className="contribute-text"
                placeholder={`Describe the ${kind}…  (e.g. "Neuromancer — William Gibson, paperback")`}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setDone(null);
                }}
                rows={4}
              />
              {/* Scribe preview — informational; the authoritative sensitivity is set server-side on contribute. */}
              <div className="scribe-preview">
                {preview ? (
                  <span className={`scribe-verdict ${SENS_CLASS[preview.sensitivity] ?? 's-sealed'}`}>
                    <i className={`dot ${SENS_CLASS[preview.sensitivity] ?? 's-sealed'}`} /> Scribe: {preview.sensitivityName}
                    {preview.reason ? ` — ${preview.reason.replace(/^Scribe:\s*/, '')}` : ''}
                  </span>
                ) : (
                  <span className="scribe-idle">The Scribe reads as you type…</span>
                )}
              </div>
            </>
          )}

          <button className="contribute-submit" type="submit" disabled={busy || !ready}>
            {busy ? 'Witnessing…' : isImage ? 'Contribute image →' : 'Contribute →'}
          </button>
        </form>
      )}

      {done && (
        <div className="contribute-done">
          ✓ Submitted by your Emissary as <em>{done.kind}</em>
          {done.sensitivityName ? (
            <> , classified <span className={`scribe-verdict ${SENS_CLASS[['PUBLIC', 'LOW', 'MEDIUM', 'HIGH', 'SEALED'].indexOf(done.sensitivityName)] ?? 's-sealed'}`}>{done.sensitivityName}</span></>
          ) : null}
          . It's obsidian in <strong>Triage</strong> — nothing enters your vault until you confirm it. Open the Table.
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
