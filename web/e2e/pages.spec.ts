import { expect, test } from '@playwright/test';

test('Eventos: carousel, courts free today, booking bar into Reservar', async ({ page }) => {
  await page.goto('/eventos?tier=poster');
  await expect(page.getByRole('heading', { name: 'Palmas Padel League 2026' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: /^Disponible/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Próximos eventos' })).toBeVisible();
  await page.getByRole('button', { name: 'Reservar', exact: true }).click();
  await expect(page).toHaveURL(/\/reservar$/);
  await expect(page.getByRole('group', { name: 'Selecciona cancha' }).locator('[aria-pressed="true"]')).toHaveAttribute('data-court', /^\d$/);
  await expect(page.getByRole('button', { name: /Continuar|Confirmar reserva/ }).filter({ visible: true })).toBeEnabled();
});

test('Galería: filter and open a photo', async ({ page }) => {
  await page.goto('/galeria?tier=poster');
  await page.getByRole('button', { name: 'La Bolea', exact: true }).click();
  await page.getByRole('button', { name: 'Tacos en La Bolea' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

test('Shop: filter, open a product, no buy button', async ({ page }) => {
  await page.goto('/shop?tier=poster');
  await page.getByRole('button', { name: 'Gorras', exact: true }).click();
  await page.getByRole('button', { name: /Gorras P/ }).click();
  const dlg = page.getByRole('dialog');
  await expect(dlg).toBeVisible();
  await expect(dlg.getByText(/no vende en línea/)).toBeVisible();
  await expect(dlg.getByRole('button', { name: /comprar|agregar al carrito/i })).toHaveCount(0);
});

test('English toggle switches the copy', async ({ page, isMobile }) => {
  test.skip(isMobile, 'toggle lives in the phone menu');
  await page.goto('/club?tier=poster');
  await page.getByRole('button', { name: 'en', exact: true }).click();
  await expect(page.getByText('Welcome to')).toBeVisible();
});

test('Search: opens from the nav, Enter goes to the result', async ({ page, isMobile }) => {
  await page.goto('/eventos?tier=poster');
  if (isMobile) await page.locator('[aria-controls=mobile-menu]').click();
  await page.getByRole('button', { name: 'Buscar' }).click();
  await page.getByRole('textbox', { name: 'Buscar' }).fill('gorras');
  await expect(page.getByRole('option').first()).toContainText('Gorras P');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/shop$/);
});

test('Liga: calendar tab lists the jornadas', async ({ page }) => {
  await page.goto('/torneos?tier=poster');
  await page.getByRole('tab', { name: 'Calendario' }).click();
  await expect(page.getByText('Jornada 5')).toBeVisible();
});

test('Inicio scrolls down to its sections', async ({ page }) => {
  await page.goto('/?tier=poster');
  await page.getByRole('link', { name: 'Baja y conoce el club' }).click();
  await expect(page.locator('#canchas')).toBeInViewport();
  for (const name of ['Juega hoy', 'Torneos', 'Eventos', 'Restaurante La Bolea', 'Cómo llegar']) await expect(page.getByRole('heading', { name, exact: true })).toBeAttached();
  await page.getByRole('button', { name: 'Reservar cancha' }).click();
  await expect(page).toHaveURL(/\/reservar$/);
});

test('/club is the long index: it scrolls down to every part of the club and the map, with its own pictures', async ({ page }) => {
  const names = () => page.locator('main img').evaluateAll((all) => all.map((i) => (i as HTMLImageElement).getAttribute('src')!.replace(/^.*\//, '').replace(/(-sq)?\.webp$/, '')));
  await page.goto('/?tier=poster');
  await expect(page.locator('#torneos img').first()).toBeAttached();
  const home = await names();
  await page.goto('/club?tier=poster');
  await page.getByRole('link', { name: 'Baja y conoce el club' }).click();
  await expect(page.locator('#canchas')).toBeInViewport();
  for (const name of ['Juega hoy', 'Nueve canchas', 'Torneos', 'Eventos', 'Restaurante La Bolea', 'Shop', 'Galería', 'Cómo llegar']) await expect(page.locator('#canchas, #canchas ~ *').getByRole('heading', { name, exact: true })).toBeAttached();
  await expect(page.locator('#llegar iframe')).toBeAttached();
  const below = await page.locator('#canchas, #canchas ~ *').locator('img').evaluateAll((all) => all.map((i) => i.getAttribute('src')!.replace(/^.*\//, '').replace(/\.webp$/, '')));
  for (const src of below.filter((x) => x !== 'logo-lockup')) expect(home).not.toContain(src);
  await page.locator('#todas a').nth(4).click();
  await expect(page).toHaveURL(/\/reservar$/);
  await expect(page.getByRole('group', { name: 'Selecciona cancha' }).locator('[aria-pressed="true"]')).toHaveAttribute('data-court', '5');
});

for (const path of ['/', '/club', '/torneos', '/eventos', '/shop', '/restaurante', '/galeria', '/reservar']) {
  test(`${path} leads to the restaurant, the tournaments and the events`, async ({ page }) => {
    await page.goto(`${path}?tier=poster`);
    for (const to of ['/restaurante', '/torneos', '/eventos']) if (to !== path) await expect(page.locator(`main a[href="${to}"]`).first()).toBeAttached();
  });
}

test('the pictures at the foot of each page are not the ones on the home page, nor repeated on the page itself', async ({ page }) => {
  const names = (sel: string) => page.locator(sel).evaluateAll((all) => all.map((i) => (i as HTMLImageElement).getAttribute('src')!.replace(/^.*\//, '').replace(/(-sq)?\.webp$/, '')));
  await page.goto('/?tier=poster');
  await expect(page.locator('#torneos img').first()).toBeAttached();
  const home = await names('main img');
  for (const path of ['/reservar', '/torneos', '/eventos', '/restaurante', '/shop']) {
    await page.goto(`${path}?tier=poster`);
    await expect(page.locator('[aria-labelledby="club-links"] img')).toHaveCount(3);
    const links = await names('[aria-labelledby="club-links"] img'), all = await names('main img');
    for (const l of links) { expect(home, path).not.toContain(l); expect(all.filter((x) => x === l), `${path} ${l}`).toHaveLength(1); }
  }
});

test('La Bolea opens with the bar and its sign, and shows the map', async ({ page }) => {
  await page.goto('/restaurante?tier=poster');
  const hero = page.locator('[data-hero] img');
  await expect(hero).toHaveAttribute('src', '/photo/entrance-dusk.webp');
  await expect(hero).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Cómo llegar', exact: true })).toBeAttached();
  await expect(page.locator('main iframe[src*="google.com/maps"]')).toBeAttached();
});
