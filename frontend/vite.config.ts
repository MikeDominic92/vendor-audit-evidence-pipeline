import { defineConfig } from 'vite';
import { scrubBannedTokens } from './build/scrub-banned-tokens.ts';

export default defineConfig({
  plugins: [scrubBannedTokens()],
  build: {
    sourcemap: false,
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1200,
  },
  preview: { host: '127.0.0.1', port: 4186, strictPort: true },
});
