/**
 * The VC Composer picks a registered schema, then generates its form from that schema's properties. Static render
 * covers the type-picker + empty states (the schema-driven fields load on select, which needs interaction — covered
 * by the mock in dev:table). This locks: the picker lists the registered credential types, and nothing issuable shows
 * until a type is chosen.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';

import { ComposeCardPanel } from './compose-card';
import type { SchemaSummary } from './warden';

const schemas: SchemaSummary[] = [
  { schemaDid: 'did:cid:schema-endorsement', title: 'Endorsement', name: 'endorsement' },
  { schemaDid: 'did:cid:schema-membership', title: 'Membership', name: 'membership' },
];

describe('ComposeCardPanel — schema-driven composer', () => {
  test('renders a credential-type picker listing the registered schemas; nothing issuable until one is chosen', () => {
    const html = renderToStaticMarkup(
      <ComposeCardPanel schemas={schemas} recipients={[{ did: 'did:cid:aegis', name: 'Aegis' }]} onFetchSchema={async () => ({})} onIssue={async () => 'did:cid:vc-1'} />,
    );
    expect(html).toContain('Compose a card');
    expect(html).toContain('Choose a type');
    expect(html).toContain('>Endorsement<');
    expect(html).toContain('>Membership<');
    expect(html).not.toContain('Issue card'); // no schema selected yet → no form / issue
  });

  test('with no registered schemas, says so — and still offers the paste-a-DID path', () => {
    const html = renderToStaticMarkup(<ComposeCardPanel schemas={[]} recipients={[]} onFetchSchema={async () => ({})} onIssue={async () => ''} />);
    expect(html).toContain('no schemas registered');
    expect(html).toContain('paste a schema DID'); // universal support works even with an empty picker
  });

  test('universal schema support — a paste-a-DID input to issue against ANY resolvable schema, not just the picker list', () => {
    const html = renderToStaticMarkup(
      <ComposeCardPanel schemas={schemas} recipients={[{ did: 'did:cid:aegis', name: 'Aegis' }]} onFetchSchema={async () => ({})} onIssue={async () => 'did:cid:vc-1'} />,
    );
    expect(html).toContain('paste a schema DID');
    expect(html).toContain('Load'); // the resolve button
  });
});
