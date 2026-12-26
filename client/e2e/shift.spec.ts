import { expect, test, type Page } from '@playwright/test';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

async function setUp(page: Page, sector: string, name: string) {
  await page.goto('/');
  await page.getByRole('button', { name: sector }).click();
  await page.getByLabel('Kitchen name').fill(name);
  await page.getByLabel('Your initials').fill('EI');
  await page.getByRole('button', { name: 'Set up this kitchen' }).click();
}
const nav = (page: Page, name: string) => page.getByRole('navigation').getByRole('link', { name }).click();
const more = async (page: Page, name: string | RegExp) => { await nav(page, 'More'); await page.getByRole('main').getByRole('link', { name }).click(); };
const twice = async (page: Page, name: string | RegExp, sure: string | RegExp) => { await page.getByRole('button', { name }).click(); await page.getByRole('button', { name: sure }).click(); };
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

for (const [sector, extras] of [['Restaurant', []], ['Contract dining', ['Cycle menu', 'Test meals']], ['Catering and events', ['Events']]] as [string, string[]][]) {
  test(`${sector}: every screen opens and fits a phone`, async ({ page }) => {
    await setUp(page, sector, 'Demo Kitchen');
    await page.getByRole('button', { name: 'Start shift' }).click();
    for (const s of ['Today', 'Log', 'Checks', 'Prep', 'Reports', 'More']) { await nav(page, s); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await fits(page); }
    for (const s of ['Food safety', 'Plate standards', ...extras, 'History', 'Settings']) { await more(page, new RegExp(`^${s}`)); await expect(page.getByRole('heading', { level: 1, name: s })).toBeVisible(); await fits(page); }
    for (const d of await page.locator('details > summary').all()) if (await d.isVisible()) await d.click();
    await fits(page);
  });
}

test('restaurant PM shift past midnight, start to handoff', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-25T14:05:00-06:00') });
  await setUp(page, 'Restaurant', 'Corner Bistro');
  await page.getByRole('button', { name: /^PM/ }).click();
  await page.getByRole('button', { name: 'Start shift' }).click();
  await expect(page.getByText('Friday, December 25, 2026')).toBeVisible();

  await nav(page, 'Prep');
  await page.getByLabel('Add prep').fill('chicken stock 2gal @prep 9p !');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Priority · by 9:00 PM')).toBeVisible();

  await nav(page, 'Log');
  await page.getByRole('main').getByRole('link', { name: 'Log' }).click();
  await page.getByLabel('Say or type it in one line').fill('waste 2 lb salmon @grill');
  await page.getByRole('button', { name: 'Overcooked' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('2 lb salmon (Grill). Why: Overcooked.')).toBeVisible();

  // Fast taps must all stick.
  await nav(page, 'Checks');
  await expect(page.locator('main [role=checkbox]')).toHaveCount(19);
  await page.evaluate(() => document.querySelectorAll<HTMLElement>('main [role=checkbox]').forEach((b) => b.click()));
  await expect(page.locator('main [role=checkbox][aria-checked=false]')).toHaveCount(0);

  await more(page, /^Food safety/);
  await page.getByLabel('Walk-in cooler temperature').fill('46');
  const log = page.getByRole('button', { name: 'Log', exact: true }).first();
  await expect(log).toBeDisabled();
  await page.getByLabel(/What did you do about it/).fill('Moved product, called service');
  await log.click();
  await page.getByLabel('Start cooling').fill('Demi');
  await page.getByRole('button', { name: 'Start', exact: true }).click();

  // 12:40 AM is still Friday's shift.
  await page.clock.setSystemTime(new Date('2026-12-26T00:40:00-06:00'));
  await nav(page, 'Log');
  await page.getByRole('main').getByRole('link', { name: 'Log' }).click();
  await page.getByLabel('Say or type it in one line').fill('86 ribeye');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await nav(page, 'Today');
  await expect(page.getByText('Friday, December 25, 2026')).toBeVisible();

  await nav(page, 'Reports');
  const report = page.getByTestId('report');
  await expect(report).toContainText('Friday, December 25, 2026 · PM');
  await expect(report).toContainText("86'd: ribeye.");
  await expect(report).toContainText('Walk-in cooler read 46°F (limit 41°F). Corrective action: Moved product, called service');
  await expect(report).toContainText('What went well\nNot recorded');
  await page.locator('li', { hasText: 'What went well' }).getByRole('button', { name: 'None' }).click();
  await expect(report).toContainText('What went well\nNone this shift.');
  await page.getByLabel('Food sales ($)').fill('12,500');
  await page.getByLabel('Labor hours (h)').fill('100');
  await page.getByLabel('Labor hours (h)').blur();
  await expect(report).toContainText('Sales per labor hour: $125');
  await expect(report).toContainText('Food cost %: not recorded');
  await page.getByRole('button', { name: 'Cost and waste' }).click();
  await expect(report).toContainText('2 lb salmon');
  await expect(report).not.toContainText('ribeye');

  await nav(page, 'Today');
  await page.getByRole('link', { name: 'Close shift' }).click();
  await page.getByLabel(/Anything else/).fill('Fryer 2 is slow');
  await twice(page, 'Close shift', 'Tap again to close the shift');
  await expect(page.getByRole('heading', { level: 1, name: 'Reports' })).toBeVisible();

  await page.clock.setSystemTime(new Date('2026-12-26T07:00:00-06:00'));
  await page.reload();
  await nav(page, 'Today');
  await expect(page.getByText('Fryer 2 is slow')).toBeVisible();
  await expect(page.getByText("86'd: ribeye.")).toBeVisible();
  await expect(page.getByText('Cooling failed, needs a decision: Demi')).toBeVisible();
  await expect(page.getByText(/Prep to do, priority: 2 gal chicken stock/)).toBeVisible();
  await page.getByRole('button', { name: "I've read this" }).click();
  await expect(page.getByText(/Read by EI/)).toBeVisible();
});

