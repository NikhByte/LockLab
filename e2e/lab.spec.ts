import { expect, test, type Page } from '@playwright/test';

const open = (page: Page, title: string) => page.getByRole('navigation').getByRole('button', { name: title }).click();
const protect = (page: Page, name: string) => page.getByRole('radio', { name }).check();
const playback = (page: Page) => page.getByRole('region', { name: 'Playback' });
const picture = (page: Page) => page.getByRole('region', { name: 'Picture' });
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true });
const goal = (page: Page) => page.locator('[data-goal]');

async function steps(page: Page, n: number) {
  for (let i = 0; i < n; i++) await next(page).click();
}
async function toTheEnd(page: Page) {
  while (await next(page).isEnabled()) await next(page).click();
}

// Any error in the page fails the test, even if everything looks fine on screen.
let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/');
});
test.afterEach(() => expect(errors).toEqual([]));

test('someone new can break the bank and then fix it, using only the main buttons', async ({ page }) => {
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'broken');
  await expect(playback(page)).toContainText("The bank handed out ₹5,000 it didn't have.");

  await page.getByRole('button', { name: 'Try snapshot protection' }).click();   // replays by itself
  await page.getByRole('button', { name: 'Pause' }).click();
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'kept');
  await expect(playback(page)).toContainText('Fixed.');
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Fixed: The double spend' })).toBeVisible();

  await page.getByRole('button', { name: 'Next story' }).click();
  await expect(page.getByRole('heading', { name: 'The failed payment' })).toBeVisible();
});

test('the picture shows what was seen, what is a draft and who holds the lock', async ({ page }) => {
  await steps(page, 3);
  await expect(picture(page).getByRole('list', { name: 'What ATM 1 remembers' })).toHaveText('Saw ₹5,000');
  await steps(page, 2);
  await expect(picture(page).getByRole('article', { name: 'Bank account' })).toContainText('₹0 draft');
  await expect(picture(page).getByRole('article', { name: 'Bank account' })).toContainText('ATM 1');
});

test('the lines are there from the first moment, one for each thing an actor will touch', async ({ page }) => {
  await expect(picture(page).locator('svg path[data-tx]')).toHaveCount(4);
  await open(page, 'The empty hospital');
  await expect(picture(page).locator('svg path[data-tx]')).toHaveCount(4);
});

test('labels on the lines never overlap', async ({ page }) => {
  for (const width of [390, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const title of ['The double spend', 'The moving price', 'The stuck transfers']) {
      await open(page, title);
      while (await next(page).isEnabled()) {
        await next(page).click();
        const tags = await picture(page).locator('[data-wire-label]').evaluateAll((all) => all.map((el) => {
          const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom];
        }));
        for (const [i, a] of tags.entries()) for (const b of tags.slice(i + 1)) {
          expect(a[2]! <= b[0]! || b[2]! <= a[0]! || a[3]! <= b[1]! || b[3]! <= a[1]!, `${title} at ${width}px`).toBe(true);
        }
      }
    }
  }
});

test('getting stuck is told by name', async ({ page }) => {
  await open(page, 'The stuck transfers');
  await steps(page, 5);
  await expect(picture(page).getByText('Waiting for Transfer 2')).toBeVisible();
  await steps(page, 1);
  await expect(playback(page)).toContainText('are waiting for each other');
  await expect(goal(page)).toHaveAttribute('data-goal', 'broken');
});

test('the picture, the sentence and the button are on screen together', async ({ page }) => {
  await open(page, 'The empty hospital');
  await toTheEnd(page);
  await expect(goal(page)).toBeInViewport({ ratio: 1 });
  await expect(playback(page).getByText('Nobody is there for the patients.')).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole('button', { name: 'Try full protection' })).toBeInViewport({ ratio: 1 });
});

test('no database words on the main screen', async ({ page }) => {
  for (const title of ['The double spend', 'The surprise order', 'The stuck transfers']) {
    await open(page, title);
    await steps(page, 6);
    const words = await page.locator('body').innerText();
    // the one place the real term may show is the line that teaches it
    expect(words.replace(/The name for this is a [^.]+\./g, '')).not.toMatch(/transaction|commit|rollback|isolation|serializ|exclusive|SELECT|\bT[12]\b/i);
  }
});

