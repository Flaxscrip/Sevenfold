/**
 * The VC Composer — a Sovereign composes + issues a schema-driven credential card (an endorsement, a membership, a
 * ticket) it asserts about someone. Distinct from a *prompt* (an encrypted message): a card is a credential, and its
 * shape comes from its **registered Archon schema** — so the form is generated from the schema's `properties`, not
 * hardcoded per type. The keyless browser never signs: `onIssue` posts to the Warden, which binds + signs + issues as
 * the session Sovereign (`SEVENFOLD-SPEC-vc-composer.md`, reusing `issueClaim`). Reuses the existing pass to deliver.
 */
import { useState } from 'react';

import type { JsonSchema, JsonSchemaProperty, SchemaSummary } from './warden';

/** One schema field → a form control, mapped from its JSON-Schema draft-07 type. */
function FieldInput({ prop, value, onChange, disabled }: { prop: JsonSchemaProperty; value: unknown; onChange: (v: unknown) => void; disabled: boolean }): React.JSX.Element {
  if (prop.enum) {
    return (
      <select value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} disabled={disabled}>
        <option value="">—</option>
        {prop.enum.map((o) => (
          <option key={String(o)} value={String(o)}>
            {String(o)}
          </option>
        ))}
      </select>
    );
  }
  if (prop.type === 'boolean') return <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked)} disabled={disabled} />;
  if (prop.type === 'number') return <input type="number" value={value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))} disabled={disabled} />;
  const type = prop.format === 'date' ? 'date' : 'text';
  return <input type={type} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} disabled={disabled} />;
}

export function ComposeCardPanel({
  schemas,
  recipients,
  onFetchSchema,
  onIssue,
  live = false,
}: {
  schemas: SchemaSummary[];
  recipients: { did: string; name: string }[];
  onFetchSchema: (schemaDid: string) => Promise<JsonSchema>;
  onIssue: (schemaDid: string, subjectDid: string, claims: Record<string, unknown>) => Promise<string>;
  /** Live = the Warden keymaster-signs a real credential (POST /api/issue). Off = the mock returns an
   *  UNSIGNED demo placeholder; the result is labelled so a demo DID is never mistaken for a real one. */
  live?: boolean;
}): React.JSX.Element {
  const [schemaDid, setSchemaDid] = useState('');
  const [schema, setSchema] = useState<JsonSchema | null>(null);
  const [claims, setClaims] = useState<Record<string, unknown>>({});
  const [subject, setSubject] = useState(recipients[0]?.did ?? '');
  const [manualSubject, setManualSubject] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pickSchema = async (did: string): Promise<void> => {
    setSchemaDid(did);
    setSchema(null);
    setClaims({});
    setResult(null);
    setError(null);
    if (!did) return;
    try {
      setSchema(await onFetchSchema(did));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // The `type` claim is the schema's identity — the daemon sets it; never a user-filled field.
  const fields = schema?.properties ? Object.entries(schema.properties).filter(([k]) => k !== 'type') : [];
  const requiredSet = new Set(schema?.required ?? []);
  const missingRequired = fields.some(([k]) => requiredSet.has(k) && (claims[k] === undefined || claims[k] === ''));
  const subjectDid = manualSubject.trim() || subject.trim();

  const issue = async (): Promise<void> => {
    if (!schemaDid || !subjectDid || busy || missingRequired) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      // The `type` claim is the credential's identity. By convention it's the schema title, and the form
      // never asks for it — but the live Warden's /api/issue VALIDATES it as a required claim, so we
      // inject it here when the schema requires it. (Ideally the daemon derives `type` from the schema
      // server-side; until it does, sending it keeps the composer working against the strict endpoint.)
      const claimsToIssue = requiredSet.has('type') && schema?.title ? { type: schema.title, ...claims } : claims;
      setResult(await onIssue(schemaDid, subjectDid, claimsToIssue));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="compose-card">
      <div className="dash-head">
        <h2>Compose a card</h2>
        <p className="dash-lead">
          Issue a credential you assert about someone — an endorsement, a membership, a ticket. The fields come from the
          credential's <em>registered schema</em>; you sign it at your Signet, then it's yours to keep or pass.
        </p>
      </div>
      <div className="compose-card-body">
        <label className="cc-row">
          <span className="cc-row-label">Credential type</span>
          <select value={schemaDid} onChange={(e) => void pickSchema(e.target.value)} disabled={busy}>
            <option value="">{schemas.length === 0 ? '(no schemas registered)' : 'Choose a type…'}</option>
            {schemas.map((s) => (
              <option key={s.schemaDid} value={s.schemaDid}>
                {s.title}
              </option>
            ))}
          </select>
        </label>

        {schema && (
          <>
            <div className="cc-fields">
              {fields.length === 0 ? (
                <p className="dash-empty">This schema has no fields to fill.</p>
              ) : (
                fields.map(([k, prop]) => (
                  <label className="cc-field" key={k}>
                    <span className="cc-label">
                      {prop.title ?? k}
                      {requiredSet.has(k) && <span className="req"> *</span>}
                    </span>
                    <FieldInput prop={prop} value={claims[k]} disabled={busy} onChange={(v) => setClaims((c) => ({ ...c, [k]: v }))} />
                  </label>
                ))
              )}
            </div>

            <label className="cc-row">
              <span className="cc-row-label">About (subject)</span>
              <select value={subject} onChange={(e) => setSubject(e.target.value)} disabled={busy || recipients.length === 0}>
                {recipients.length === 0 ? <option value="">(name someone first)</option> : recipients.map((r) => <option key={r.did} value={r.did}>{r.name}</option>)}
              </select>
            </label>
            <input className="cc-manual" placeholder="…or a DID (did:cid:…)" value={manualSubject} onChange={(e) => setManualSubject(e.target.value)} disabled={busy} />

            <div className="cc-actions">
              <button className="issue-btn" disabled={busy || missingRequired || !subjectDid} onClick={() => void issue()}>
                {busy ? 'Issuing…' : 'Issue card →'}
              </button>
              {missingRequired && <span className="cc-hint">fill the required (*) fields</span>}
            </div>
          </>
        )}

        {result && (
          <div className={`cc-result ${live ? '' : 'cc-result-demo'}`.trim()}>
            {live ? (
              <>✓ Issued <code title={result}>{result.length > 34 ? `${result.slice(0, 20)}…${result.slice(-6)}` : result}</code> — a Warden keymaster-signed credential; it's in your vault, pass it to a peer from the Table.</>
            ) : (
              <>⚠︎ Demo issuance (<b>not signed</b>) — <code title={result}>{result.length > 34 ? `${result.slice(0, 20)}…${result.slice(-6)}` : result}</code> is a placeholder, not a real credential. The live Warden issues a genuine Archon-keymaster-signed VC via <code>POST /api/issue</code> (bind → issue as the session Sovereign).</>
            )}
          </div>
        )}
        {error && <p className="error">{error}</p>}
      </div>
    </section>
  );
}
