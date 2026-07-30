/**
 * The Contribute screen — the write gesture, paired with Divine (read). Where Divine asks the Oracle a
 * question, Contribute *witnesses* a new observation into the vault: the member authors a card. It flows
 * into the loop we already have — a contributed observation is classified by the Scribe and lands
 * BORN-OBSIDIAN in the triage tray, where the member confirms it at a sensitivity (that gesture IS the
 * reveal). So this screen only has to capture {kind, text}; triage → card is the existing path.
 *
 * The Scribe preview (`onClassify`, the real `POST /api/classify`) shows the proposed sensitivity live as
 * the member types — "MEDIUM — contains an address" — so the disclosure weight is visible before they
 * commit. Contributing itself is a scoped write: on a live require-session node it needs a session.
 */
import { useEffect, useState } from 'react';

import type { ClassifyResponse, ReceiptRecord } from './warden';

// Observation kinds we ship first (decision 2026-07-29). `kind` is a free string on the wire, so adding
// more later is a one-line change here — no server enum.
const KINDS = ['document', 'location', 'book', 'link'] as const;

const SENS_CLASS = ['s-public', 's-low', 's-medium', 's-high', 's-sealed'];

export function ContributePanel({
  onContribute,
  onClassify,
  needsLogin = false,
  hasEmissary = true,
}: {
  /** Contribute via the Emissary (born-obsidian → triage). Returns the Emissary's submit receipt. */
  onContribute: (kind: string, text: string) => Promise<ReceiptRecord>;
  /** The Scribe's live preview — classify WITHOUT storing. */
  onClassify: (kind: string, text: string) => Promise<ClassifyResponse>;
  /** Live + no session: contributing is a scoped write, so gate it behind login. */
  needsLogin?: boolean;
  /** No Emissary authorized yet → contribution has no witness. Direct the member to Setup first. */
  hasEmissary?: boolean;
}): React.JSX.Element {
  const [kind, setKind] = useState<string>('document');
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<ClassifyResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<ReceiptRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Debounced Scribe preview — re-classify shortly after the member stops typing (or changes kind).
  useEffect(() => {
    const t = text.trim();
    if (!t) {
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
  }, [kind, text, onClassify]);

  const submit = async (): Promise<void> => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setError(null);
    try {
      const item = await onContribute(kind, t);
      setDone(item);
      setText('');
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
      ) : !hasEmissary ? (
        <p className="contribute-gate">No Emissary is authorized yet. Authorize one in <strong>Setup</strong> first — an observation needs a witness to submit it.</p>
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
                onClick={() => setKind(k)}
              >
                {k}
              </button>
            ))}
          </div>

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

          {/* Scribe preview — informational; the authoritative sensitivity is set server-side on contribute,
              then the member confirms (or overrides) it in Triage. */}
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

          <button className="contribute-submit" type="submit" disabled={busy || text.trim() === ''}>
            {busy ? 'Witnessing…' : 'Contribute →'}
          </button>
        </form>
      )}

      {done && (() => {
        // Where it lands depends on the Scribe: a low-sensitivity observation auto-files to the vault
        // (viewable); a sensitive one quarantines in Triage for the member to confirm. PUBLIC/LOW ⇒ vault.
        const s = done.sensitivityName;
        const idx = s ? ['PUBLIC', 'LOW', 'MEDIUM', 'HIGH', 'SEALED'].indexOf(s) : -1;
        const toTriage = idx < 0 || idx >= 2; // MEDIUM+ (or unknown) → triage; PUBLIC/LOW → straight to the vault
        return (
          <div className="contribute-done">
            ✓ Submitted by your Emissary as <em>{done.kind}</em>
            {s ? (
              <> , classified <span className={`scribe-verdict ${SENS_CLASS[idx] ?? 's-sealed'}`}>{s}</span></>
            ) : null}
            .{' '}
            {toTriage ? (
              <>It's obsidian in <strong>Triage</strong> — open the Table to confirm it into your spread.</>
            ) : (
              <>It's filed to your vault — open the Table to see it.</>
            )}
          </div>
        );
      })()}
      {error && <p className="error">{error}</p>}
    </section>
  );
}
