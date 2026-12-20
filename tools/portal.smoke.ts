import { expect, test } from '@playwright/test';

test('serves the portal, health endpoint, compiled tokens and local fonts', async ({ page, request }, info) => {
  const health = await request.get('/api/health');
  expect(health.status()).toBe(200);
  expect(await health.json()).toMatchObject({ status: 'ok', portal: info.project.name });
  if (info.project.name === 'scan' || info.project.name === 'display') {
    const station = await request.fetch('/api/station', { method: info.project.name === 'scan' ? 'POST' : 'GET' });
    expect(station.status()).toBe(403);
    expect(station.headers()['cache-control']).toContain('no-store');
    const wrongMethod = await request.fetch('/api/station', { method: info.project.name === 'scan' ? 'GET' : 'POST' });
    expect(wrongMethod.status()).toBe(405);
  }
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  if (info.project.name === 'patient') {
    await expect(page.locator('header .brand')).toHaveText('OCAIS');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Book a visit');
    await expect(page.locator('main .hero')).toHaveCSS('display', 'grid');
    await expect(page.locator('header .brand')).toHaveCSS('color', 'rgb(22, 74, 56)');
    expect((await request.get('/preview')).status()).toBe(404);
  } else if (info.project.name === 'hospital') {
    await expect(page.locator('header .brand')).toHaveText('OCAIS');
    await expect(page.locator('header .brand')).toHaveCSS('color', 'rgb(22, 74, 56)');
    await expect(page.getByRole('heading', { name: 'Hospital workspace' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
    await expect(page.locator('main')).toHaveCSS('display', 'grid');
    expect((await request.get('/preview?role=admin')).status()).toBe(404);
    await page.goto('/dashboard?role=admin');
    await expect(page).toHaveURL(/login\?expired=1/);
    await expect(page.locator('.staff-layout,.sample-tools')).toHaveCount(0);
  } else if (info.project.name === 'scan') {
    await expect(page.getByRole('heading', { name: 'Scan arrival' })).toBeVisible();
    await expect(page.getByLabel('Station ID')).toBeVisible();
    await expect(page.getByLabel('Station credential')).toBeVisible();
    await expect(page.getByLabel('Arrival code')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Confirm arrival' })).toBeVisible();
  } else if (info.project.name === 'display') {
    await expect(page.getByRole('heading', { name: 'Queue display' })).toBeVisible();
    await expect(page.getByLabel('Station ID')).toBeVisible();
    await expect(page.getByLabel('Station credential')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Connect display' })).toBeVisible();
  } else {
    await expect(page.getByRole('heading', { name: 'OCAIS V2' })).toBeVisible();
    await expect(page.locator('.text-slate-600')).toContainText(new RegExp(info.project.name, 'i'));
    await expect(page.locator('main')).toHaveCSS('display', 'flex');
    await expect(page.locator('.text-slate-600')).toHaveCSS('color', 'rgb(71, 85, 105)');
  }
  const fonts = await page.evaluate(async () => {
    const body = getComputedStyle(document.body);
    const loaded = await Promise.all([
      document.fonts.load('16px ' + body.getPropertyValue('--font-geist')),
      document.fonts.load('italic 16px ' + body.getPropertyValue('--font-display')),
    ]);
    return { family: body.fontFamily, counts: loaded.map(faces => faces.length) };
  });
  expect(fonts.family).toContain('Geist Variable');
  for (const count of fonts.counts) expect(count).toBeGreaterThan(0);
});
