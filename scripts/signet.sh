#!/usr/bin/env bash
# Signet approver TUI — the interactive tool for approving/denying control-plane requests
# (login step-ups, SEALED-face reveals, spend halts) at your Signet, PIN-gated. Replaces the
# raw curl /api/approve dance: run it, arrow to a pending item, press `a`, enter your PIN.
#
# It's Hearthold's `signet-tui` package (from our ~/hearthold-dep clone). Needs `ink`+`react`,
# which we install into that clone once (npm install --no-save ink react in ~/hearthold-dep).
#
# Usage:   bash scripts/signet.sh              # defaults to the node Signet at :4311
#          HEARTHOLD_CONTROL_URL=http://127.0.0.1:4311 bash scripts/signet.sh
# Run it in your OWN terminal (it needs a real TTY for keyboard input).
set -euo pipefail

TUI="${HOME}/hearthold-dep/packages/signet-tui/dist/index.js"
export HEARTHOLD_CONTROL_URL="${HEARTHOLD_CONTROL_URL:-http://127.0.0.1:4311}"

if [ ! -f "$TUI" ]; then
  echo "signet-tui not built at $TUI — run 'npm run build' in ~/hearthold-dep first." >&2
  exit 1
fi
if ! node -e "require.resolve('ink')" 2>/dev/null; then
  echo "ink not installed in ~/hearthold-dep — installing (one-time)…" >&2
  ( cd "${HOME}/hearthold-dep" && npm install --no-save ink react )
fi

echo "→ Signet approver on ${HEARTHOLD_CONTROL_URL}  (↑/↓ select · a approve · d deny · q quit)" >&2
exec node "$TUI"
