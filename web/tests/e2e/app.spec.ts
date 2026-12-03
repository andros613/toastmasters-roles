import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const T0 = new Date('2026-12-02T19:00:00Z');

/** Most tests start from an empty meeting: set the default setup to "empty" unless a test changed it. */
async function startEmpty(page: Page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('toastmasters-timer:template:v1') === null) {
      localStorage.setItem('toastmasters-timer:template:v1', '');
    }
  });
}

async function open(page: Page, { empty = true } = {}) {
  if (empty) await startEmpty(page);
  await page.clock.install({ time: T0 });
  await page.goto('timer/');
  await expect(page.getByRole('heading', { name: 'Toastmasters Timer' })).toBeVisible();
}

async function addSpeaker(page: Page, name: string, preset?: string) {
  await page.getByRole('button', { name: 'Add speaker' }).click();
  const nameInput = page.getByLabel('Speaker name', { exact: true });
  await nameInput.fill(name);
  if (preset) await page.getByLabel('Preset', { exact: true }).selectOption(preset);
}

/** Config lives behind the "Advanced setup" link at the bottom of the page. */
async function openAdvanced(page: Page) {
  await page.getByRole('button', { name: 'Advanced setup' }).click();
  await expect(page.getByRole('heading', { name: 'Advanced setup' })).toBeVisible();
}

const timer = (page: Page) => page.getByTestId('big-timer');
const display = (page: Page) => page.getByTestId('timer-display');
const phaseLabel = (page: Page) => page.getByTestId('phase-label');

test('timing flow: colors change at each mark and the summary records the time', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane', 'icebreaker');
  await page.getByRole('button', { name: 'Start', exact: true }).click();

  await page.clock.runFor('03:59');
  await expect(display(page)).toHaveText('3:59');
  await expect(timer(page)).toHaveAttribute('data-phase', 'none');

  await page.clock.runFor(1000);
  await expect(timer(page)).toHaveAttribute('data-phase', 'green');
  await expect(phaseLabel(page)).toHaveText('GREEN');

  await page.clock.runFor('01:00');
  await expect(timer(page)).toHaveAttribute('data-phase', 'yellow');
  await expect(phaseLabel(page)).toHaveText('YELLOW');

  await page.clock.runFor('01:00');
  await expect(timer(page)).toHaveAttribute('data-phase', 'red');
  await expect(phaseLabel(page)).toHaveText('RED');

  await page.clock.runFor('00:30');
  await expect(timer(page)).toHaveAttribute('data-phase', 'end');
  await expect(timer(page)).not.toHaveClass(/flash/);
  await expect(phaseLabel(page)).toHaveText('OVER TIME');
  await expect(phaseLabel(page)).toHaveClass(/overtime-badge/);
  // Past END: black screen, no animation.
  expect(await timer(page).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(0, 0, 0)');
  expect(await timer(page).evaluate((e) => getComputedStyle(e).animationName)).toBe('none');

  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('tab', { name: 'Summary' }).click();
  const row = page.getByRole('row', { name: /Jane/ });
  await expect(row).toContainText('6:30');
  await expect(row).toContainText('Over');
});

test('+ on the fly: starting a new speaker stops the running one', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane', 'icebreaker');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor('00:10');

  await addSpeaker(page, 'Quick');
  await page.getByLabel('Green', { exact: true }).fill('0:30');
  await page.getByLabel('Yellow', { exact: true }).fill('0:45');
  await page.getByLabel('Red', { exact: true }).fill('1:00');
  await page.getByLabel('END', { exact: true }).fill('1:10');
  await page.getByLabel('END', { exact: true }).blur();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor('00:31');
  await expect(timer(page)).toHaveAttribute('data-phase', 'green');

  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Jane' })).toContainText('0:10');
  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Quick' })).toContainText('0:31');
  await expect(page.locator('[data-testid="speaker-row"][data-running="true"]')).toHaveCount(1);
});

