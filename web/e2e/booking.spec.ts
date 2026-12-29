import { expect, test } from '@playwright/test';

// Poster tier keeps CI fast and proves booking works without WebGL.
const freeHour = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Elige la hora' }).getByRole('button', { disabled: false });

test('sky → entrance → pick a court → confirm', async ({ page }) => {
  await page.goto('/?tier=poster');
  await page.getByRole('button', { name: 'Explorar club' }).click();
  await expect(page).toHaveURL(/\/club$/);
  await page.getByRole('link', { name: /Ver canchas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Reserva tu cancha');
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeDisabled();
  await page.getByLabel('Cancha', { exact: true }).filter({ visible: true }).selectOption('5');
  await expect(page.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  const confirm = page.getByRole('button', { name: /Confirmar reserva/ });
  await page.getByRole('group', { name: 'Elige el día' }).getByRole('button').nth(1).click();
  await freeHour(page).first().click();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await confirm.click(); // no name yet
  await expect(page.getByRole('alert')).toContainText('nombre');
  await page.fill('#bk-name', 'Prueba E2E');
  await page.fill('#bk-phone', '6460000000');
  await confirm.click();
  await expect(page).toHaveURL(/\/reservar\/confirmada$/);
  await expect(page.getByText(/Nos vemos en la/)).toBeVisible();
});

test('walk to the court ends on the Llegaste card and goes back to the map', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await page.getByLabel('Cancha', { exact: true }).filter({ visible: true }).selectOption('3');
  await page.getByRole('button', { name: 'Ver el recorrido' }).filter({ visible: true }).click();
  await expect(page.getByText('Llegaste')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cancha 3');
  await page.getByRole('button', { name: 'Volver al plano' }).click();
  await expect(page.getByRole('button', { name: 'Ver el recorrido' }).filter({ visible: true })).toBeVisible();
});

test('nav Reservar is one tap away from the league', async ({ page }) => {
  await page.goto('/torneos?tier=poster');
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('link', { name: 'Reservar', exact: true }).first().click();
  await expect(page).toHaveURL(/\/reservar$/);
});
