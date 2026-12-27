import { expect, test, type Page } from '@playwright/test';

const open = (page: Page, title: string) => page.getByRole('navigation').getByRole('button', { name: title }).click();
const level = (page: Page, name: string) => page.getByText(name, { exact: true }).click();
const playback = (page: Page) => page.getByRole('region', { name: 'Playback' });
// Small screens show one part at a time, wide ones show them all and have no tabs.
const view = async (page: Page, name: string) => {
  const tab = page.getByRole('group', { name: 'Show' }).getByRole('button', { name });
  if (await tab.isVisible()) await tab.click();
};
const runAll = (page: Page) => page.getByRole('button', { name: 'Run to the end' }).click();

// Any error in the page fails the test, even if everything looks fine on screen.
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

test('write skew empties the hospital, and SERIALIZABLE saves it', async ({ page }) => {
  await open(page, 'The empty hospital');
  await level(page, 'Repeatable read');
  await runAll(page);
  await expect(page.getByText('Rule broken:')).toBeVisible();
  await expect(page.getByText('0 on call')).toBeVisible();

  await level(page, 'Serializable');   // stays at the end, so the new ending shows right away
  await expect(page.getByText('Rule held:')).toBeVisible();
  await expect(playback(page).getByText('T2 got rolled back.')).toBeVisible();
});

test('stepping back undoes a step', async ({ page }) => {
  await page.getByRole('button', { name: 'Next step' }).click();
  await page.getByRole('button', { name: 'Next step' }).click();
  await expect(playback(page).getByText('T1 writes wallet = 5000')).toBeVisible();
  await page.getByRole('button', { name: 'Step back' }).click();
  await expect(playback(page).getByText('T1 writes wallet = 5000')).toHaveCount(0);
});

test('arrow keys step through time', async ({ page }) => {
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByText('Step 1 of 7')).toBeVisible();
});

test('locking the read fixes the double spend in every order', async ({ page }) => {
  await open(page, 'double spend');
  await page.getByRole('button', { name: 'Edit steps' }).click();
  for (const position of [3, 4]) {
    await page.getByRole('button', { name: `Edit step ${position}` }).click();
    await page.getByLabel('What it does').selectOption('Read a row and lock it');
    await page.getByRole('button', { name: 'Save step' }).click();
  }
  await expect(page.getByText('FOR UPDATE')).toHaveCount(2);
  await view(page, 'Fix it');
  await page.getByRole('button', { name: 'Try every order' }).click();
  await expect(page.getByText('The rule held in all 252 possible orders.')).toBeVisible();
  await expect(page.getByText('Solved')).toHaveCount(1);
});

test('nothing covers the form while editing on a small screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Edit steps' }).click();
  await expect(playback(page)).toBeHidden();
  await page.getByRole('button', { name: 'Done editing' }).click();
  await expect(playback(page)).toBeVisible();
});

test('the form explains what is wrong instead of saving nonsense', async ({ page }) => {
  await page.getByRole('button', { name: 'Edit steps' }).click();
  await page.getByRole('button', { name: 'Edit step 2' }).click();
  await page.getByLabel('Number', { exact: true }).fill('lots');
  await page.getByRole('button', { name: 'Save step' }).click();
  await expect(page.getByRole('alert')).toHaveText('Use whole numbers up to a billion.');
  await expect(page.getByLabel('Number', { exact: true })).toBeFocused();
  await expect(page.getByLabel('Number', { exact: true })).toHaveAttribute('aria-invalid', 'true');
});

test('a copied link opens the same edited lab in a fresh browser', async ({ page, context, browser, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, 'The hallway standoff');
  await level(page, 'Serializable');
  await page.getByRole('button', { name: 'Edit steps' }).click();
  await page.getByRole('button', { name: 'Delete step 8' }).click();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link.startsWith(baseURL!)).toBe(true);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'The hallway standoff' })).toBeVisible();
  await expect(other.getByRole('radio', { name: 'Serializable' })).toBeChecked();
  await expect(other.getByLabel('Timeline').getByText('COMMIT')).toHaveCount(1);
});

test('a damaged link says so and still shows a working lab', async ({ page }) => {
  await page.goto('/#lab=oops');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('That link is damaged');
  await runAll(page);
  await expect(page.getByText('Rule broken:')).toBeVisible();
});

test('the result of a step is on screen the moment it happens', async ({ page }) => {
  await open(page, 'The empty hospital');
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByText('Rule broken:')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[aria-current="step"]')).toBeInViewport({ ratio: 1 });

  await page.getByRole('button', { name: 'Fix this bug' }).click();
  await expect(page.getByRole('heading', { name: 'Fix the bug' })).toBeInViewport({ ratio: 1 });
});

test('a broken order plays by itself, and undo brings the old order back', async ({ page }) => {
  await open(page, 'double spend');
  await view(page, 'Fix it');
  await page.getByRole('button', { name: 'Try every order' }).click();
  await page.getByRole('button', { name: 'Play an order that breaks it' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(playback(page).getByText('Step 1 of')).toBeInViewport();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(playback(page).getByText('10 steps to go')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
});

test('locks and row versions can be watched while stepping', async ({ page }) => {
  await open(page, 'The hallway standoff');
  await view(page, 'Inside the database');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Next step' }).click();
  await expect(page.getByText('T1 is waiting for T2.')).toBeInViewport({ ratio: 1 });

  // however far down you go, the way back stays on screen
  await page.getByText('T2 begins.').scrollIntoViewIfNeeded();
  await view(page, 'Steps');
  await expect(page.locator('[aria-current="step"]')).toBeVisible();
});

test('nothing sticks out sideways, even on a tiny screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.reload();
  for (const title of ['The row from nowhere', 'The hallway standoff']) {
    await open(page, title);
    await runAll(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
