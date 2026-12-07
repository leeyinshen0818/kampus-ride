import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // `wrangler dev` runs the Worker on :8787
    proxy: {
      '/api': 'http://127.0.0.1:8787',
      '/bot': 'http://127.0.0.1:8787',
    },
    // Testing inside Telegram via `cloudflared tunnel --url http://localhost:5173`
    allowedHosts: ['.trycloudflare.com'],
  },
});
