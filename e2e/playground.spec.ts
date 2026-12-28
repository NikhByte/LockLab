import { expect, test, type Page } from '@playwright/test';

const button = (page: Page, name: string | RegExp) => page.getByRole('button', { name, exact: typeof name === 'string' });
const picture = (page: Page) => page.getByRole('region', { name: 'Picture' });
const mine = (page: Page) => page.getByRole('navigation', { name: 'My scenarios' });
const goal = (page: Page) => page.locator('[data-goal]');
const next = (page: Page) => button(page, 'Next');
async function toTheEnd(page: Page) {
  if (await button(page, 'Pause').isVisible()) await button(page, 'Pause').click();
  while (await next(page).isEnabled()) await next(page).click();
}

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
  await button(page, 'My playground').click();
});
test.afterEach(() => expect(errors).toEqual([]));

test('make a movie booking from nothing, watch it break, and fix it', async ({ page }) => {
  await button(page, /^Start from nothing/).click();
  await page.getByLabel('Name of this scenario').fill('Friday movie');
  await page.getByRole('textbox', { name: 'Person 1' }).fill('Meera');
  await page.getByRole('textbox', { name: 'Person 2' }).fill('Kabir');

  await button(page, 'Data').click();
  await page.getByLabel('Name').fill('Seats');
  await button(page, 'Add data').click();
  await page.getByLabel('Name').nth(1).fill('Tickets');

  await page.getByRole('button', { name: /^Steps/ }).click();
  for (const who of ['Meera', 'Kabir']) {
    await button(page, who).click();
    const add = page.getByRole('group', { name: `Add a step for ${who}` });
    await add.getByRole('button', { name: 'Look' }).click();
    await add.getByRole('button', { name: 'Take or add' }).click();   // knows the number was seen, so it uses that
    await page.getByLabel('When').selectOption('Only if Seats was at least…');
    await add.getByRole('button', { name: 'Take or add' }).click();
    await page.getByLabel('Do', { exact: true }).selectOption('Add');
    await page.getByLabel('To', { exact: true }).selectOption('Tickets');
    await page.getByLabel('When').selectOption('Only if Seats was at least…');
    await expect(page.getByRole('list', { name: `What ${who} does` }).getByRole('listitem')).toHaveCount(3);
  }

  await button(page, 'Rule').click();
  await page.getByRole('checkbox', { name: 'Tickets' }).check();
  await page.getByLabel('Must be').selectOption('exactly');
  await page.getByLabel('This much').fill('1');
  await expect(goal(page)).toContainText('Seats + Tickets must be exactly 1');
  await expect(page.getByText('240 of 252 timings go wrong')).toBeVisible();

  await button(page, 'Watch it go wrong').click();
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'broken');
  await expect(goal(page)).toContainText('0 + 2 = 2');

  await button(page, 'Fix it').first().click();
  await expect(page.getByText('Check and change it in one go, with no gap in between.')).toBeVisible();
  await page.getByRole('switch', { name: 'Smarter steps' }).check();
  await expect(page.getByText(/^All \d+ go well$/)).toBeVisible();
});

test('every template can be picked, and each one goes wrong and has a fix', async ({ page }) => {
  for (const name of ['The last seat', 'The one-time coupon', 'The shared wallet', 'The last admin', 'The full class', 'The free gift', 'The changing price', 'Money both ways']) {
    if (await button(page, 'New scenario').isVisible()) await button(page, 'New scenario').click();
    await page.getByRole('main').getByRole('button', { name: new RegExp(name) }).click();
    await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
    await expect(page.getByText(/\d+ of \d+ timings go wrong/)).toBeVisible();
    await button(page, 'Fix it').first().click();
    await page.getByRole('switch', { name: 'Smarter steps' }).check();
    await expect(page.getByText(/^All \d+ go well$/)).toBeVisible();
    await button(page, 'Make it').click();
  }
  await expect(mine(page).getByRole('listitem')).toHaveCount(9);   // eight and the new button
});

test('the picture follows every change, and undo takes it back', async ({ page }) => {
  await button(page, /The last seat/).click();
  await page.getByLabel('Person 1').fill('Zoya');
  await expect(picture(page).getByRole('article', { name: 'Zoya' })).toBeVisible();
  await button(page, 'Data').click();
  await page.getByLabel('Starts at').first().fill('5');
  await expect(picture(page).getByRole('article', { name: 'Seats left' })).toContainText('5');
  await button(page, 'Undo').click();
  await expect(picture(page).getByRole('article', { name: 'Seats left' })).toContainText('1');
});

test('what is missing is said in words, and one click goes there', async ({ page }) => {
  await button(page, /^Start from nothing/).click();
  await expect(page.getByText('Still to do')).toBeVisible();
  await expect(button(page, 'Copy link')).toBeDisabled();
  await button(page, "Person 2 doesn't do anything yet.").click();
  await expect(button(page, 'Person 2')).toHaveAttribute('aria-pressed', 'true');
});

test('a wrong number is pointed out and not used', async ({ page }) => {
  await button(page, /The last seat/).click();
  await button(page, 'Data').click();
  const start = page.getByLabel('Starts at').first();
  await start.fill('lots');
  await expect(page.getByRole('alert')).toHaveText('Use a whole number, 0 or more.');
  await expect(start).toHaveAttribute('aria-invalid', 'true');
  await expect(picture(page).getByRole('article', { name: 'Seats left' })).toContainText('1');
  await start.blur();
  await expect(start).toHaveValue('1');
});

