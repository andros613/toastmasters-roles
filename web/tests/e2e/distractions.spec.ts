import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

const T0 = new Date('2026-12-02T19:00:00Z');
const KEY = 'toastmasters-timer:distractions:v1';
const TWO = 'version: 1\nspeakers:\n  - { name: Ann, preset: prepared }\n  - { name: Bob, preset: prepared }\n';
/** Set DK_SCREENSHOTS=<dir> to save screenshots of the per-speaker view for a visual check. */
const SHOTS = process.env.DK_SCREENSHOTS;

/** Opens the page. By default the Timer's default setup is two speakers, Ann and Bob; `club` keeps the built-in. */
async function open(page: Page, { club = false } = {}) {
  if (!club) {
    await page.addInitScript((yaml) => {
      if (localStorage.getItem('toastmasters-timer:template:v1') === null) {
        localStorage.setItem('toastmasters-timer:template:v1', yaml);
      }
    }, TWO);
  }
  await page.clock.install({ time: T0 });
  await page.goto('./distractions/');
  await expect(page.getByRole('heading', { name: 'Distractions Keeper', level: 1 })).toBeVisible();
}

const row = (page: Page, name: string) => page.locator(`[data-testid="dk-speaker-row"][data-name="${name}"]`);
const tile = (page: Page, word: string) => page.locator(`[data-testid="word-tile"][data-word="${word}"]`);
const wod = (page: Page) => page.getByTestId('wod-tile');

async function select(page: Page, name: string) {
  await row(page, name).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByLabel('Speaker name', { exact: true })).toHaveValue(name);
}

/** Opens a row's "⋯" menu. The menu closes on scroll (by design), so scroll the button into view first. */
async function openMenu(page: Page, label: string) {
  const btn = page.getByRole('button', { name: label });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
}

async function tapWord(page: Page, word: string, times = 1) {
  for (let i = 0; i < times; i++) await tile(page, word).getByTestId('tap').click();
}

test('opens with the default club meeting and links back to all roles', async ({ page }) => {
  await open(page, { club: true });
  await expect(page).toHaveTitle('Distractions Keeper');
  await expect(page.getByTestId('dk-speaker-row')).toHaveCount(15);
  await expect(page.getByTestId('dk-speaker-row').first()).toHaveAttribute('data-name', 'Toastmaster');
  await expect(page.getByRole('link', { name: '← All roles' })).toHaveAttribute('href', '/toastmasters-roles/');
  await expect(page.locator('footer').last()).toContainText('not affiliated with or endorsed by Toastmasters International');
  for (const w of ['uh', 'um', 'so', 'and', 'you know', 'like', 'basically', 'right', 'tongue click']) {
    await expect(tile(page, w)).toBeVisible();
  }
  await expect(page.getByLabel('Notes & interesting language')).toBeVisible();
  // Visiting this page does not touch the Timer's own data.
  expect(await page.evaluate(() => localStorage.getItem('toastmasters-timer:v1'))).toBeNull();
});

test('counting: 5 taps make a crutch word; − and Undo fix mistaps', async ({ page }) => {
  await open(page);
  await select(page, 'Bob');
  await tapWord(page, 'um', 4);
  await expect(tile(page, 'um').getByTestId('count')).toHaveText('4');
  await expect(tile(page, 'um')).toHaveAttribute('data-crutch', 'false');
  await expect(tile(page, 'um')).not.toContainText('crutch word');

  await tapWord(page, 'um');
  await expect(tile(page, 'um').getByTestId('count')).toHaveText('5');
  await expect(tile(page, 'um')).toHaveAttribute('data-crutch', 'true');
  await expect(tile(page, 'um')).toContainText('crutch word');
  await expect(row(page, 'Bob')).toHaveAttribute('data-crutch', 'true');
  await expect(row(page, 'Bob')).toContainText('crutch word');
  await expect(row(page, 'Bob')).toContainText('um');
  await expect(row(page, 'Ann')).toHaveAttribute('data-crutch', 'false');

  await tile(page, 'um').getByTestId('untap').click();
  await expect(tile(page, 'um').getByTestId('count')).toHaveText('4');
  await expect(tile(page, 'um')).not.toContainText('crutch word');
  await expect(row(page, 'Bob')).toHaveAttribute('data-crutch', 'false');

  await tapWord(page, 'so');
  await expect(page.getByRole('button', { name: /Undo last tap/ })).toContainText('so');
  await page.getByRole('button', { name: /Undo last tap/ }).click();
  await expect(tile(page, 'so').getByTestId('count')).toHaveText('0');
  await expect(tile(page, 'um').getByTestId('count')).toHaveText('4');
  await expect(page.getByTestId('filler-total')).toContainText('4');

  // Ann's counts are her own.
  await select(page, 'Ann');
  await expect(tile(page, 'um').getByTestId('count')).toHaveText('0');
  await expect(tile(page, 'um').getByTestId('untap')).toBeDisabled();
});

