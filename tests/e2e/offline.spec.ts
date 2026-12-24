import { addNote, elements, enter, expect, newBoard, saved, test } from './helpers';

test('works without a network after the first visit', async ({ page, context, problems }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'Before');
  await saved(page);
  // The worker answers for the page once it controls it.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    const names = await caches.keys();
    while (!(await caches.open(names[0]!).then((c) => c.keys())).length) await new Promise((r) => setTimeout(r, 50));
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(elements(page, 'sticky')).toHaveText('Before');
  await addNote(page, 800, 300, 'Written offline');
  await page.keyboard.press('Control+e');
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.reload();
  await expect(elements(page, 'sticky')).toHaveCount(2);
  problems.length = 0;
});

test('nothing is ever sent anywhere', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) outside.push(r.url());
  });
  await enter(page);
  await page.goto('/#/templates');
  await page.getByRole('button', { name: /Study Notes/ }).first().click();
  await page.getByRole('button', { name: 'Use this template' }).click();
  await expect(elements(page).first()).toBeVisible();
  await page.keyboard.press('Control+e');
  await expect(page.getByRole('dialog').getByRole('img')).toBeVisible();
  expect(outside).toEqual([]);
});
