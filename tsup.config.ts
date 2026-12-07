import { readFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

const versionOf = (path: string): string => JSON.parse(readFileSync(path, 'utf8')).version;

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  target: 'node18',
  outDir: 'dist',
  clean: true,
  splitting: false,
  sourcemap: false,
  dts: false,
  banner: {
    js: '#!/usr/bin/env node',
  },
  define: {
    __CLI_VERSION__: JSON.stringify(versionOf('package.json')),
    __SDK_VERSION__: JSON.stringify(versionOf('node_modules/@zernio/node/package.json')),
  },
});
