import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// E2E runs use an isolated data folder (see playwright.config.ts); otherwise the normal local data folder.
const dataDir = process.env.NEXUS_E2E_DATA_DIR ? path.resolve(process.env.NEXUS_E2E_DATA_DIR) : path.resolve(import.meta.dirname, '../../data');
const tokenFile = path.join(dataDir, 'ceo.token');
const apiPort = Number(process.env.NEXUS_PORT ?? 4317);
const ceoToken = () => (fs.existsSync(tokenFile) ? fs.readFileSync(tokenFile, 'utf8').trim() : '');

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: Number(process.env.NEXUS_WEB_PORT ?? 5173),
    strictPort: true,
    proxy: {
      // The local CEO token is injected here, so it never lives in browser storage.
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('proxyReq', (req) => req.setHeader('x-nexus-ceo', ceoToken()));
        },
      },
    },
  },
});
