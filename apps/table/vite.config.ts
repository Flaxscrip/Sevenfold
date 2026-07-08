import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Thin client — no Keymaster in the browser (faces hydrate through the Warden control API), so no
// Buffer/crypto polyfill is needed. Port 5174 to sit beside hearthold's warden-console on 5173.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174 },
});
