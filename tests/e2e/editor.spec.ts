import { addNote, boxOf, canvas, centerOf, drag, elements, expect, newBoard, samplePdf, samplePng, saved, test } from './helpers';

test.beforeEach(({ page }) => newBoard(page));

test('a note survives a refresh', async ({ page }) => {
  await page.keyboard.press('n');
  await page.mouse.click(400, 300);
  await page.keyboard.type('Buy milk');
  await page.keyboard.press('Enter');
  await page.keyboard.type('and bread');
  await page.keyboard.press('Escape');
  await saved(page);
  await page.reload();
  await expect(elements(page, 'sticky')).toHaveText(/Buy milk\s*and bread/);
});

test('closing the tab right after typing loses nothing', async ({ page }) => {
  await addNote(page, 400, 300, 'Last words');
  await page.reload();
  await expect(elements(page, 'sticky')).toHaveText('Last words');
});

test('creates every kind of element from the keyboard', async ({ page }) => {
  await addNote(page, 250, 220, 'Note');
  await page.keyboard.press('r');
  await drag(page, [500, 160], [680, 260]);
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await page.mouse.click(780, 180);
  await page.keyboard.type('Plain text');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('k');
  await page.mouse.click(300, 480);
  await page.keyboard.type('First');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Second');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('b');
  await page.mouse.click(700, 480);
  await page.keyboard.type('Cell');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.keyboard.press('p');
  await drag(page, [900, 300], [1000, 360]);
  await page.keyboard.press('v');
  for (const type of ['sticky', 'shape', 'text', 'checklist', 'table', 'drawing']) await expect(elements(page, type), type).toHaveCount(1);
  // Typed without any pause after the click: nothing may be lost.
  await expect(elements(page, 'checklist')).toContainText('First');
  await expect(elements(page, 'checklist').getByRole('checkbox', { name: 'Second' })).toHaveCount(1);
  await expect(elements(page, 'table')).toContainText('Cell');
});

test('undo and redo keep selection and content coherent', async ({ page }) => {
  await addNote(page, 400, 300, 'One');
  await addNote(page, 800, 300, 'Two');
  const two = elements(page, 'sticky').filter({ hasText: 'Two' });
  const before = await boxOf(two);
  await drag(page, await centerOf(two), [900, 500]);
  await expect.poll(async () => (await boxOf(two)).y).toBeGreaterThan(before.y + 100);
  await page.keyboard.press('Control+z');
  await expect.poll(async () => Math.round((await boxOf(two)).y)).toBe(Math.round(before.y));
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(async () => (await boxOf(two)).y).toBeGreaterThan(before.y + 100);
  await two.click();
  await page.keyboard.press('Delete');
  await expect(elements(page)).toHaveCount(1);
  await page.keyboard.press('Control+z');
  await expect(two).toHaveText('Two');
});

test('an arrow stays attached when a note moves', async ({ page }) => {
  await addNote(page, 350, 300, 'From');
  await addNote(page, 850, 300, 'To');
  await page.keyboard.press('c');
  await drag(page, [350, 300], [850, 300]);
  await page.keyboard.press('v');
  const line = elements(page, 'connector').locator('path').first();
  const before = await line.getAttribute('d');
  await drag(page, await centerOf(elements(page, 'sticky').filter({ hasText: 'To' })), [900, 600]);
  await expect.poll(() => line.getAttribute('d')).not.toBe(before);
  await elements(page, 'sticky').filter({ hasText: 'To' }).click();
  await page.keyboard.press('Delete');
  await expect(elements(page, 'connector')).toHaveCount(0);
  await page.keyboard.press('Control+z');
  await expect(elements(page, 'connector')).toHaveCount(1);
});

test('copy, duplicate, group, lock and stack from the keyboard', async ({ page }) => {
  await addNote(page, 400, 300, 'Copy me');
  await elements(page, 'sticky').click();
  await page.keyboard.press('Control+d');
  await expect(elements(page, 'sticky')).toHaveCount(2);
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Control+g');
  await page.keyboard.press('Escape');
  await elements(page, 'sticky').first().click({ position: { x: 5, y: 5 } });
  await expect(page.getByText('2 elements').first()).toBeVisible();
  await page.keyboard.press('Control+Shift+l');
  await page.keyboard.press('Delete');
  await expect(elements(page, 'sticky')).toHaveCount(2);
  await page.keyboard.press('Control+Shift+l');
  await page.keyboard.press('Delete');
  await expect(elements(page)).toHaveCount(0);
});

