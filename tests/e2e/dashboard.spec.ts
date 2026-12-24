import { addNote, canvas, elements, enter, expect, newBoard, saved, test } from './helpers';

test('first visit: three steps, then a real board to play with', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Continue|Get started|Next/ }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('button', { name: /Continue|Next/ }).click();
  await page.getByRole('button', { name: /tour|Explore|Open/i }).first().click();
  await expect(canvas(page)).toBeVisible();
  await expect(elements(page).first()).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Skip' })).toHaveCount(0);
});

test('rename, favourite, trash and restore a board', async ({ page }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'Hello');
  await saved(page);
  await page.goto('/#/');
  const more = page.getByRole('button', { name: /^(More|Actions).*Untitled/ }).first();
  await more.click();
  await page.getByRole('menuitem', { name: 'Rename' }).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Holiday plan');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Holiday plan' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Add “Holiday plan” to favorites' }).first().click();
  await page.goto('/#/favorites');
  await expect(page.getByRole('heading', { name: 'Holiday plan' })).toBeVisible();
  await page.getByRole('button', { name: /(More|Actions).*Holiday plan/ }).click();
  await page.getByRole('menuitem', { name: /trash/i }).click();
  await expect(page.getByRole('heading', { name: 'Holiday plan' })).toHaveCount(0);
  await page.goto('/#/trash');
  await expect(page.getByRole('heading', { name: 'Holiday plan' })).toBeVisible();
  await page.getByRole('button', { name: /(More|Actions).*Holiday plan/ }).click();
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await page.goto('/#/all');
  await expect(page.getByRole('heading', { name: 'Holiday plan' })).toBeVisible();
});

test('permanent deletion always asks first', async ({ page }) => {
  await newBoard(page);
  await page.goto('/#/all');
  await page.getByRole('button', { name: /(More|Actions).*Untitled/ }).click();
  await page.getByRole('menuitem', { name: /trash/i }).click();
  await page.goto('/#/trash');
  await page.getByRole('button', { name: /Empty trash/ }).click();
  const dialog = page.getByRole('alertdialog').or(page.getByRole('dialog'));
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: /Untitled/ })).toBeVisible();
  await page.getByRole('button', { name: /Empty trash/ }).click();
  await dialog.getByRole('button', { name: /Delete|Empty/ }).click();
  await expect(page.getByRole('heading', { name: /Untitled/ })).toHaveCount(0);
});

test('search looks inside boards', async ({ page }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'Aubergine parmigiana');
  await saved(page);
  await page.goto('/#/');
  await page.getByRole('searchbox', { name: 'Search boards and notes' }).fill('parmig');
  await expect(page.getByText('Aubergine parmigiana').first()).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search boards and notes' }).fill('zzzz');
  await expect(page.getByText(/No (boards|results|matches)|Nothing/i).first()).toBeVisible();
});

test('every template opens as an editable board', async ({ page }) => {
  await enter(page);
  await page.goto('/#/templates');
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(12);
  for (const name of ['Weekly Planner', 'Kanban', 'Mind Map']) {
    await page.goto('/#/templates');
    await page.getByRole('button', { name: new RegExp(name) }).first().click();
    await page.getByRole('button', { name: 'Use this template' }).click();
    await expect(elements(page).filter({ hasText: /\w/ }).nth(4)).toBeVisible();
  }
});

test('settings apply at once and are remembered', async ({ page }) => {
  await enter(page);
  await page.keyboard.press('Control+,');
  const dialog = page.getByRole('dialog');
  await dialog.getByText('General', { exact: true }).first().click();
  await dialog.getByRole('combobox', { name: 'Language' }).or(dialog.getByRole('radio', { name: 'Italiano' })).first().click();
  await page.getByRole('option', { name: 'Italiano' }).or(page.getByRole('menuitemradio', { name: 'Italiano' })).first().click({ timeout: 1500 }).catch(() => undefined);
  await expect(page.locator('html')).toHaveAttribute('lang', 'it');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Nuova lavagna' }).first()).toBeVisible();
});

test('two tabs on the same board stay in step', async ({ page, context }) => {
  await newBoard(page);
  await addNote(page, 400, 300, 'From tab one');
  await saved(page);
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(elements(other, 'sticky')).toHaveText('From tab one');
  await addNote(page, 800, 300, 'Added later');
  await expect(elements(other, 'sticky')).toHaveCount(2);
  await other.keyboard.press('Escape');
  await addNote(other, 400, 650, 'From tab two');
  await expect(elements(page, 'sticky')).toHaveCount(3);
});