test('stepping back undoes a step, and the arrow keys work too', async ({ page }) => {
  await steps(page, 3);
  await expect(playback(page)).toContainText('ATM 1 looks at the account and sees ₹5,000.');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(playback(page)).toContainText('ATM 2 starts.');
  await page.locator('body').click({ position: { x: 2, y: 2 } });
  await page.keyboard.press('ArrowRight');
  await expect(playback(page)).toContainText('Step 3 of 10');
});

test('the keyboard never lands behind the floating controls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await toTheEnd(page);
  await page.getByRole('button', { name: 'Copy link' }).focus();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const covered = await page.evaluate(() => {
      const el = document.activeElement!, deck = document.querySelector('[data-deck]')!;
      const a = el.getBoundingClientRect(), b = deck.getBoundingClientRect();
      return !deck.contains(el) && a.height > 0 && a.top >= b.top && a.bottom <= b.bottom ? el.textContent : null;
    });
    expect(covered).toBeNull();
  }
});

test('any earlier moment is one click away', async ({ page }) => {
  await toTheEnd(page);
  await page.getByRole('button', { name: 'Step 3, ATM 1: Look, done' }).click();
  await expect(playback(page)).toContainText('Step 3 of 10');
});

test('protection and smarter steps each change the odds', async ({ page }) => {
  await expect(page.getByText('240 of 252 go wrong')).toBeVisible();
  await page.getByRole('switch', { name: 'Smarter steps' }).check();
  await expect(page.getByText('All 252 go well').or(page.getByText(/All \d+ go well/))).toBeVisible();
  await page.getByRole('switch', { name: 'Smarter steps' }).uncheck();
  await protect(page, 'Full');
  await expect(page.getByText('All 252 go well')).toBeVisible();
  await expect(page.getByText('Snapshot protection would already be enough.')).toBeVisible();
  await expect(page.getByText('PostgreSQL cancels people more often here')).toBeVisible();
});

test('the SQL, the locks and the editor are under the hood', async ({ page }) => {
  await expect(page.getByText('SELECT').first()).toBeHidden();
  await page.getByRole('button', { name: 'Look under the hood' }).click();
  await expect(page.getByText('Read committed')).toBeVisible();
  await page.getByRole('button', { name: 'Edit steps' }).click();
  for (const position of [3, 4]) {
    await page.getByRole('button', { name: `Edit step ${position}` }).click();
    await page.getByLabel('What it does').selectOption('Read a row and lock it');
    await page.getByRole('button', { name: 'Save step' }).click();
  }
  await expect(page.getByText('FOR UPDATE')).toHaveCount(2);
  await expect(page.getByText('All 252 go well')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('FOR UPDATE')).toHaveCount(1);
});

test('the form points at the field that is wrong', async ({ page }) => {
  await page.getByRole('button', { name: 'Look under the hood' }).click();
  await page.getByRole('button', { name: 'Edit steps' }).click();
  await page.getByRole('button', { name: 'Edit step 5' }).click();
  await page.getByLabel('Add (or -subtract)').fill('lots');
  await page.getByRole('button', { name: 'Save step' }).click();
  await expect(page.getByRole('alert')).toHaveText('Use whole numbers up to a billion.');
  await expect(page.getByLabel('Add (or -subtract)')).toBeFocused();
});

test('nothing covers the form while editing on a small screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Look under the hood' }).click();
  await page.getByRole('button', { name: 'Edit steps' }).click();
  await expect(playback(page)).toBeHidden();
  await page.getByRole('button', { name: 'Done editing' }).click();
  await expect(playback(page)).toBeVisible();
});

test('a copied link opens the same story in a fresh browser', async ({ page, context, browser, baseURL }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await open(page, 'The stuck transfers');
  await protect(page, 'Full');
  await page.getByRole('switch', { name: 'Smarter steps' }).check();
  await page.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  expect(link.startsWith(baseURL!)).toBe(true);

  const other = await (await browser.newContext()).newPage();
  await other.goto(link);
  await expect(other.getByRole('heading', { name: 'The stuck transfers' })).toBeVisible();
  await expect(other.getByRole('radio', { name: 'Full' })).toBeChecked();
  await expect(other.getByRole('switch', { name: 'Smarter steps' })).toBeChecked();
});

