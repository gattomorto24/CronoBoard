import { writeFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { elements, enter, expect, test } from '../e2e/helpers';

/**
 * Measures instead of promising. Numbers depend on the machine: run it on yours with
 * `npm run test:perf`. The limits below only catch serious regressions.
 */

interface Frames {
  frames: number;
  median: number;
  p95: number;
  worst: number;
}

const COLUMNS = 40;

/** Writes a board straight into IndexedDB: notes, shapes, text and connectors in a grid. */
async function seed(page: Page, count: number): Promise<string> {
  return page.evaluate(
    async ({ count, columns }) => {
      const open = indexedDB.open('cronoboard');
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error as Error);
      });
      const boardId = `perf-${count}`;
      const now = Date.now();
      const text = (size: number) => ({ font: 'sans', size, weight: 400, align: 'left', lineHeight: 1.45, color: null });
      const doc = (s: string) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: s }] }] });
      const tx = db.transaction(['boards', 'elements'], 'readwrite');
      tx.objectStore('boards').put({
        id: boardId, workspaceId: 'main', folderId: null, name: boardId, color: 'blue', favorite: false, elementCount: count,
        canvas: { background: 'default', grid: 'dots', gridSize: 24, snapToGrid: false },
        viewport: { x: 40, y: 80, zoom: 0.5 }, createdAt: now, updatedAt: now, openedAt: now, trashedAt: null, schemaVersion: 1,
      });
      const ids: string[] = [];
      for (let i = 0; i < count; i++) {
        const base = {
          id: `p${i}`, boardId, x: (i % columns) * 240, y: Math.floor(i / columns) * 200, w: 200, h: 140, rotation: 0, z: i + 1,
          opacity: 1, locked: false, groupId: null, createdAt: now, updatedAt: now,
        };
        const kind = i % 4;
        ids.push(base.id);
        tx.objectStore('elements').put(
          kind === 0
            ? { ...base, type: 'sticky', color: '#FFF1A8', title: null, content: doc(`Note number ${i} with a few words`), text: text(16), autoHeight: false, shadow: true }
            : kind === 1
              ? { ...base, type: 'shape', shape: 'rounded', fill: 'blue-soft', stroke: 'blue', strokeWidth: 1.5, strokeStyle: 'solid', radius: 12, content: doc(`Shape ${i}`), text: text(14), verticalAlign: 'middle', shadow: false }
              : kind === 2
                ? { ...base, type: 'text', h: 26, content: doc(`Some text ${i}`), text: text(18) }
                : { ...base, type: 'connector', kind: 'curved', from: { elementId: `p${i - 3}`, anchor: 'auto', x: 0, y: 0 }, to: { elementId: `p${i - 2}`, anchor: 'auto', x: 0, y: 0 }, stroke: 'ink-2', strokeWidth: 2, strokeStyle: 'solid', startHead: 'none', endHead: 'arrow', label: '' },
        );
      }
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error as Error);
      });
      db.close();
      return boardId;
    },
    { count, columns: COLUMNS },
  );
}

/** Time between frames while `action` runs. */
async function record(page: Page, action: () => Promise<void>): Promise<Frames> {
  await page.evaluate(() => {
    const w = window as unknown as { stamps: number[]; on: boolean };
    const stamps: number[] = [];
    w.stamps = stamps;
    w.on = true;
    const tick = (t: number) => {
      stamps.push(t);
      if (w.on && w.stamps === stamps) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await action();
  const gaps = await page.evaluate(() => {
    const w = window as unknown as { stamps: number[]; on: boolean };
    w.on = false;
    return w.stamps.slice(1).map((t, i) => t - w.stamps[i]!);
  });
  const sorted = gaps.toSorted((a, b) => a - b);
  const at = (q: number) => Math.round((sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0) * 10) / 10;
  return { frames: gaps.length, median: at(0.5), p95: at(0.95), worst: at(1) };
}

const results: Record<string, unknown>[] = [];

for (const count of [500, 1000, 2000]) {
  test(`${count} elements`, async ({ page }) => {
    await enter(page);
    const id = await seed(page, count);
    // The first visit also downloads the whole app for offline use. That is not what is measured here.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
    const opened = await page.evaluate(
      (hash) =>
        new Promise<number>((resolve) => {
          const start = performance.now();
          const observer = new MutationObserver(() => {
            if (!document.querySelector('[data-element-id]')) return;
            observer.disconnect();
            // Two frames later the content has been painted.
            requestAnimationFrame(() => requestAnimationFrame(() => resolve(Math.round(performance.now() - start))));
          });
          observer.observe(document.body, { childList: true, subtree: true });
          location.hash = hash;
        }),
      `#/board/${id}`,
    );
    const mounted = await elements(page).count();
    expect(mounted, 'only what is near the screen is mounted').toBeLessThan(count);
    await page.waitForTimeout(400);

    const pan = await record(page, async () => {
      await page.mouse.move(700, 450);
      for (let i = 0; i < 60; i++) await page.mouse.wheel(i < 30 ? 60 : -60, i % 20 < 10 ? 20 : -20);
    });
    const zoom = await record(page, async () => {
      await page.keyboard.down('Control');
      for (let i = 0; i < 40; i++) await page.mouse.wheel(0, i < 20 ? 40 : -40);
      await page.keyboard.up('Control');
    });
    await page.waitForTimeout(300);
    const box = (await elements(page, 'sticky').nth(2).boundingBox())!;
    const drag = await record(page, async () => {
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.down();
      for (let i = 0; i < 60; i++) await page.mouse.move(box.x + 20 + i * 5, box.y + 20 + i * 2);
      await page.mouse.up();
    });
    await page.keyboard.press('Control+a');
    const dragAll = await record(page, async () => {
      await page.mouse.move(box.x + 330, box.y + 145);
      const other = (await elements(page, 'sticky').nth(4).boundingBox())!;
      await page.mouse.move(other.x + 15, other.y + 15);
      await page.mouse.down();
      for (let i = 0; i < 40; i++) await page.mouse.move(other.x + 15 + i * 4, other.y + 15 + i * 2);
      await page.mouse.up();
    });
    results.push({ count, opened, mounted, pan, zoom, drag, dragAll });
    console.log(JSON.stringify(results.at(-1)));
    expect(opened).toBeLessThan(5000);
    expect(pan.median).toBeLessThan(60);
    expect(drag.median).toBeLessThan(60);
  });
}

test.afterAll(async () => {
  if (results.length) await writeFile('test-results/perf.json', JSON.stringify(results, null, 2)).catch(() => undefined);
});