test('Word of the Day: set in Settings, shown on top, counted and highlighted', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('wod-banner')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByLabel('Word of the Day', { exact: true }).fill('ebullient');
  await page.getByLabel('Meaning', { exact: true }).fill('cheerful and full of energy');
  await page.getByLabel('Example sentence', { exact: true }).fill('Her ebullient welcome set the tone.');
  await expect(page.getByTestId('wod-banner')).toContainText('ebullient');
  await expect(page.getByTestId('wod-banner')).toContainText('cheerful and full of energy');

  await page.getByRole('tab', { name: 'Count' }).click();
  await expect(wod(page)).toContainText('ebullient');
  await expect(wod(page)).toHaveAttribute('data-used', 'false');
  await wod(page).getByTestId('tap').click();
  await expect(wod(page).getByTestId('count')).toHaveText('1');
  await expect(wod(page)).toHaveAttribute('data-used', 'true');
  // Not a filler.
  await expect(page.getByTestId('filler-total')).toContainText('0');
});

test('persistence: counts, notes and the Word of the Day survive a reload', async ({ page }) => {
  await open(page);
  await select(page, 'Bob');
  await tapWord(page, 'like', 3);
  await page.getByLabel('Notes & interesting language', { exact: true }).fill('Great phrase: "the long road"');
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByLabel('Word of the Day', { exact: true }).fill('ebullient');
  await page.reload();
  await expect(page.getByLabel('Speaker name', { exact: true })).toHaveValue('Bob');
  await expect(tile(page, 'like').getByTestId('count')).toHaveText('3');
  await expect(page.getByLabel('Notes & interesting language', { exact: true })).toHaveValue('Great phrase: "the long road"');
  await expect(page.getByTestId('wod-banner')).toContainText('ebullient');
  expect(JSON.parse((await page.evaluate((k) => localStorage.getItem(k), KEY))!).version).toBe(1);
});

test('settings: add, rename and remove filler words; threshold', async ({ page }) => {
  await open(page);
  await tapWord(page, 'um', 2);
  await page.getByRole('tab', { name: 'Settings' }).click();

  await page.getByLabel('New filler word', { exact: true }).fill('actually');
  await page.getByRole('button', { name: 'Add word' }).click();
  await expect(page.getByLabel('New filler word', { exact: true })).toHaveValue('');

  // Duplicate is refused with a message.
  await page.getByLabel('New filler word', { exact: true }).fill('UM');
  await page.getByRole('button', { name: 'Add word' }).click();
  await expect(page.getByTestId('add-word-error')).toContainText('already in the list');

  // Rename "um" → "umm" keeps its count.
  const um = page.locator('[data-testid="word-row"][data-word-id="um"] input');
  await expect(um).toHaveValue('um');
  await um.fill('umm');
  await page.getByLabel('Crutch word threshold', { exact: true }).fill('2');

  await page.getByRole('tab', { name: 'Count' }).click();
  await expect(tile(page, 'actually')).toBeVisible();
  await expect(tile(page, 'umm').getByTestId('count')).toHaveText('2');
  await expect(tile(page, 'umm')).toContainText('crutch word');

  // Remove "umm" (has counts): asks first. Cancel keeps it; confirm removes it.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await openMenu(page, 'Actions for umm');
  await page.getByRole('menuitem', { name: 'Remove…' }).click();
  await expect(page.getByRole('dialog')).toContainText('2 counts');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('tab', { name: 'Count' }).click();
  await expect(tile(page, 'umm').getByTestId('count')).toHaveText('2');

  await page.getByRole('tab', { name: 'Settings' }).click();
  await openMenu(page, 'Actions for umm');
  await page.getByRole('menuitem', { name: 'Remove…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove word' }).click();
  await page.getByRole('tab', { name: 'Count' }).click();
  await expect(tile(page, 'umm')).toHaveCount(0);

  // A word without counts is removed without asking.
  await page.getByRole('tab', { name: 'Settings' }).click();
  await openMenu(page, 'Actions for basically');
  await page.getByRole('menuitem', { name: 'Remove…' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Count' }).click();
  await expect(tile(page, 'basically')).toHaveCount(0);
});

test('speakers: + inserts below the selected one; rename; delete asks first', async ({ page }) => {
  await open(page);
  await select(page, 'Ann');
  await page.getByRole('button', { name: 'Add speaker' }).click();
  await expect(page.getByTestId('dk-speaker-row')).toHaveCount(3);
  await page.getByLabel('Speaker name', { exact: true }).fill('Cy');
  await expect(page.getByTestId('dk-speaker-row')).toHaveText([/^Ann/, /^Cy/, /^Bob/]);

  await openMenu(page, 'Actions for Cy');
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('dk-speaker-row')).toHaveCount(3);
  await openMenu(page, 'Actions for Cy');
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete speaker' }).click();
  await expect(page.getByTestId('dk-speaker-row')).toHaveText([/^Ann/, /^Bob/]);
});

test('summary and exports flag crutch words', async ({ page }) => {
  await open(page);
  await select(page, 'Ann');
  await tapWord(page, 'uh', 6);
  await page.getByLabel('Notes & interesting language', { exact: true }).fill('Clear voice');
  await page.getByRole('tab', { name: 'Summary' }).click();
  const table = page.getByTestId('dk-summary-table');
  await expect(table.locator('tbody tr').first()).toContainText('Ann');
  await expect(table.locator('tbody tr').first().locator('td.crutch')).toHaveText('6');
  await expect(table.locator('tbody tr').first()).toContainText('crutch word');

  const [md] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export Markdown' }).click()]);
  expect(md.suggestedFilename()).toBe('distractions-keeper_2026-12-02.md');
  const text = readFileSync(await md.path(), 'utf8');
  expect(text).toContain('Ann');
  expect(text).toContain('**6**');
  expect(text).toContain('Clear voice');

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('distractions-keeper_2026-12-02.pdf');
  expect(readFileSync(await pdf.path()).subarray(0, 4).toString()).toBe('%PDF');
});

test('invalid stored data: error screen, raw data kept until Clear', async ({ page }) => {
  await page.clock.install({ time: T0 });
  await page.addInitScript((key) => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem(key, '{broken');
      sessionStorage.setItem('seeded', '1');
    }
  }, KEY);
  await page.goto('./distractions/');
  await expect(page.getByRole('heading', { name: 'Saved data could not be loaded' })).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('{broken');
  const [raw] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download raw data' }).click()]);
  expect(raw.suggestedFilename()).toBe('distractions-keeper_raw-data.json');
  expect(readFileSync(await raw.path(), 'utf8')).toBe('{broken');
  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await expect(page.getByRole('heading', { name: 'Distractions Keeper', level: 1 })).toBeVisible();
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY)).not.toBe('{broken');
});

