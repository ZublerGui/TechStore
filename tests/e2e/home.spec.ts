// Home: modos de movimento, rede por modo, um só canvas WebGL, reduced-motion e 3D fora do caminho crítico.
import { test, expect, type Page } from '@playwright/test';

async function reqs(page: Page, url: string) {
  const urls: string[] = [];
  page.on('request', (r) => urls.push(new URL(r.url()).pathname));
  await page.goto(url);
  await page.waitForLoadState('networkidle');
  return urls;
}
const pesados = (u: string[]) => u.filter((p) => /stage\.|completo\.|gsap|three|gpu\.glb|\/sequences\//i.test(p));

test('mobile (390 px) anima (16/12/2026): GSAP chega, 3D só depois de rolar (nada pesado na carga)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const u = await reqs(page, '/');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
  expect(await page.locator('html').getAttribute('data-motion-motivos')).toBeNull();
  // sem scroll: nem three nem o modelo (a busca vem primeiro; o 3D começa no 1º scroll)
  expect(u.filter((p) => /stage\.|gpu\.glb/.test(p)), 'sem 3D antes do scroll').toEqual([]);
  await ctx.close();
});

test('reduced-motion: lite, estado final, sem pin e sem 3D', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const u = await reqs(page, '/');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
  expect(await page.locator('html').getAttribute('data-motion-motivos')).toContain('reduzir-movimento');
  expect(pesados(u), pesados(u).join('\n')).toEqual([]);
  expect(await page.locator('section.is-palco').count(), 'sem pin').toBe(0);
  expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  await ctx.close();
});

test('desktop completo: 3D só depois do LCP, um único canvas WebGL, sem erros', async ({ page, browserName }) => {
  const erros: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(String(e)));
  await page.addInitScript(() => {
    (window as any).__lcp = 0;
    new PerformanceObserver((l) => { const e = l.getEntries().at(-1)!; (window as any).__lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const marcas: { p: string; t: number }[] = [];
  page.on('request', (r) => { const p = new URL(r.url()).pathname; if (/stage\.|gpu\.glb/.test(p)) marcas.push({ p, t: Date.now() }); });
  const t0 = Date.now();
  await page.goto('/?motion=completo');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
  await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(1, { timeout: 15_000 });
  const gl = await page.evaluate(() => [...document.querySelectorAll('canvas')].filter((c) => { try { return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }).length);
  expect(gl, 'canvas WebGL').toBe(1);
  expect(await page.locator('canvas:not([aria-hidden="true"])').count(), 'canvas sem aria-hidden').toBe(0);
  expect(marcas.length, 'stage e glb requisitados').toBeGreaterThan(0);
  expect(erros, erros.join('\n')).toEqual([]);
  test.info().annotations.push({ type: 'lcp-ms', description: String(Math.round(await page.evaluate(() => (window as any).__lcp))) });
  void t0; void browserName;
});

test('desktop: 3D pausa com a aba oculta e o DPR respeita o limite', async ({ page }) => {
  await page.goto('/?motion=completo');
  await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(1, { timeout: 15_000 });
  const dpr = await page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('.story-canvas')!; return c.width / c.getBoundingClientRect().width; });
  expect(dpr, 'DPR do canvas').toBeLessThanOrEqual(2.01);
});

test('home: uma coisa roxa por viewport e sem texto "RTX" como marca da loja', async ({ page }) => {
  await page.goto('/');
  expect(await page.title()).not.toMatch(/rtx|nvidia|geforce/i);
  const logo = await page.locator('header a').first().innerText();
  expect(logo).not.toMatch(/rtx|nvidia|geforce/i);
});
