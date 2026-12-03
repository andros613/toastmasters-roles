import { expect, test } from '@playwright/test';

test('hub: lists the roles and links to the Timer; says it is unofficial', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Toastmasters Roles');
  const timer = page.getByRole('link', { name: /Timer/ });
  await expect(timer).toHaveAttribute('href', '/toastmasters-roles/timer/');
  await expect(page.getByRole('link', { name: /Distractions Keeper/ })).toHaveAttribute('href', '/toastmasters-roles/distractions/');
  await expect(page.locator('footer')).toContainText('Unofficial');
  await expect(page.locator('footer')).toContainText('not affiliated with or endorsed by Toastmasters International');
  await timer.click();
  await expect(page.getByRole('heading', { name: 'Toastmasters Timer' })).toBeVisible();
});

test('timer page: links back to the hub and says it is unofficial', async ({ page }) => {
  await page.goto('timer/');
  await expect(page.getByRole('link', { name: /All roles/ })).toHaveAttribute('href', '/toastmasters-roles/');
  await expect(page.locator('footer')).toContainText('not affiliated with or endorsed by Toastmasters International');
});

test('schema is served under the new path with the new $id', async ({ request }) => {
  const r = await request.get('timings.schema.json');
  expect(r.ok()).toBe(true);
  expect((await r.json()).$id).toBe('https://andros613.com/toastmasters-roles/timings.schema.json');
});