test('a damaged link says so and still shows a working story', async ({ page }) => {
  await page.goto('/#lab=oops');
  await page.reload();
  await expect(page.getByRole('alert')).toContainText('That link is damaged');
  await toTheEnd(page);
  await expect(goal(page)).toHaveAttribute('data-goal', 'broken');
});

test('nothing sticks out sideways and nothing overlaps the data, from tiny to wide', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    for (const title of ['The surprise order', 'The empty hospital']) {
      await open(page, title);
      await steps(page, 5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      const frame = (await picture(page).boundingBox())!;
      const boxes = await picture(page).getByRole('article').evaluateAll((all) => all.map((el) => el.getBoundingClientRect()).map((r) => [r.left, r.top, r.right, r.bottom]));
      for (const [left, , right] of boxes) expect(left! >= frame.x && right! <= frame.x + frame.width, `a card is cut off at ${width}px in ${title}`).toBe(true);
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
        const apart = a[2]! <= b[0]! || b[2]! <= a[0]! || a[3]! <= b[1]! || b[3]! <= a[1]!;
        expect(apart, `cards overlap at ${width}px in ${title}`).toBe(true);
      }
    }
  }
});

test('big screens are filled, and the whole story fits without scrolling', async ({ page }) => {
  for (const [width, height] of [[1920, 929], [2549, 1239], [2560, 1440], [3440, 1440]] as const) {
    await page.setViewportSize({ width, height });
    for (const title of ['The double spend', 'The surprise order']) {
      await open(page, title);
      await steps(page, 5);
      const { wide, area, scroll } = await page.evaluate(() => {
        const nav = document.querySelector('nav')!.getBoundingClientRect(), pic = document.querySelector('#picture')!.getBoundingClientRect();
        return { wide: nav.width / innerWidth, area: (pic.width * pic.height) / (innerWidth * innerHeight), scroll: document.documentElement.scrollHeight - innerHeight };
      });
      expect(wide, `width used at ${width}x${height}`).toBeGreaterThan(0.8);
      expect(area, `picture at ${width}x${height}`).toBeGreaterThan(0.25);
      expect(scroll, `scrolling at ${width}x${height} in ${title}`).toBeLessThanOrEqual(0);
    }
  }
});

test('the same story can be played by the rules of MySQL', async ({ page, context, browser, isMobile }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const fix = page.getByRole('complementary', { name: 'Fix it' });
  await fix.getByRole('radio', { name: 'Snapshot' }).check();
  await expect(fix.getByText(/^All \d+ go well$/)).toBeVisible();
  await expect(fix.getByText('Usual in PostgreSQL')).toBeVisible();
  await fix.getByRole('button', { name: 'MySQL' }).click();
  await expect(fix.getByText(/^\d+ of \d+ go wrong$/)).toBeVisible();   // the photo doesn't stop anybody there
  await expect(fix.getByText('Usual in MySQL')).toBeVisible();
  await expect(fix.getByText(/In MySQL the photo is only for looking/)).toBeVisible();
  await fix.getByRole('radio', { name: 'Full' }).check();
  await expect(fix.getByText(/^All \d+ go well$/)).toBeVisible();

  // a copied link remembers which one
  await page.getByRole('button', { name: 'Copy link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await (await browser.newContext({ isMobile })).newPage();
  await other.goto(link);
  await expect(other.getByRole('button', { name: 'MySQL' })).toHaveAttribute('aria-pressed', 'true');
  await other.close();
});

test('it opens in light mode even on a dark device, and remembers who prefers dark', async ({ page }) => {
  const look = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelector<HTMLMetaElement>('meta[name=theme-color]')!.content]);
  const light = ['rgb(233, 231, 226)', '#e9e7e2'], dark = ['rgb(10, 13, 20)', '#0a0d14'];
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.reload();
  expect(await look()).toEqual(light);
  await page.getByRole('button', { name: 'Dark mode' }).click();
  expect(await look()).toEqual(dark);
  await page.reload();
  expect(await look()).toEqual(dark);
  await page.getByRole('button', { name: 'Light mode' }).click();
  await page.reload();
  expect(await look()).toEqual(light);
});
