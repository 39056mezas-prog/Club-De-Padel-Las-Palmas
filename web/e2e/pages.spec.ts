import { expect, test } from '@playwright/test';

test('Eventos: featured, quick booking into Reservar, calendar', async ({ page }) => {
  await page.goto('/eventos?tier=poster');
  await expect(page.getByRole('heading', { name: 'Palmas Padel League 2026' }).first()).toBeVisible();
  await expect(page.getByText('Próxima cancha libre')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Calendario' })).toBeVisible();
  await page.getByRole('button', { name: /^Reservar/ }).last().click();
  await expect(page).toHaveURL(/\/reservar$/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cancha');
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
