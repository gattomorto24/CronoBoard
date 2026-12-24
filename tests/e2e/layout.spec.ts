import { canvas, elements, enter, expect, test } from './helpers';

const SIZES = [
  [1920, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 768],
  [390, 844],
] as const;

for (const [width, height] of SIZES) {
  test(`nothing overflows at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await enter(page);
    for (const route of ['', 'all', 'templates', 'trash', 'transfer']) {
      await page.goto(`/#/${route}`);
      await expect(page.locator('main h1')).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), route).toBeLessThanOrEqual(0);
    }
    await page.goto('/#/');
    await page.getByRole('button', { name: 'New board' }).first().click();
    await expect(canvas(page)).toBeVisible();
    const toolbar = (await page.getByRole('toolbar').last().boundingBox())!;
    expect(toolbar.x).toBeGreaterThanOrEqual(0);
    expect(toolbar.x + toolbar.width).toBeLessThanOrEqual(width);
    expect(toolbar.y + toolbar.height).toBeLessThanOrEqual(height);
  });
}

test.describe('phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('taps create and select, the inspector opens as a sheet', async ({ page }) => {
    await enter(page);
    await page.getByRole('button', { name: 'New board' }).first().tap();
    await page.getByRole('toolbar').last().getByRole('button', { name: /Sticky note/ }).tap();
    await page.touchscreen.tap(190, 300);
    await expect(elements(page, 'sticky')).toHaveCount(1);
    await page.keyboard.type('Tapped');
    await expect(elements(page, 'sticky')).toContainText('Tapped');
    await page.touchscreen.tap(190, 650);
    await elements(page, 'sticky').tap();
    await page.getByRole('button', { name: 'Board settings' }).first().tap();
    const sheet = page.getByRole('complementary').or(page.getByRole('dialog')).last();
    await expect(sheet).toBeVisible();
    const box = (await sheet.boundingBox())!;
    expect(box.width).toBeGreaterThan(380);
    expect(box.y).toBeGreaterThan(200);
  });

  test('two fingers zoom', async ({ page, context }) => {
    await enter(page);
    await page.goto('/#/templates');
    await page.getByRole('button', { name: /Kanban/ }).first().tap();
    await page.getByRole('button', { name: 'Use this template' }).tap();
    const first = elements(page, 'shape').first();
    await expect(first).toBeVisible();
    const before = (await first.boundingBox())!.width;
    const cdp = await context.newCDPSession(page);
    const touch = (type: string, gap: number) =>
      cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: type === 'touchEnd' ? [] : [{ x: 195 - gap, y: 420, id: 1 }, { x: 195 + gap, y: 420, id: 2 }] });
    await touch('touchStart', 40);
    for (let gap = 45; gap <= 100; gap += 5) await touch('touchMove', gap);
    await touch('touchEnd', 0);
    await expect.poll(async () => (await elements(page, 'shape').first().boundingBox())!.width).toBeGreaterThan(before * 1.5);
  });
});