test('a rule nobody can keep is spotted', async ({ page }) => {
  await button(page, /The last seat/).click();
  await button(page, 'Rule').click();
  await page.getByLabel('This much').fill('9');
  await expect(page.getByText('This breaks even when people go one at a time.')).toBeVisible();
});

test('make a list, count only the big orders, and take the key to it', async ({ page }) => {
  await button(page, /^Start from nothing/).click();
  await button(page, 'Data').click();
  await page.getByLabel('Name').fill('Orders');
  await page.getByLabel('Kind').selectOption('A list');
  await page.getByLabel('Each entry has').selectOption('Money');
  await page.getByLabel('Entries at the start').selectOption('2');
  await page.getByLabel('Entry 2 (₹)').fill('1200');

  await page.getByRole('button', { name: /^Steps/ }).click();
  for (const who of ['Person 1', 'Person 2']) {
    await button(page, who).click();
    const add = page.getByRole('group', { name: `Add a step for ${who}` });
    await expect(add.getByRole('button')).toHaveCount(2);   // only what makes sense for a list
    await add.getByRole('button', { name: 'Count' }).click();
    await page.getByRole('switch', { name: 'Only count the big ones' }).check();
    await page.getByLabel('This much or more (₹)').fill('1000');
    await add.getByRole('button', { name: 'Add to list' }).click();
    await page.getByLabel('An entry of (₹)').fill('1500');
    await page.getByLabel('When').selectOption('Only if Orders had at most…');
    await page.getByLabel('At most').fill('1');
  }
  await button(page, 'Rule').click();
  await page.getByLabel('Must be').selectOption('at most');
  await page.getByLabel('This much').fill('3');
  await expect(page.getByText('Orders must have at most 3 entries.')).toBeVisible();

  await button(page, 'Watch it go wrong').click();
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'broken');
  await expect(goal(page)).toContainText('4 entries');
  await button(page, 'Fix it').first().click();
  await page.getByRole('switch', { name: 'Smarter steps' }).check();
  await expect(page.getByText(/^All \d+ go well$/)).toBeVisible();
  await expect(picture(page).getByRole('article', { name: 'Orders' })).toContainText('The keyFree');
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'kept');
});

test('scenarios survive a reload, and a deleted one can come back', async ({ page }) => {
  await button(page, /The shared wallet/).click();
  await page.getByLabel('Name of this scenario').fill('Our wallet');
  await page.reload();
  await button(page, 'My playground').click();
  await expect(page.getByRole('heading', { name: 'Our wallet' })).toBeVisible();
  await button(page, 'Delete').click();
  await expect(page.getByText('Deleted Our wallet.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Start a scenario' })).toBeVisible();
  await button(page, 'Bring it back').click();
  await expect(page.getByRole('heading', { name: 'Our wallet' })).toBeVisible();
});

test('a link carries the whole scenario to somebody else', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await button(page, /The last seat/).click();
  await page.getByLabel('Name of this scenario').fill('Diwali train');
  await button(page, 'Copy link').click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'Diwali train' })).toBeVisible();
  await expect(other.getByText('This one came from a link.')).toBeVisible();
  await button(other, 'Keep a copy').click();
  await expect(mine(other).getByRole('button', { name: 'Diwali train' })).toBeVisible();
  await expect(other.getByText('This one came from a link.')).toBeHidden();
});

test('the SQL can be copied', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await button(page, /The last seat/).click();
  await button(page, 'Fix it').first().click();
  await page.getByRole('button', { name: /^Look under the hood/ }).click();
  await button(page, 'Copy as SQL').click();
  await expect(page.getByText('SQL copied')).toBeVisible();
  const sql = await page.evaluate(() => navigator.clipboard.readText());
  expect(sql).toContain('CREATE TABLE seats_left');
  expect(sql).toContain('BEGIN ISOLATION LEVEL READ COMMITTED;');
});

test('going back to the stories and returning keeps both', async ({ page }) => {
  await button(page, /The last admin/).click();
  await button(page, 'Stories').click();
  await expect(page.getByRole('heading', { name: 'The double spend' })).toBeVisible();
  await button(page, 'My playground').click();
  await expect(page.getByRole('heading', { name: 'The last admin' })).toBeVisible();
});

test('four people fit in the picture, from tiny to huge', async ({ page }) => {
  await button(page, /The last seat/).click();
  await button(page, 'Add a person').click();
  await button(page, 'Add a person').click();
  await expect(button(page, 'Add a person')).toHaveCount(0);
  for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1280, 720], [1440, 900], [2549, 1239]] as const) {
    await page.setViewportSize({ width, height });
    await expect(picture(page).getByRole('article')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const boxes = await picture(page).getByRole('article').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
      expect(a[2]! <= b[0]! || b[2]! <= a[0]! || a[3]! <= b[1]! || b[3]! <= a[1]!, `overlap at ${width}px`).toBe(true);
    }
  }
});

test('on wide screens the picture stays put while a long form scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await button(page, /The last seat/).click();
  const before = await picture(page).boundingBox();
  await button(page, 'Steps').click();
  await page.getByRole('button', { name: /^Take 1 from Seats left/ }).click();
  expect(await picture(page).boundingBox()).toEqual(before);
  await expect(button(page, 'Watch it go wrong')).toBeInViewport({ ratio: 1 });
});
