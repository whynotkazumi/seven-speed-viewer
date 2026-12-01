import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

async function openReadyViewer(page) {
  await page.goto('/');
  await page.waitForFunction(() => window.__debug?.modelReady === true, null, { timeout: 90_000 });
}

test('GLB loads and exposes a stable ready signal', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openReadyViewer(page);
  const state = await page.evaluate(() => ({
    ready: window.__debug.modelReady,
    renderer: window.__debug.rendererReady,
    meshes: window.__debug.meshCount,
    variant: window.__debug.modelVariant,
    canvas: Boolean(document.querySelector('#viewport canvas.three-canvas')),
    progress: Number(document.querySelector('#loading-progress-bar')?.parentElement?.getAttribute('aria-valuenow') || 0)
  }));
  expect(state.ready).toBe(true);
  expect(state.renderer).toBe(true);
  expect(state.meshes).toBeGreaterThan(0);
  expect(state.canvas).toBe(true);
  expect(state.progress).toBeGreaterThanOrEqual(0);
  expect(state.progress).toBeLessThanOrEqual(100);
  expect(errors).toEqual([]);
});

test('file protocol displays the project security page', async ({ page }) => {
  const localFile = `file://${path.join(projectRoot, 'index.html').replaceAll(path.sep, '/')}`;
  await page.goto(localFile);
  await expect(page.locator('#site-error-screen')).toBeVisible();
  await expect(page.locator('#site-error-detail')).toContainText('file:///');
});

test('GLB remains available offline after its first visit', async ({ page, context }) => {
  await openReadyViewer(page);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller));
  await page.waitForFunction(() => window.__debug?.modelReady === true, null, { timeout: 90_000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => window.__debug?.modelReady === true, null, { timeout: 90_000 });
  const offlineModelResponse = await page.evaluate(async () => {
    const response = await fetch('./assets/seven-speed-car.glb?v=1.10.0');
    return { ok: response.ok, bytes: Number(response.headers.get('content-length') || 0) };
  });
  expect(offlineModelResponse.ok).toBe(true);
  expect(await page.evaluate(() => window.__debug.modelReady)).toBe(true);
});

test('homepage has no serious or critical axe violations @a11y', async ({ page }) => {
  await openReadyViewer(page);
  const accessibility = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const blocking = accessibility.violations.filter((violation) => ['serious', 'critical'].includes(violation.impact));
  expect(blocking, JSON.stringify(blocking.map(({ id, impact, help, nodes }) => ({ id, impact, help, count: nodes.length })), null, 2)).toEqual([]);
});


test('optimized rollout falls back to the original GLB when the candidate is unavailable', async ({ page }) => {
  await page.route('**/assets/seven-speed-car.opt.glb**', (route) => route.fulfill({ status: 404, body: 'not found' }));
  await page.goto('/?glb=optimized');
  await page.waitForFunction(() => window.__debug?.modelReady === true, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.__debug.modelVariant)).toBe('original');
});

test('theme preference is shared by the viewer and the changelog', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('seven-theme', 'dark'));
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/changelog.html');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
