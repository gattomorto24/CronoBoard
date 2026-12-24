import { test as base, expect, type Locator, type Page } from '@playwright/test';

/** Every test fails if the page logs an error or throws. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (e) => problems.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') problems.push(m.text());
      });
      // Playwright intercepts the file picker only while someone listens. Switching that on and off
      // races with the key press that opens the picker, so one listener stays for the whole test.
      page.on('filechooser', () => undefined);
      await use(problems);
      expect(problems, 'errors in the console').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const canvas = (page: Page): Locator => page.getByRole('application');
export const elements = (page: Page, type?: string): Locator => page.locator(type ? `[data-element-id][data-type="${type}"]` : '[data-element-id]');

export async function enter(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Skip' }).click();
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible();
}

export async function newBoard(page: Page): Promise<void> {
  await enter(page);
  await page.getByRole('button', { name: 'New board' }).first().click();
  await expect(canvas(page)).toBeVisible();
}

export async function addNote(page: Page, x: number, y: number, text: string): Promise<void> {
  await page.keyboard.press('n');
  await page.mouse.click(x, y);
  await page.keyboard.type(text);
  await expect(elements(page, 'sticky').filter({ hasText: text })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
}

/** The indicator says "All changes saved" only after IndexedDB has confirmed the write. */
export async function saved(page: Page): Promise<void> {
  await expect(page.getByRole('status').filter({ hasText: 'All changes saved' }).first()).toBeVisible();
}

export async function drag(page: Page, from: [number, number], to: [number, number]): Promise<void> {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 5 });
  await page.mouse.move(...to, { steps: 5 });
  await page.mouse.up();
}

/** Bounding box once the entrance animation is over. */
export async function boxOf(locator: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  await locator.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  return (await locator.boundingBox())!;
}

export async function centerOf(locator: Locator): Promise<[number, number]> {
  const box = await boxOf(locator);
  return [box.x + box.width / 2, box.y + box.height / 2];
}

/** A tiny two-page PDF with real text on each page. */
export function samplePdf(): Buffer {
  const text = (s: string) => `BT /F1 28 Tf 40 120 Td (${s}) Tj ET`;
  const stream = (s: string) => `<< /Length ${s.length} >>\nstream\n${s}\nendstream`;
  const page = (content: number) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 7 0 R >> >> /Contents ${content} 0 R >>`;
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', page(5), page(6), stream(text('Page one')), stream(text('Page two')), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => {
    const at = out.length;
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 8\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** 40 × 20 red PNG. */
export const samplePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAYAAAD0In+KAAAAEUlEQVR4nGP4z8DwH4QZYAwAR8oH+VmPi3AAAAAASUVORK5CYII=', 'base64');