test('letters type while editing and never switch tool', async ({ page }) => {
  await page.keyboard.press('n');
  await page.mouse.click(400, 300);
  await page.keyboard.type('vnrtpk [] 0123 ?');
  await expect(elements(page)).toHaveCount(1);
  await expect(elements(page, 'sticky')).toContainText('vnrtpk [] 0123 ?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('zoom and pan with keyboard, wheel and space', async ({ page }) => {
  await addNote(page, 700, 400, 'Zoom');
  const note = elements(page, 'sticky');
  const width = async () => (await boxOf(note)).width;
  const start = await width();
  await page.keyboard.press('+');
  await expect.poll(width).toBeGreaterThan(start * 1.05);
  await page.keyboard.press('0');
  await expect.poll(async () => Math.round(await width())).toBe(Math.round(start));
  await page.mouse.move(700, 400);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect.poll(width).toBeGreaterThan(start);
  const x = (await boxOf(note)).x;
  await page.keyboard.down('Space');
  await drag(page, [300, 700], [420, 700]);
  await page.keyboard.up('Space');
  await expect.poll(async () => Math.round((await boxOf(note)).x - x)).toBe(120);
});

test('images and PDFs are stored, not linked', async ({ page }) => {
  const pick = async (command: string, name: string, mimeType: string, buffer: Buffer) => {
    const chooser = page.waitForEvent('filechooser');
    await page.keyboard.press(command);
    await (await chooser).setFiles({ name, mimeType, buffer });
  };
  await pick('i', 'red.png', 'image/png', samplePng);
  await expect(elements(page, 'image').locator('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await pick('f', 'notes.pdf', 'application/pdf', samplePdf());
  const pdf = elements(page, 'file');
  await expect(pdf).toContainText('notes.pdf');
  await expect(pdf.locator('canvas, img').first()).toBeVisible({ timeout: 15_000 });
  await expect(pdf).toContainText('2');
  await saved(page);
  await page.reload();
  await expect(elements(page, 'image').locator('img')).toHaveJSProperty('complete', true);
  await expect(pdf.locator('canvas, img').first()).toBeVisible({ timeout: 15_000 });
});

test('the command palette runs commands and finds words on the board', async ({ page }) => {
  await addNote(page, 400, 300, 'Pomegranate');
  await page.keyboard.press('Control+k');
  const palette = page.getByRole('dialog');
  await palette.getByRole('combobox').fill('pomegr');
  await expect(palette.getByRole('option').filter({ hasText: 'Pomegranate' }).first()).toBeVisible();
  await palette.getByRole('combobox').fill('toggle insp');
  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
});

test('the board can be used without a mouse', async ({ page }) => {
  await addNote(page, 400, 300, 'First');
  await addNote(page, 800, 300, 'Second');
  await canvas(page).focus();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await page.keyboard.type(' edited');
  await page.keyboard.press('Escape');
  await expect(elements(page).filter({ hasText: 'edited' })).toHaveCount(1);
  const x = (await boxOf(elements(page).filter({ hasText: 'edited' }))).x;
  await page.keyboard.press('ArrowRight');
  await expect.poll(async () => (await boxOf(elements(page).filter({ hasText: 'edited' }))).x).toBeGreaterThan(x);
});

test('an earlier version can be brought back', async ({ page }) => {
  await addNote(page, 400, 300, 'Keep this');
  await saved(page);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('version history');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Save a version now' }).click();
  await expect(dialog.getByRole('button', { name: 'Restore this version' })).toBeEnabled();
  await page.keyboard.press('Escape');
  await elements(page, 'sticky').click();
  await page.keyboard.press('Delete');
  await expect(elements(page)).toHaveCount(0);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('version history');
  await page.keyboard.press('Enter');
  await dialog.getByRole('button', { name: 'Restore this version' }).click();
  await expect(elements(page, 'sticky')).toHaveText('Keep this');
});