test('persistence: a running timer and notes survive a reload', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane');
  await page.getByLabel('Notes', { exact: true }).fill('Strong opening line');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor('01:10');
  await page.reload();
  await page.clock.runFor('00:05');
  await expect(display(page)).toHaveText('1:15');
  await expect(page.getByRole('button', { name: 'Stop', exact: true })).toBeVisible();
  await expect(page.getByLabel('Notes', { exact: true })).toHaveValue('Strong opening line');
});

test('clear: cancel keeps data, confirm wipes it (also after reload)', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane');
  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await expect(page.getByRole('dialog')).toContainText('cannot be undone');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(1);

  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('speaker-row')).toHaveCount(0);
});

test('YAML: valid config applies; invalid config shows the error and changes nothing', async ({ page }) => {
  await open(page);
  await openAdvanced(page);
  const box = page.getByLabel('Config YAML');
  await box.fill('version: 1\nspeakers:\n  - { name: Ann, preset: table-topics }\n  - { name: Ben, preset: evaluation }\n');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply changes' }).click();
  await expect(page.getByRole('status')).toContainText('2 speakers');
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(2);
  await openAdvanced(page);

  await box.fill('version: 1\nspeakers:\n  - name: Cal\n    green: "1:30"\n    yellow: "1:00"\n    red: "2:00"\n');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByTestId('config-error')).toContainText('speakers[0].yellow (line 5)');
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(2);
  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Cal' })).toHaveCount(0);
});

test('exports: Markdown and PDF download with the right content', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane');
  await page.getByLabel('Notes', { exact: true }).fill('Nice gestures');
  await page.getByRole('tab', { name: 'Summary' }).click();

  // Notes list each person's time and status next to their name.
  const noteHead = page.locator('.summary-notes h4');
  await expect(noteHead).toHaveText(['1. Jane0:00Not started']);
  await expect(noteHead.getByTestId('note-time')).toHaveText('0:00');

  const [md] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export Markdown' }).click()]);
  expect(md.suggestedFilename()).toBe('toastmasters-timer_2026-12-02.md');
  const mdText = readFileSync(await md.path(), 'utf8');
  expect(mdText).toContain('Jane');
  expect(mdText).toContain('Nice gestures');

  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('toastmasters-timer_2026-12-02.pdf');
  expect(readFileSync(await pdf.path()).subarray(0, 4).toString()).toBe('%PDF');
});

