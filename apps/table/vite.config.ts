import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Thin client — no Keymaster in the browser (faces hydrate through the Warden control API), so no
// Buffer/crypto polyfill is needed. Port 5175 — clear of hearthold's warden-console (5173) AND the
// Signet Approver (5174), so all three can run together for a MEDIUM+ forge step-up during live tests.
export default defineConfig({
  plugins: [react()],
  server: { port: 5175 },
});
