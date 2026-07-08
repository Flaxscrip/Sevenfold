/**
 * The Table — the play surface. Loads a vault snapshot, hydrates each card's face through the Warden
 * (PUBLIC-only in P1; everything else renders obsidian), and lays the cards out as a spread.
 *
 * Data source: mock by default so `npm run dev:table` runs standalone; set `VITE_DATASOURCE=live` to
 * drive a running Warden control daemon. A kernel event bus is instantiated here — it will carry
 * `card:reveal` etc. once triage lands (P1, next step); wired now so the plumbing exists.
 */
import { useEffect, useMemo, useState } from 'react';
import type { WardenSnapshot } from '@hearthold/control-types';
import { createBus } from '@sevenfold/cardstock/bus';

import { Card } from './cards';
import { liveSource, type CardFace, type DataSource } from './warden';
import { mockSource } from './mock';

type Theme = 'hearth' | 'ledger';

const source: DataSource = (import.meta.env.VITE_DATASOURCE as string | undefined) === 'live' ? liveSource : mockSource;
const IS_LIVE = source === liveSource;

// The AuthzTier the Table's session claims: STANDING on the home plane (decision #2) — clears
// PUBLIC/LOW faces, obsidian above. A live Signet step-up (production wiring) would raise this.
const SESSION_TIER = 1;

export function App(): React.JSX.Element {
  const bus = useMemo(() => createBus(), []);
  const [snapshot, setSnapshot] = useState<WardenSnapshot | null>(null);
  const [faces, setFaces] = useState<Record<string, CardFace>>({});
  const [theme, setTheme] = useState<Theme>('hearth');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.body.className = `theme-${theme}`;
  }, [theme]);

  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const snap = await source.snapshot();
        if (!live) return;
        setSnapshot(snap);
        // Request every face at the session tier; the Warden decides what hydrates. A refusal comes
        // back as a `granted:false` CardFace (obsidian); a real failure throws → we drop that entry,
        // and the Card renders obsidian for the absent face rather than the whole spread failing.
        const settled = await Promise.all(
          snap.vault.map(async (item) => {
            try {
              return [item.id, await source.faces.getCardFace(item.id, SESSION_TIER)] as const;
            } catch {
              return null;
            }
          }),
        );
        if (live) setFaces(Object.fromEntries(settled.filter((e): e is [string, CardFace] => e !== null)));
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e));
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  // Bus is not yet emitted from (triage is the next step) — reference it so the wiring is intentional.
  void bus;

  return (
    <div className="app">
      <header>
        <h1>
          Sevenfold <small>The Table {IS_LIVE ? '· live' : '· demo vault'}</small>
        </h1>
        <div className="theme-toggle">
          <button className={theme === 'hearth' ? 'active' : ''} onClick={() => setTheme('hearth')}>
            Hearth
          </button>
          <button className={theme === 'ledger' ? 'active' : ''} onClick={() => setTheme('ledger')}>
            Ledger
          </button>
        </div>
      </header>

      {error && <p className="error">Could not reach the Warden: {error}</p>}

      <main className="spread">
        {snapshot?.vault.map((item) => (
          <Card key={item.id} item={item} face={faces[item.id]} />
        ))}
        {snapshot && snapshot.vault.length === 0 && <p className="empty">The vault is empty.</p>}
      </main>

      <footer className="legend">
        <span><i className="dot s-public" /> PUBLIC</span>
        <span><i className="dot s-low" /> LOW</span>
        <span><i className="dot s-medium" /> MEDIUM</span>
        <span><i className="dot s-high" /> HIGH</span>
        <span><i className="dot s-sealed" /> SEALED</span>
      </footer>
    </div>
  );
}