test('clear & start new meeting: asks first, clears counts, keeps the filler words', async ({ page }) => {
  await open(page);
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByLabel('New filler word', { exact: true }).fill('actually');
  await page.getByRole('button', { name: 'Add word' }).click();
  await page.getByRole('tab', { name: 'Count' }).click();
  await tapWord(page, 'actually', 2);

  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(tile(page, 'actually').getByTestId('count')).toHaveText('2');

  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete everything' }).click();
  await expect(tile(page, 'actually').getByTestId('count')).toHaveText('0');
  await expect(page.getByTestId('dk-speaker-row')).toHaveText([/^Ann/, /^Bob/]);
  await page.reload();
  await expect(tile(page, 'actually').getByTestId('count')).toHaveText('0');
});

test('layout: big tap targets and no horizontal overflow on phone and desktop', async ({ page }) => {
  await open(page, { club: true });
  await select(page, 'Speaker 1');
  await tapWord(page, 'um', 5);
  await tapWord(page, 'so', 2);
  await wod(page).getByTestId('tap').click();
  await page.getByRole('tab', { name: 'Settings' }).click();
  await page.getByLabel('Word of the Day', { exact: true }).fill('ebullient');
  await page.getByLabel('Meaning', { exact: true }).fill('cheerful and full of energy');
  await page.getByRole('tab', { name: 'Count' }).click();

  for (const width of [400, 1200]) {
    await page.setViewportSize({ width, height: 900 });
    const heights = await page
      .locator('[data-testid="word-tile"] [data-testid="tap"], [data-testid="wod-tile"] [data-testid="tap"]')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
    expect(heights.length).toBe(10); // 9 filler words + Word of the Day;
    for (const h of heights) expect(h, `tap target height at ${width}px`).toBeGreaterThanOrEqual(44);
    const minus = await page.locator('[data-testid="untap"]').first().evaluate((e) => e.getBoundingClientRect().height);
    expect(minus, `− button height at ${width}px`).toBeGreaterThanOrEqual(36);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
    if (width === 400) {
      // On a phone the per-speaker view comes before the long speaker list.
      const counterTop = await page.getByTestId('counter').evaluate((e) => e.getBoundingClientRect().top);
      const listTop = await page.locator('aside.speakers').evaluate((e) => e.getBoundingClientRect().top);
      expect(counterTop).toBeLessThan(listTop);
    }
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `distractions-${width}.png`), fullPage: width === 1200 });
  }
});

test('summary: drop-down arrows show each speaker\'s notes; notes list totals next to each name', async ({ page }) => {
  await open(page);
  await select(page, 'Ann');
  await tapWord(page, 'um', 5);
  await page.getByLabel('Notes & interesting language', { exact: true }).fill('Lovely phrase: "the long road"');
  await page.getByRole('tab', { name: 'Summary' }).click();

  // Notes headings carry the totals, like the Timer's notes carry each time.
  await expect(page.locator('.summary-notes h4')).toHaveText(['1. Ann5 fillerscrutch word: umWord of the Day ×0']);

  const toggle = page.getByRole('button', { name: 'Show notes for Ann' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('row-notes')).toHaveCount(0);
  await toggle.click();
  await expect(page.getByTestId('row-notes')).toHaveText('Lovely phrase: "the long road"');
  await page.getByRole('button', { name: 'Hide notes for Ann' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /notes for Bob/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Expand all notes' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(1);
  await page.getByRole('button', { name: 'Collapse all notes' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(0);
});
