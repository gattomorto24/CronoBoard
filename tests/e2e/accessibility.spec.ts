import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { elements, enter, expect, test } from './helpers';

async function audit(page: Page, where: string): Promise<void> {
  // Mid-animation colours are not what people read.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect.soft(
    violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} — ${n.failureSummary?.split('\n')[1]?.trim()}`).join(' | ')}`),
    where,
  ).toEqual([]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    test('pages have no detectable accessibility problems', async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('button', { name: 'Skip' })).toBeVisible();
      await audit(page, 'onboarding');
      await enter(page);
      for (const route of ['', 'templates', 'trash', 'transfer']) {
        await page.goto(`/#/${route}`);
        await expect(page.locator('main h1')).toBeVisible();
        await audit(page, route || 'home');
      }
    });

    test('the editor and its windows have no detectable accessibility problems', async ({ page }) => {
      await enter(page);
      await page.goto('/#/templates');
      await page.getByRole('button', { name: /Project/ }).first().click();
      await audit(page, 'template preview');
      await page.getByRole('button', { name: 'Use this template' }).click();
      const note = elements(page).filter({ hasText: /\w/ }).first();
      await expect(note).toBeVisible();
      await audit(page, 'editor');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Control+.');
      await audit(page, 'inspector');
      await page.keyboard.press('Escape');
      for (const [keys, name] of [
        ['Control+k', 'palette'],
        ['Control+e', 'export'],
        ['Control+,', 'settings'],
        ['?', 'shortcuts'],
      ] as const) {
        await page.keyboard.press(keys);
        await expect(page.getByRole('dialog')).toBeVisible();
        await audit(page, name);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog')).toHaveCount(0);
      }
    });
  });
}
