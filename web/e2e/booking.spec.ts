import { expect, test } from '@playwright/test';

// Poster tier keeps CI fast and proves booking works without WebGL.
test('sky → entrance → assigned court → confirm', async ({ page }) => {
  await page.goto('/?tier=poster');
  await page.getByRole('button', { name: 'Explorar club' }).click();
  await expect(page).toHaveURL(/\/club$/);
  await page.getByRole('link', { name: /Ver canchas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cancha');
  await page.fill('#bk-name', 'Prueba E2E');
  await page.fill('#bk-phone', '6460000000');
  await page.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(page).toHaveURL(/\/reservar\/confirmada$/);
  await expect(page.getByText(/Nos vemos en la/)).toBeVisible();
});

test('nav Reservar is a two-tap shortcut for returning players', async ({ page }) => {
  await page.goto('/torneos?tier=poster');
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('link', { name: 'Reservar', exact: true }).first().click();
  await expect(page).toHaveURL(/\/reservar$/);
});
