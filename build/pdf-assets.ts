import { createReadStream, existsSync } from 'node:fs';
import { cp } from 'node:fs/promises';
import { join, normalize, resolve } from 'node:path';
import type { Plugin } from 'vite';

const FOLDERS = ['cmaps', 'standard_fonts', 'wasm', 'iccs'] as const;

/** Serves PDF.js fonts, character maps and decoders from our own origin so PDFs work offline. */
export function pdfAssets(): Plugin {
  const source = resolve('node_modules/pdfjs-dist');
  let outDir = 'dist';
  return {
    name: 'cronoboard:pdf-assets',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '').split('?')[0] ?? '');
        const match = /^\/pdfjs\/(\w+)\/([\w.-]+)$/.exec(path);
        if (!match || !FOLDERS.includes(match[1] as (typeof FOLDERS)[number])) return next();
        const file = normalize(join(source, match[1]!, match[2]!));
        if (!file.startsWith(source) || !existsSync(file)) return next();
        if (file.endsWith('.wasm')) res.setHeader('Content-Type', 'application/wasm');
        if (file.endsWith('.js')) res.setHeader('Content-Type', 'text/javascript');
        createReadStream(file).pipe(res);
      });
    },
    async closeBundle() {
      if (!existsSync(outDir)) return;
      await Promise.all(FOLDERS.map((f) => cp(join(source, f), join(outDir, 'pdfjs', f), { recursive: true })));
    },
  };
}
