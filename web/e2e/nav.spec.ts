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

test('the drop-down tabs lead to every page', async ({ page, isMobile }) => {
  const nav = isMobile ? page.locator('#mobile-menu') : page.getByRole('navigation', { name: 'Principal' });
  for (const [tab, link, to] of [['Jugar', 'Canchas', '/reservar'], ['Jugar', 'Torneos', '/torneos'], ['Jugar', 'Eventos', '/eventos'], ['El club', 'Restaurante', '/restaurante'], ['El club', 'Shop', '/shop'], ['El club', 'Galería', '/galeria']]) {
    await page.goto('/?tier=poster');
    if (isMobile) await page.locator('[aria-controls=mobile-menu]').click();
    await nav.getByRole('button', { name: tab }).click();
    await nav.getByRole('link', { name: link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${to}$`));
  }
});

test('a drop-down tab works with the keyboard and closes with Esc or a click outside', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the phone menu has its own test');
  await page.goto('/?tier=poster');
  const tab = page.getByRole('button', { name: 'Jugar' }), link = page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Torneos' });
  await tab.focus();
  await page.keyboard.press('Enter');
  await expect(link).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(link).toBeHidden();
  await expect(tab).toBeFocused();
  await tab.hover();
  await expect(link).toBeVisible();
  await tab.click();
  await expect(link).toBeVisible();
  await page.mouse.click(700, 600);
  await expect(link).toBeHidden();
});

test('the logo in the bar leads to the top of the welcome page from every page, the welcome page too', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(`${path}?tier=poster`);
    await page.evaluate(() => scrollTo(0, 900));
    await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: /Las Palmas/ }).click();
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/club$/);
    await expect.poll(() => page.evaluate(() => scrollY), { message: path }).toBe(0);
  }
});

test('the logo at the foot of the page leads to the top of the home page', async ({ page }) => {
  for (const path of ['/', '/shop']) {
    await page.goto(`${path}?tier=poster`);
    await page.locator('footer').getByRole('link', { name: /Las Palmas/ }).click();
    await expect(page).toHaveURL(/^https?:\/\/[^/]+\/$/);
    await expect.poll(() => page.evaluate(() => scrollY), { message: path }).toBe(0);
  }
});

test('no page shows a text key instead of its text', async ({ page }) => {
  for (const path of PAGES) {
    await page.goto(`${path}?tier=poster`);
    await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
    expect(await page.locator('body').innerText(), path).not.toMatch(/\b(nav|bar|home|links|events|entrada|gallery|search|cielo)\.[a-z]\w+/);
  }
});
