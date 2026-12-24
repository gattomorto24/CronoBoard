import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(join(dir, e.name)) : Promise.resolve([join(dir, e.name)]))),
  );
  return nested.flat();
}

/**
 * Emits `sw.js` with the exact list of files produced by this build.
 * PDF.js support files are cached on first use instead of up front: they are only
 * needed by some documents.
 */
export function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'cronoboard:service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        const files = (await walk(outDir))
          .map((f) => relative(outDir, f).split(sep).join('/'))
          .filter((f) => f !== 'sw.js' && !f.startsWith('pdfjs/') && !f.endsWith('.map'))
          .sort();
        const hash = createHash('sha256');
        for (const f of files) hash.update(f).update(await readFile(join(outDir, f)));
        const version = hash.digest('hex').slice(0, 12);
        const template = await readFile(resolve('build/sw.template.js'), 'utf8');
        const source = template
          .replace("'__VERSION__'", JSON.stringify(version))
          .replace("['__PRECACHE__']", JSON.stringify(['./', ...files]));
        await writeFile(join(outDir, 'sw.js'), source);
      },
    },
  };
}
