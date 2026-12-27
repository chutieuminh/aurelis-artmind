import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const demo = process.env.VITE_DEMO_MODE === 'true';
const [owner, repo] = (process.env.GITHUB_REPOSITORY || 'local/ArtMind').split('/');
const pagesBase = repo.toLowerCase() === owner.toLowerCase() + '.github.io' ? '/' : '/' + repo + '/';

export default defineConfig({
  base: demo && process.env.GITHUB_ACTIONS === 'true' ? pagesBase : '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      // Proxy API & uploaded media calls to the Express server in dev to avoid CORS friction.
      '/api': { target: 'http://localhost:4000', changeOrigin: true },
      '/uploads': { target: 'http://localhost:4000', changeOrigin: true },
    },
  },
});