test('invalid stored data: error screen, raw data kept until Clear', async ({ page }) => {
  await page.clock.install({ time: T0 });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('toastmasters-timer:v1', '{broken');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('timer/');
  await expect(page.getByRole('heading', { name: 'Saved data could not be loaded' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download raw data' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('toastmasters-timer:v1'))).toBe('{broken');

  const [raw] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download raw data' }).click()]);
  expect(readFileSync(await raw.path(), 'utf8')).toBe('{broken');

  await page.getByRole('button', { name: 'Clear saved data' }).click();
  await expect(page.getByRole('heading', { name: 'Toastmasters Timer' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('toastmasters-timer:v1'))).not.toBe('{broken');
});

test('editor: an invalid limit is flagged and not saved', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Jane', 'prepared');
  const red = page.getByLabel('Red', { exact: true });
  await red.fill('5:99');
  await red.blur();
  await expect(red).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByTestId('limits-error')).toContainText('5:99');
  await red.fill('7:00');
  await page.getByLabel('Yellow', { exact: true }).fill('7:30');
  await page.getByLabel('Yellow', { exact: true }).blur();
  await expect(page.getByTestId('limits-error')).toContainText('greater than yellow');
  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Jane' })).toContainText('Prepared speech');
  await page.reload();
  await expect(page.getByLabel('Red', { exact: true })).toHaveValue('7:00');
});

test('table topics: + under the last table topics speaker inserts more in place', async ({ page }) => {
  await open(page);
  await openAdvanced(page);
  await page.getByLabel('Config YAML').fill(readFileSync(new URL('../../../examples/club-meeting.yaml', import.meta.url), 'utf8'));
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();

  await page.getByTestId('speaker-row').filter({ hasText: 'Table Topics: Speaker 3' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Add speaker' }).click();
  await expect(page.getByLabel('Speaker name', { exact: true })).toHaveValue('Table Topics: Speaker 4');
  // The type line is hidden when the name already starts with it.
  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Table Topics: Speaker 1' }).locator('.type')).toHaveCount(0);
  await page.getByLabel('Speaker name', { exact: true }).fill('Alice');
  await page.getByRole('button', { name: 'Add speaker' }).click();
  await page.getByLabel('Speaker name', { exact: true }).fill('Ben');

  const names = await page.getByTestId('speaker-row').locator('.name').allTextContents();
  expect(names.slice(7, 13)).toEqual(['Table Topics Master', 'Table Topics: Speaker 1', 'Table Topics: Speaker 2', 'Table Topics: Speaker 3', 'Alice', 'Ben']);
  expect(names[13]).toBe('Evaluator 1');
  await expect(page.getByTestId('speaker-row').filter({ hasText: 'Ben' })).toContainText('Table Topics');
});

test('default setup: a first visit starts with the club meeting', async ({ page }) => {
  await open(page, { empty: false });
  await expect(page.getByTestId('speaker-row')).toHaveCount(15);
  await expect(page.getByTestId('speaker-row').first()).toContainText('Toastmaster');
});

test('default setup: custom default, empty default, and back to the club meeting', async ({ page }) => {
  await open(page);
  await expect(page.getByTestId('speaker-row')).toHaveCount(0);

  // Custom default from the Config box.
  await openAdvanced(page);
  await page.getByLabel('Config YAML').fill('version: 1\nspeakers:\n  - { name: Solo, preset: prepared }\n');
  await page.getByRole('button', { name: 'Use as default for new meetings' }).click();
  await expect(page.getByTestId('template-status')).toContainText('your saved setup (1 speaker)');
  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await expect(page.getByRole('dialog')).toContainText('default setup');
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(1);
  await page.reload();
  await expect(page.getByTestId('speaker-row')).toHaveCount(1);

  // Back to the built-in club meeting.
  await openAdvanced(page);
  await page.getByRole('button', { name: 'Reset default to Club meeting' }).click();
  await expect(page.getByTestId('template-status')).toContainText('Club meeting (built-in)');
  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(15);

  // Empty.
  await openAdvanced(page);
  await page.getByRole('button', { name: 'Start new meetings empty' }).click();
  await expect(page.getByTestId('template-status')).toContainText('empty');
  await page.getByRole('button', { name: 'Clear & start new meeting' }).click();
  await page.getByRole('button', { name: 'Delete everything' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row')).toHaveCount(0);
});

test('agenda: each speaker row shows green/yellow/red chips; type hidden when it repeats the name', async ({ page }) => {
  await open(page, { empty: false });
  const sp1 = page.getByTestId('speaker-row').filter({ hasText: /^Speaker 1/ });
  await expect(sp1.getByTestId('limit-chip')).toHaveText(['4:00', '5:00', '6:00']);
  await expect(sp1.locator('.chip-green')).toHaveText('4:00');
  await expect(sp1.locator('.chip-red')).toHaveText('6:00');
  await expect(sp1.locator('.type')).toHaveText('Ice Breaker');

  const timer = page.getByTestId('speaker-row').filter({ hasText: /^Timer/ });
  await expect(timer.getByTestId('limit-chip')).toHaveText(['0:30', '1:00', '1:30']);
  await expect(page.getByTestId('speaker-row').first().locator('.type')).toHaveCount(0); // "Toastmaster" / "Toastmaster"
});

test('agenda: the Speakers header and + stay visible when scrolled to the bottom', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await open(page, { empty: false });
  await page.getByTestId('speaker-row').last().scrollIntoViewIfNeeded();
  await expect(page.getByTestId('speaker-row').first()).not.toBeInViewport();
  await expect(page.getByRole('button', { name: 'Add speaker' })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Speakers' })).toBeInViewport();
});

test('agenda: chips use the soft agenda colors, the big timer keeps the card colors', async ({ page }) => {
  await open(page, { empty: false });
  const chip = (c: string) =>
    page.getByTestId('speaker-row').first().locator(`.chip-${c}`).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await chip('green')).toBe('rgb(134, 224, 122)');
  expect(await chip('yellow')).toBe('rgb(242, 232, 107)');
  expect(await chip('red')).toBe('rgb(236, 127, 102)');
});

test('agenda: the big timer stays on screen next to the list when a speaker far down is selected', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await open(page, { empty: false });
  const last = page.getByTestId('speaker-row').last();
  await last.scrollIntoViewIfNeeded();
  await last.getByRole('button').first().click();
  for (const pageScroll of ['top', 'bottom'] as const) {
    await page.evaluate((p) => window.scrollTo(0, p === 'top' ? 0 : document.documentElement.scrollHeight), pageScroll);
    await expect(page.getByTestId('speaker-row').first(), pageScroll).not.toBeInViewport();
    await expect(last, pageScroll).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Start', exact: true }), pageScroll).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('button', { name: 'Add speaker' }), pageScroll).toBeInViewport({ ratio: 1 });
  }
  // The header sits flush with the panel's top edge: no row peeks out above it.
  const gap = await page.evaluate(() => {
    const a = document.querySelector('aside.speakers')!;
    return a.querySelector(':scope > .row.between')!.getBoundingClientRect().top - a.getBoundingClientRect().top;
  });
  expect(gap).toBeLessThanOrEqual(1.5);
});

test('reset asks for confirmation; Cancel keeps the time', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Ann');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor(65_000);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await expect(display(page)).toHaveText('1:05');

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Ann');
  await expect(dialog).toContainText('1:05');
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(display(page)).toHaveText('1:05');

  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Reset time' }).click();
  await expect(display(page)).toHaveText('0:00');
});

test('summary table: a drop-down arrow on each row expands that speaker\'s notes', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Ann');
  await page.getByLabel('Notes', { exact: true }).fill('Great eye contact\nWatch the ums');
  await addSpeaker(page, 'Ben');
  await page.getByRole('tab', { name: 'Summary' }).click();

  const toggle = page.getByRole('button', { name: 'Show notes for Ann' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByTestId('row-notes')).toHaveCount(0);
  await toggle.click();
  await expect(page.getByRole('button', { name: 'Hide notes for Ann' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('row-notes')).toHaveText('Great eye contact\nWatch the ums');
  await page.getByRole('button', { name: 'Hide notes for Ann' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(0);

  // Rows without notes have no arrow.
  await expect(page.getByRole('button', { name: /notes for Ben/ })).toHaveCount(0);

  // Expand all / collapse all.
  await page.getByRole('button', { name: 'Expand all notes' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(1);
  await page.getByRole('button', { name: 'Collapse all notes' }).click();
  await expect(page.getByTestId('row-notes')).toHaveCount(0);
});

test('agenda: a "⋯" menu per speaker moves or deletes it, with big targets', async ({ page }) => {
  await open(page);
  for (const n of ['Ann', 'Ben', 'Cat']) await addSpeaker(page, n);
  const names = page.getByTestId('speaker-row').locator('.name');
  await expect(names).toHaveText(['Ann', 'Ben', 'Cat']);

  const menuBtn = page.getByRole('button', { name: 'Actions for Ann' });
  const box = (await menuBtn.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(32);
  expect(box.height).toBeGreaterThanOrEqual(32);

  // First speaker: Move up is disabled. Move down reorders and closes the menu.
  await menuBtn.click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Move up' })).toBeInViewport();
  await menu.getByRole('menuitem', { name: 'Move down' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(names).toHaveText(['Ben', 'Ann', 'Cat']);

  // Last speaker: Move down is disabled. Escape closes and returns focus to the button.
  await page.getByRole('button', { name: 'Actions for Cat' }).click();
  await expect(page.getByRole('menuitem', { name: 'Move down' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Actions for Cat' })).toBeFocused();

  // Clicking elsewhere closes it.
  await page.getByRole('button', { name: 'Actions for Cat' }).click();
  await page.getByRole('heading', { name: 'Speakers' }).click();
  await expect(page.getByRole('menu')).toHaveCount(0);

  // Delete… asks first; Cancel keeps the speaker, confirming removes it.
  await page.getByRole('button', { name: 'Actions for Ann' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(names).toHaveText(['Ben', 'Ann', 'Cat']);
  await page.getByRole('button', { name: 'Actions for Ann' }).click();
  await page.getByRole('menuitem', { name: 'Delete…' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Delete speaker' }).click();
  await expect(names).toHaveText(['Ben', 'Cat']);
});

test('agenda: the "⋯" menu on the last row of a long agenda opens fully on screen', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 700 });
  await open(page, { empty: false });
  const btn = page.getByRole('button', { name: 'Actions for General Evaluator' });
  await btn.scrollIntoViewIfNeeded();
  await btn.click();
  for (const item of ['Move up', 'Move down', 'Delete…']) {
    await expect(page.getByRole('menuitem', { name: item })).toBeInViewport({ ratio: 1 });
  }
});

test('timer page: "Download Zoom backgrounds" gives a zip of the four logo-free images', async ({ page }) => {
  await open(page);
  const link = page.getByRole('link', { name: /Download Zoom backgrounds/ });
  await expect(link).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(dl.suggestedFilename()).toBe('toastmasters-timer_zoom-backgrounds.zip');
  const { unzipSync } = await import('fflate');
  const files = Object.keys(unzipSync(readFileSync(await dl.path())));
  expect(files.sort()).toEqual(['green.png', 'overtime.png', 'red.png', 'yellow.png']);
  // The logo versions are not published; the page points to the script that makes them.
  await expect(page.getByRole('link', { name: /with the Toastmasters logo/i })).toHaveAttribute(
    'href',
    'https://github.com/andros613/toastmasters-roles/tree/main/zoom-backgrounds/with-logo#readme',
  );
});

test('ad-hoc timer: clearly NOT SAVED, never in the meeting, summary, exports or storage', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Ann');
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await expect(page.getByTestId('adhoc-warning')).toContainText('NOT SAVED');
  await expect(timer(page)).toContainText('NOT SAVED');
  await expect(page.locator('footer')).toContainText('The ad-hoc timer is not saved');

  await page.getByLabel('Preset', { exact: true }).selectOption('table-topics');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor(61_000);
  await expect(display(page)).toHaveText('1:01');
  await expect(timer(page)).toHaveAttribute('data-phase', 'green');
  await page.getByRole('button', { name: 'Stop', exact: true }).click();

  // Not in storage, not in the summary or the Markdown export.
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }));
  expect(stored).not.toMatch(/ad-?hoc/i);
  await page.getByRole('tab', { name: 'Summary' }).click();
  await expect(page.locator('.summary tbody tr')).toHaveCount(1);
  const [md] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export Markdown' }).click()]);
  expect(readFileSync(await md.path(), 'utf8')).not.toMatch(/ad-?hoc|1:01/i);

  // Switching tabs keeps it while the page is open; reloading loses it.
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await expect(display(page)).toHaveText('1:01');
  await page.reload();
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await expect(display(page)).toHaveText('0:00');
});

test('ad-hoc timer: only one timer runs at a time', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Ann');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await page.clock.runFor(3_000);
  await expect(page.getByRole('tab', { name: /^Timer/ }).getByTestId('tab-time')).toHaveText('0:03');
  await expect(page.getByRole('tab', { name: 'Ad-hoc' }).getByTestId('tab-time')).toHaveCount(0); // not on the current tab
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('app-error')).toContainText('Stop the meeting timer first');
  await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();

  await page.getByRole('tab', { name: /Timer/ }).click();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByRole('tab', { name: /Ad-hoc/ })).toBeVisible();
  await page.getByRole('tab', { name: /^Timer/ }).click();
  // The other tab shows the running time (not just a dot), colored by phase.
  await page.clock.runFor(65_000);
  const adhocTab = page.getByRole('tab', { name: /Ad-hoc/ });
  await expect(adhocTab.getByTestId('tab-time')).toHaveText('1:05');
  await expect(adhocTab.getByTestId('tab-time')).toHaveAttribute('data-phase', 'green');
  await expect(adhocTab).not.toContainText('●');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await expect(page.getByTestId('app-error')).toContainText('Stop the ad-hoc timer first');
});

test('preset dropdown shows each preset\'s green/yellow/red times', async ({ page }) => {
  await open(page);
  await addSpeaker(page, 'Ann');
  const preset = page.getByLabel('Preset', { exact: true });
  await expect(preset.locator('option[value="evaluation"]')).toHaveText('Evaluation ( 2:00 | 2:30 | 3:00 )');
  await expect(preset.locator('option[value="table-topics"]')).toHaveText('Table Topics ( 1:00 | 1:30 | 2:00 )');
  await page.getByRole('tab', { name: 'Ad-hoc' }).click();
  await expect(page.getByLabel('Preset', { exact: true }).locator('option[value="prepared"]')).toHaveText('Prepared speech ( 5:00 | 6:00 | 7:00 )');
});

test('Config is tucked away: no tab, an "Advanced setup" link at the bottom, and a way back', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('tab')).toHaveText(['Timer', 'Ad-hoc', 'Summary']);
  const link = page.getByRole('button', { name: 'Advanced setup' });
  await expect(link).toBeVisible();
  await openAdvanced(page);
  await expect(page.getByText("You don't need this to run a meeting")).toBeVisible();
  await expect(page.getByLabel('Config YAML')).toBeVisible();
  await expect(page.getByRole('tab', { selected: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the timer' }).click();
  await expect(page.getByRole('tab', { name: 'Timer' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Config YAML')).toHaveCount(0);
});

test('Advanced setup: Apply makes the agenda match the YAML, after a confirmation that lists the changes', async ({ page }) => {
  await open(page, { empty: false });
  // Record some time and notes for Speaker 1.
  await page.getByTestId('speaker-row').filter({ hasText: /^Speaker 1/ }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.runFor(290_000);
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  await page.getByLabel('Notes', { exact: true }).fill('Great story');

  await openAdvanced(page);
  const box = page.getByLabel('Config YAML');
  const y = await box.inputValue();
  // Rename Speaker 1 -> Sarah, and delete the Timer role.
  const edited = y.replace('name: Speaker 1', 'name: Sarah').replace(/  - name: Timer\n    preset: timer-role\n/, '');
  await box.fill(edited);

  await page.getByRole('button', { name: 'Apply' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Add: Sarah');
  await expect(dialog).toContainText('Remove: Timer, Speaker 1');
  await expect(dialog.getByTestId('loses-data')).toContainText('Speaker 1 has 4:50 recorded and notes');

  // Cancel changes nothing.
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();
  await expect(page.getByTestId('speaker-row').filter({ hasText: /^Speaker 1/ })).toHaveCount(1);

  await openAdvanced(page);
  await box.fill(edited);
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Apply changes' }).click();
  await page.getByRole('tab', { name: 'Timer' }).click();
  const names = await page.getByTestId('speaker-row').locator('.name').allTextContents();
  expect(names.slice(0, 5)).toEqual(['Toastmaster', 'Grammarian / Distractions Keeper', 'Toastie Tip', 'Sarah', 'Speaker 2']);
  expect(names).not.toContain('Timer');
  expect(names).not.toContain('Speaker 1');
});

test('Advanced setup: Apply with no changes says so, without a dialog', async ({ page }) => {
  await open(page, { empty: false });
  await openAdvanced(page);
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('status')).toContainText('No changes');
});
