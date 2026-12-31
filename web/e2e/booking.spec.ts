import { expect, test } from '@playwright/test';

// Poster tier keeps CI fast and proves booking works without WebGL.
const freeHour = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Elige la hora' }).getByRole('button', { disabled: false });
const pickCourt = async (page: import('@playwright/test').Page, n: number) => {
  // a phone has every court in one row to slide; a computer has a list
  const row = page.getByRole('group', { name: 'Elige una cancha' }).getByRole('button', { name: `Cancha ${n}` });
  if (page.viewportSize()!.width < 1024) return row.click();
  await page.getByRole('combobox', { name: 'Cancha', exact: true }).filter({ visible: true }).click();
  await page.getByRole('option', { name: `Cancha ${n}` }).click();
};

test('sky → entrance → pick a court → confirm', async ({ page }) => {
  await page.goto('/?tier=poster');
  await page.getByRole('button', { name: 'Explorar club' }).click();
  await expect(page).toHaveURL(/\/club$/);
  await page.getByRole('link', { name: /Ver canchas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Reserva tu cancha');
  await pickCourt(page, 5);
  await expect(page.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  const confirm = page.getByRole('button', { name: /Confirmar reserva/ });
  await page.getByRole('group', { name: 'Elige el día' }).getByRole('button').nth(1).click();
  await freeHour(page).first().click();
  // on a wide screen the name is already on the page; elsewhere it is one step further
  const next = page.getByRole('button', { name: 'Continuar' }).filter({ visible: true });
  if (await next.count()) await next.click();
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
  await pickCourt(page, 3);
  await page.getByRole('button', { name: 'Ver el recorrido' }).filter({ visible: true }).click();
  await expect(page.getByText('Llegaste')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Cancha 3');
  await page.getByRole('button', { name: 'Volver al plano' }).click();
  await expect(page.getByRole('button', { name: 'Ver el recorrido' }).filter({ visible: true })).toBeVisible();
});

test('the photo of the chosen court fills the screen and changes with it', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  const photo = page.locator('[data-court-photo]');
  for (const [n, src] of [[7, 'club-air'], [3, 'club-air'], [9, 'court9-air'], [5, 'club-air']] as const) {
    await pickCourt(page, n);
    await expect(photo).toHaveAttribute('data-court-photo', String(n));
    await expect(photo.locator(`img[src*="${src}"]`).last()).toBeVisible();
  }
  const [box, view] = [await photo.boundingBox(), page.viewportSize()!];
  expect(box!.width).toBeGreaterThan(view.width - 20);
  expect(box!.height).toBe(view.height);
});

test('nav Reservar is one tap away from the league', async ({ page }) => {
  await page.goto('/torneos?tier=poster');
  await expect(page.getByRole('table')).toBeVisible();
  await page.getByRole('link', { name: 'Reservar', exact: true }).first().click();
  await expect(page).toHaveURL(/\/reservar$/);
});

for (const timezoneId of ['America/Mexico_City', 'Europe/Madrid']) {
  test.describe(`a phone set to ${timezoneId}`, () => {
    test.use({ timezoneId });
    test('sees and books Ensenada hours', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-12-30T02:00:00Z')); // Tuesday 29, 18:00 in Ensenada
      await page.goto('/reservar?tier=poster');
      const hours = page.getByRole('button', { name: /^\d\d:\d\d/ }).filter({ visible: true });
      await expect(hours).toHaveText([/19:00/, /20:30/]);
      await expect(page.getByRole('button', { name: /29/ }).first()).toHaveAttribute('aria-pressed', 'true');
    });
  });
}
