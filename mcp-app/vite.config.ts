import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { tsImport } from 'tsx/esm/api';

// Resolve the shared plugin's parsers from this package in a standalone worktree.
const { scrubBannedTokens }: typeof import('../frontend/build/scrub-banned-tokens.ts') =
  await tsImport('../frontend/build/scrub-banned-tokens.ts', {
    parentURL: import.meta.url, tsconfig: './tsconfig.json',
  });

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    scrubBannedTokens(),
    !isSsrBuild && viteSingleFile({ outputFileName: 'app.html' }),
  ],
  ssr: { noExternal: true },
  build: {
    target: isSsrBuild ? 'node22' : 'es2022',
    // An HTML-only rebuild must leave the installed server available for restart.
    emptyOutDir: false,
    minify: true,
    modulePreload: false,
    rolldownOptions: isSsrBuild ? {
      output: { entryFileNames: 'server.mjs', codeSplitting: false },
    } : {},
  },
}));