test('contract dining day shift, with a custom report and no code changes', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-28T10:30:00-06:00') });
  await setUp(page, 'Contract dining', 'Lakeside Commons');
  await more(page, /^Cycle menu/);
  await page.getByLabel('Lunch').fill('Turkey pot pie');
  await page.getByLabel('Lunch').blur();
  await more(page, /^Settings/);
  await page.getByText('Report templates').click();
  await page.getByText('Director summary', { exact: true }).click();
  await page.locator('details details[open]').getByLabel('Report name').fill('Daily client note');
  await page.locator('details details[open]').getByLabel('Report name').blur();
  await nav(page, 'Today');
  await expect(page.getByText('Turkey pot pie')).toBeVisible();
  await page.getByRole('button', { name: 'Start shift' }).click();
  await more(page, /^Test meals/);
  await page.getByLabel('Meal', { exact: true }).fill('Turkey pot pie, pureed');
  for (const b of await page.getByRole('button', { name: 'Yes' }).all()) await b.click();
  await page.getByRole('button', { name: 'Save test meal' }).click();
  await expect(page.getByText('All good')).toBeVisible();
  await nav(page, 'Reports');
  await page.getByLabel('Meals served').fill('240');
  await page.getByLabel('Food cost ($)').fill('900');
  await page.getByLabel('Food cost ($)').blur();
  await expect(page.getByTestId('report')).toContainText('Daily client note');
  await expect(page.getByTestId('report')).toContainText('Cost per meal: $3.75');
});

test('backup, delete the kitchen, restore, and refuse a bad file', async ({ page }) => {
  await setUp(page, 'Restaurant', 'Corner Bistro');
  await page.getByRole('button', { name: 'Start shift' }).click();
  await nav(page, 'Log');
  await page.getByRole('main').getByRole('link', { name: 'Log' }).click();
  await page.getByLabel('Say or type it in one line').fill('win busy night, no send-backs');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC', 'base64');
  await page.locator('input[type=file]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  await expect(page.locator('main img')).toBeVisible();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await more(page, /^Settings/);
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save backup' }).click()]);
  const path = await file.path();
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') });
  await expect(page.getByText('nothing was changed')).toBeVisible();
  await twice(page, 'Delete this kitchen', /Tap again to delete/);
  await expect(page.getByLabel('Kitchen name')).toBeVisible();
  await setUp(page, 'Catering and events', 'Temp');
  await more(page, /^Settings/);
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByText('Restored')).toBeVisible();
  await nav(page, 'Log');
  await expect(page.getByText('busy night, no send-backs.')).toBeVisible();
  await expect(page.locator('main img')).toBeVisible();
});
