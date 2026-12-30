import { defineConfig } from 'vite';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';

// Collect every generated html page (route index.html files + 404.html) as a multi-page entry.
const pages = globSync('**/*.html', {
  cwd: process.cwd(),
  exclude: ['node_modules/**', 'dist/**', '.trae/**', 'outbox/**', 'qa-report/**', 'public/**'],
});

const input: Record<string, string> = {};
for (const raw of pages) {
  const p = raw.replace(/\\/g, '/');
  const key = p.replace(/\/?index\.html$/, '').replace(/\//g, '-') || 'home';
  input[key] = resolve(process.cwd(), p);
}

export default defineConfig({
  appType: 'mpa',
  build: {
    target: 'es2022',
    cssCodeSplit: true,
    assetsInlineLimit: 4096,
    rollupOptions: { input },
  },
  server: { port: 5173 },
  preview: { port: 4173 },
});
