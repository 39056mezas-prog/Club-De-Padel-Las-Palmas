import { expect, test } from '@playwright/test';

const PAGES = ['/', '/club', '/reservar', '/reservar/confirmada', '/torneos', '/eventos', '/shop', '/restaurante', '/galeria'];

test('the menu bar is the same on every page: same items, same place, same size', async ({ page }) => {
  const seen: Record<string, unknown> = {};
  for (const path of PAGES) {
    await page.goto(`${path}?tier=poster`);
    const nav = page.getByRole('navigation', { name: 'Principal' });
    await expect(nav).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    seen[path] = await nav.evaluate((n) => [n, ...n.querySelectorAll('a, button')].map((e) => {
      const r = e.getBoundingClientRect();
      return `${e === n ? 'bar' : e.getAttribute('aria-label') ?? e.textContent} ${[r.x, r.y, r.width, r.height].map(Math.round).join()}`;
    }));
  }
  for (const path of PAGES) expect(seen[path], path).toEqual(seen['/']);
});

test('the phone menu closes with Esc, a tap outside, or a tap on the current page', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'computers show the links in the bar');
  await page.goto('/eventos?tier=poster');
  const button = page.locator('[aria-controls=mobile-menu]'), menu = page.locator('#mobile-menu');
  await button.click();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await button.click();
  await page.mouse.click(200, 780);
  await expect(menu).toBeHidden();
  await button.click();
  await menu.getByRole('link', { name: 'Eventos' }).click();
  await expect(menu).toBeHidden();
});
