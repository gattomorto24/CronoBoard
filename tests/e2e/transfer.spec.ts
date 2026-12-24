import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { addNote, elements, expect, newBoard, saved, test } from './helpers';

async function chooseFile(page: Page, name: string, buffer: Buffer): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: /Drop a file here/ }).click();
  await (await chooser).setFiles({ name, mimeType: 'application/zip', buffer });
}

test('exports a picture in every format', async ({ page }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'Picture <me> & co');
  const signatures: Record<string, RegExp> = { PNG: /^\x89PNG/, JPEG: /^\xff\xd8\xff/, SVG: /^<\?xml/, PDF: /^%PDF-1/ };
  for (const [format, signature] of Object.entries(signatures)) {
    await page.keyboard.press('Control+e');
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: format }).click();
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Export', exact: true }).click();
    const file = await download;
    expect(file.suggestedFilename()).toMatch(new RegExp(`\\.${format === 'JPEG' ? 'jpe?g' : format.toLowerCase()}$`));
    const bytes = await readFile(await file.path());
    expect(bytes.toString('latin1')).toMatch(signature);
    expect(bytes.length).toBeGreaterThan(1000);
    if (format === 'SVG') expect(bytes.toString()).toContain('&lt;me&gt;');
    await expect(dialog).toHaveCount(0);
  }
});

test('a backup brings everything back after the browser is wiped', async ({ page, browser }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'Precious');
  await saved(page);
  await page.goto('/#/transfer');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup' }).click();
  const path = await (await download).path();

  const clean = await browser.newContext({ locale: 'en-US' });
  const other = await clean.newPage();
  await other.goto('http://localhost:4173/');
  await other.getByRole('button', { name: 'Skip' }).click();
  await other.goto('http://localhost:4173/#/transfer');
  await chooseFile(other, 'backup.cronoboard', await readFile(path));
  await other.getByRole('button', { name: 'Add to my boards' }).click();
  await other.goto('http://localhost:4173/#/all');
  await other.getByRole('link', { name: /Open “Untitled/ }).or(other.getByRole('button', { name: /Open “Untitled/ })).first().click();
  await expect(elements(other, 'sticky')).toHaveText('Precious');
  await clean.close();
});

test('a broken file is refused with an explanation', async ({ page, problems }) => {
  await newBoard(page);
  await page.goto('/#/transfer');
  await chooseFile(page, 'fake.cronoboard', Buffer.from('not a zip'));
  await expect(page.getByText('This file is damaged or is not a CronoBoard file.').first()).toBeVisible();
  // The reason is logged on purpose.
  expect(problems.length).toBeGreaterThan(0);
  problems.length = 0;
});
