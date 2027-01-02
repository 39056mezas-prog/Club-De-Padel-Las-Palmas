import { expect, test } from '@playwright/test';

// Poster tier keeps CI fast and proves booking works without WebGL.
const freeHour = (page: import('@playwright/test').Page) => page.getByRole('group', { name: 'Selecciona la hora' }).getByRole('button', { disabled: false });
const pickCourt = (page: import('@playwright/test').Page, n: number) =>
  page.getByRole('group', { name: 'Selecciona cancha' }).getByRole('button', { name: `Cancha ${n}` }).click();

test('sky → entrance → pick a court → confirm', async ({ page }) => {
  await page.goto('/?tier=poster');
  await page.getByRole('button', { name: 'Explorar club' }).click();
  await expect(page).toHaveURL(/\/club$/);
  await page.getByRole('link', { name: /Ver canchas/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Las Palmas Club de Pádel');
  await pickCourt(page, 5);
  await expect(page.getByRole('button', { name: 'Elige la hora' })).toBeDisabled();
  const confirm = page.getByRole('button', { name: /Confirmar reserva/ });
  await page.getByRole('group', { name: 'Selecciona la fecha' }).getByRole('button').nth(1).click();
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

test('there is no walk-in video on the page', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await expect(page.getByRole('tab', { name: 'Reservar' })).toBeVisible();
  await expect(page.getByText('Ver el recorrido')).toHaveCount(0);
});

test('the photo of the chosen court fills the screen and changes with it', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  const photo = page.locator('[data-court-photo]');
  for (const [n, src] of [[7, 'court-3d-7'], [3, 'court-3d-3'], [9, 'court-3d-9'], [5, 'court-3d-5']] as const) {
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
      await expect(hours).toHaveText([/18:30/, /19:00/, /19:30/, /20:00/, /20:30/, /21:00/, /21:30/]);
      await expect(page.getByRole('button', { name: /29/ }).first()).toHaveAttribute('aria-pressed', 'true');
    });
  });
}

test('60, 90 and 120 minutes: a longer game has an earlier last hour, and the ticket shows its end', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await page.getByRole('group', { name: 'Selecciona la fecha' }).getByRole('button').nth(1).click();
  const hours = page.getByRole('group', { name: 'Selecciona la hora' }).getByRole('button');
  const length = page.getByRole('group', { name: 'Duración' });
  const last = async (m: number) => { await length.getByRole('button', { name: `${m} min` }).click(); return (await hours.allInnerTexts()).sort().at(-1); };
  await expect(hours.first()).toBeVisible();
  const [a, b, c] = [await last(60), await last(90), await last(120)];
  expect(a! > b! && b! > c!).toBe(true);
  await freeHour(page).first().click();
  const next = page.getByRole('button', { name: 'Continuar' }).filter({ visible: true });
  if (await next.count()) await next.click();
  await page.fill('#bk-name', 'Prueba E2E');
  await page.fill('#bk-phone', '6460000000');
  await page.getByRole('button', { name: /Confirmar reserva/ }).click();
  await expect(page).toHaveURL(/confirmada/);
  const [, from, to] = (await page.locator('body').innerText()).match(/(\d\d:\d\d) – (\d\d:\d\d)/)!;
  const min = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
  expect(min(to) - min(from)).toBe(120);
});

test('address, tabs and prices are on the booking screen', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await expect(page.getByRole('link', { name: /Sanginés 206/ }).first()).toBeVisible();
  const court = (n: number) => page.getByRole('group', { name: 'Selecciona cancha' }).getByRole('button', { name: `Cancha ${n}` });
  await page.getByRole('group', { name: 'Selecciona la fecha' }).getByRole('button').nth(1).click();
  await page.getByRole('group', { name: 'Duración' }).getByRole('button', { name: '60 min' }).click();
  await expect(court(9)).toContainText(/\$450|Ocupada/);
  await expect(page.getByRole('group', { name: 'Selecciona cancha' })).toContainText('$500');
  const order = await Promise.all(['Duración', 'Selecciona la fecha', 'Selecciona la hora', 'Selecciona cancha'].map(async (name) => (await page.getByRole('group', { name }).boundingBox())!.y));
  expect(order[2]).toBeGreaterThan(order[0]); expect(order[3]).toBeGreaterThan(order[2]);
  await page.getByRole('tab', { name: 'Partidos abiertos' }).click();
  await expect(page.getByRole('tabpanel').getByRole('link', { name: /WhatsApp/ })).toHaveAttribute('href', /wa\.me/);
  await page.getByRole('tab', { name: 'Partidos abiertos' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Eventos' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel').getByRole('link')).toHaveAttribute('href', /eventos|torneos/);
  await page.getByRole('tab', { name: 'Reservar' }).click();
  await expect(court(1)).toBeVisible();
});

test('the 1v1 court is only for 60 minutes, and a longer game costs more', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  const courts = page.getByRole('group', { name: 'Selecciona cancha' }), on = courts.locator('[aria-pressed="true"]');
  const length = (m: number) => page.getByRole('group', { name: 'Duración' }).getByRole('button', { name: `${m} min` });
  await page.getByRole('group', { name: 'Selecciona la fecha' }).getByRole('button').nth(1).click();
  await length(90).click();
  await expect(courts).toContainText('$580');
  await length(120).click();
  await expect(courts).toContainText('$600');
  await expect(courts.locator('[data-court="9"]')).toContainText('Solo 60 min');
  await pickCourt(page, 9); // goes back to its own length
  await expect(length(60)).toHaveAttribute('aria-pressed', 'true');
  await expect(on).toHaveAttribute('data-court', '9');
  await length(90).click(); // and a longer game proposes a doubles court
  await expect(on).toHaveAttribute('data-court', /^[1-8]$/);
  await freeHour(page).first().click();
  await expect(on).toHaveCount(1);
});

test('the payment example: marked, no card field, sends nothing, and keeps the choice', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await page.locator('[data-start]:enabled').filter({ visible: true }).first().click();
  const go = page.getByRole('button', { name: 'Continuar' });
  if (await go.isVisible()) await go.click();
  const court = await page.locator('[data-court][aria-pressed="true"]').getAttribute('data-court');
  await page.getByRole('link', { name: 'Así será el pago en línea' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/reservar\/pago$/);
  await expect(page.getByText('Ejemplo · No se cobra nada')).toBeVisible();
  await expect(page.locator('main').locator('input, form, iframe')).toHaveCount(0);
  const sent: string[] = [];
  page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
  await page.getByRole('button', { name: 'Ver qué pasa al pagar' }).click();
  await expect(page.getByText(/no pagaste y no apartaste ninguna cancha/)).toBeVisible();
  expect(sent).toEqual([]);
  await page.getByRole('link', { name: 'Ir a reservar' }).click();
  await expect(page.locator(`[data-court="${court}"]`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-start][aria-pressed="true"]')).toHaveCount(1);
});
