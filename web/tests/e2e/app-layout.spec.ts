import { expect, test } from '@playwright/test';

test('agenda rows fit inside the speaker list (no overflow) at desktop and phone widths', async ({ page }) => {
  for (const width of [1200, 400]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('timer/');
    await expect(page.getByTestId('speaker-row')).toHaveCount(15);
    const overflow = await page.evaluate(() => {
      const list = document.querySelector('aside.speakers')!.getBoundingClientRect();
      return [...document.querySelectorAll('[data-testid="speaker-row"]')]
        .map((r) => r.getBoundingClientRect())
        .filter((r) => r.right > list.right + 0.5 || r.left < list.left - 0.5).length;
    });
    expect(overflow, `rows overflowing at ${width}px`).toBe(0);
  }
});
