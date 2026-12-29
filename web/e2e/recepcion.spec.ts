import { expect, test } from '@playwright/test';

test('the front desk page asks for a key, then lists, blocks and cancels', async ({ page }) => {
  await page.goto('/recepcion');
  await page.getByLabel('Clave del personal').fill('clave-de-prueba-larga-123');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await page.getByRole('group', { name: 'Elige el día' }).getByRole('button').nth(7).click();
  await page.getByLabel('Cancha').selectOption('9');
  await page.getByLabel('Nombre o nota').fill('Prueba mostrador');
  await page.getByRole('button', { name: 'Apartar', exact: true }).click();
  const row = page.getByRole('listitem').filter({ hasText: 'Prueba mostrador' });
  await expect(row).toBeVisible();
  await row.getByRole('button', { name: 'Cancelar' }).click();
  await row.getByRole('button', { name: '¿Seguro? Cancelar' }).click();
  await expect(row).toHaveCount(0);
});

test('nothing on the site sends visitors to another booking page', async ({ page }) => {
  for (const path of ['/club', '/eventos', '/torneos', '/reservar']) {
    await page.goto(`${path}?tier=poster`);
    await expect(page.locator('a').first()).toBeVisible();
    expect(await page.locator('a[href*="playtomic" i], a[href*="short.gy"]').count()).toBe(0);
  }
});
