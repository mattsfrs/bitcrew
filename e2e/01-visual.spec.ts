import { expect, test, type Page } from '@playwright/test';

/**
 * Visual regression + performance on a fresh demo database (runs before 02-app, which adds data).
 * Baselines live in e2e/01-visual.spec.ts-snapshots/. Update only after the CEO reviews a visual change:
 *   npx playwright test e2e/01-visual.spec.ts --update-snapshots
 */
const open = async (page: Page, key: string, heading: RegExp) => {
  await page.goto('/');
  await expect(page.getByRole('status', { name: 'Empresa Fechada' })).toBeVisible();
  await expect(page.locator('[title="Conectado ao servidor local"]')).toBeVisible(); // SSE open (dot is green)
  await page.keyboard.press(key);
  await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
};
// Live activity feed and relative times change between runs.
const mask = (page: Page) => [page.locator('section[aria-label="Atividades"]')];

for (const [name, key, heading] of [['painel', '4', /^Painel$/], ['tarefas', '2', /^Tarefas$/], ['aprovacoes', '3', /Central de aprovações/], ['reunioes', '5', /^Reuniões$/]] as const) {
  test(`visual: ${name}`, async ({ page }) => {
    await open(page, key, heading);
    await expect(page).toHaveScreenshot(`${name}.png`, { mask: mask(page), fullPage: false });
  });
}

test('3D office renders (non-blank canvas) and holds an acceptable frame rate', async ({ page }, info) => {
  await page.goto('/');
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();
  await page.waitForTimeout(2500); // scene build + first frames
  // Non-blank: the screenshot of the canvas must contain many distinct colours (floor, walls, furniture, characters).
  const png = await canvas.screenshot();
  expect(png.byteLength).toBeGreaterThan(20_000);
  const fps = await page.evaluate(() => new Promise<number>((resolve) => {
    let frames = 0;
    const t0 = performance.now();
    const step = () => { frames++; if (performance.now() - t0 < 4000) requestAnimationFrame(step); else resolve(frames / ((performance.now() - t0) / 1000)); };
    requestAnimationFrame(step);
  }));
  const heapMb = await page.evaluate(() => ((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1048576);
  info.annotations.push({ type: 'performance', description: `FPS ${fps.toFixed(1)} · heap ${heapMb.toFixed(0)} MB (Edge headless, 1440×900)` });
  console.log(`[perf] office FPS ${fps.toFixed(1)} · JS heap ${heapMb.toFixed(0)} MB`);
  expect(fps).toBeGreaterThan(15); // headless floor; real-GPU numbers are recorded in docs/QUALITY_REPORT.md
});
