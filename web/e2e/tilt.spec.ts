import { expect, test, type Page } from '@playwright/test';

const lean = (page: Page, beta: number, gamma: number) => page.evaluate(([b, g]) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: b, gamma: g })), [beta, gamma]);
const shift = (page: Page, sel: string) => page.locator(sel).first().evaluate((e) => ((e as HTMLElement).style.translate || '0px 0px').split(' ').map(parseFloat) as number[]);
const PHOTO = '#root > .fixed .depth';

test('Tilting the phone moves the photo one way and the title the other', async ({ page }) => {
  await page.goto('/?tier=poster');
  await expect(page.locator('main .depth').first()).toHaveAttribute('style', /translate/); // the page listens by now
  await lean(page, 45, 0);
  await lean(page, 45, 30);
  await expect.poll(async () => Math.abs((await shift(page, PHOTO))[0])).toBeGreaterThan(3);
  const [photo] = await shift(page, PHOTO), [title] = await shift(page, 'main .depth');
  expect(Math.sign(photo)).toBe(-Math.sign(title));
});

test('Scrolling moves the photos inside their frames, and no edge ever shows', async ({ page }) => {
  await page.goto('/?tier=poster');
  const depth = page.locator('#canchas .depth');
  const seen = new Set<string>();
  await lean(page, 45, 0);
  await lean(page, 90, 40);
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 300) {
    await page.evaluate((v) => scrollTo(0, v), y);
    await page.waitForTimeout(80);
    seen.add(await depth.evaluate((e) => (e as HTMLElement).style.translate));
    const gaps = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.depth.absolute')].filter((e) => {
      const a = e.getBoundingClientRect(), b = e.parentElement!.getBoundingClientRect();
      return a.left > b.left + 1 || a.top > b.top + 1 || a.right < b.right - 1 || a.bottom < b.bottom - 1;
    }).length);
    expect(gaps).toBe(0);
  }
  expect(seen.size).toBeGreaterThan(3);
});

test('iPhone: the button asks for the sensor, then goes away', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phones only');
  await page.addInitScript(() => {
    (DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission = () =>
      navigator.userActivation.isActive ? Promise.resolve('granted') : Promise.reject(new DOMException('needs a tap', 'NotAllowedError'));
  });
  await page.goto('/?tier=poster');
  const ask = page.getByRole('button', { name: 'Mover con el teléfono' });
  await expect(ask).toBeVisible();
  await lean(page, 45, 0); await lean(page, 45, 30);
  await page.waitForTimeout(300);
  expect((await shift(page, PHOTO))[0]).toBeCloseTo(0);
  await ask.click();
  await expect(ask).toBeHidden();
  await lean(page, 45, 0); await lean(page, 45, 30);
  await expect.poll(async () => Math.abs((await shift(page, PHOTO))[0])).toBeGreaterThan(3);
});

test('Reservar and reduced motion stay still', async ({ page }) => {
  await page.goto('/reservar?tier=poster');
  await lean(page, 45, 0); await lean(page, 45, 30);
  await page.waitForTimeout(300);
  expect(await page.locator(PHOTO).evaluate((e) => getComputedStyle(e).translate)).toBe('none');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?tier=poster');
  await lean(page, 45, 0); await lean(page, 45, 30);
  await page.waitForTimeout(300);
  expect(await shift(page, PHOTO)).toEqual([0, 0]);
});

test('A trembling hand or the mouse moves nothing', async ({ page }) => {
  await page.goto('/?tier=poster');
  await expect(page.locator('main .depth').first()).toHaveAttribute('style', /translate/);
  await lean(page, 45, 0);
  const seen = new Set<string>();
  for (let i = 0; i < 20; i++) {
    await lean(page, 45 + 2 * Math.sin(i), 2 * Math.cos(i));
    await page.mouse.move(50 + i * 15, 60 + i * 20);
    seen.add(JSON.stringify(await shift(page, PHOTO)));
  }
  expect([...seen]).toHaveLength(1);
});
