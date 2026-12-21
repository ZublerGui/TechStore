// Celular prático + 3D/animação para todos (pedido do dono, 16/12/2026). Dono: qa.
// Roda local (astro preview) e contra a produção: QA_BASE_URL=https://<projeto>.vercel.app npx playwright test mobile
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';

const CELULAR = { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 } as const;
const TABLET = { viewport: { width: 768, height: 1024 }, hasTouch: true, deviceScaleFactor: 2 } as const;
const DESKTOP = { viewport: { width: 1440, height: 900 } } as const;

/** WebGL2 com GPU de verdade (a mesma condição do motion): sem isso a home mostra o poster por desenho. */
const temGL = (page: Page) =>
  page.evaluate(() => {
    try {
      const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true });
      if (!g) return false;
      const e = g.getExtension('WEBGL_debug_renderer_info');
      const r = String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER));
      return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(r);
    } catch {
      return false;
    }
  });

async function abrir(browser: Browser, browserName: string, opts: Record<string, unknown>): Promise<{ ctx: BrowserContext; page: Page }> {
  // isMobile não existe no Firefox; o toque + largura bastam para as media queries
  const ctx = await browser.newContext({ ...opts, ...(browserName === 'chromium' && opts['hasTouch'] ? { isMobile: true } : {}) });
  return { ctx, page: await ctx.newPage() };
}

const overflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function rolarAteExplosao(page: Page) {
  const y = await page.evaluate(() => scrollY + document.querySelector('[data-capitulo="explosao"]')!.getBoundingClientRect().top);
  // passos curtos, como um dedo: dispara o 1º scroll (carga do 3D no toque) e os gatilhos do ScrollTrigger
  for (let i = 1; i <= 8; i++) {
    await page.evaluate((yy) => window.scrollTo(0, yy), (y * i) / 8);
    await page.waitForTimeout(120);
  }
}

for (const [nome, opts] of [['celular 390', CELULAR], ['tablet 768', TABLET]] as const) {
  test.describe(`${nome}`, () => {
    test('sem rolagem horizontal nas rotas principais', async ({ browser, browserName }) => {
      const { ctx, page } = await abrir(browser, browserName, opts);
      for (const r of ['/', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/busca?q=ryzen', '/monte-seu-pc', '/carrinho']) {
        await page.goto(r);
        await page.waitForLoadState('networkidle');
        expect(await overflowX(page), `overflow em ${r}`).toBeLessThanOrEqual(0);
      }
      await ctx.close();
    });

    test('alvos de toque ≥ 44 px nos controles (cabeçalho, barra inferior, botões, filtros)', async ({ browser, browserName }) => {
      const { ctx, page } = await abrir(browser, browserName, opts);
      for (const r of ['/', '/placas-de-video', '/produto/amd-ryzen-5-5500']) {
        await page.goto(r);
        const pequenos = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('.hdr-btn, .tabbar__item, .btn, .check, .abertura__cats a, .site-footer li a')]
            .filter((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
            .map((e) => ({ t: (e.textContent ?? '').trim().slice(0, 24), h: e.getBoundingClientRect().height }))
            .filter((x) => x.h < 43.5),
        );
        expect(pequenos, `${r}: ${JSON.stringify(pequenos)}`).toEqual([]);
      }
      await ctx.close();
    });

    test('texto legível: nada visível abaixo de 12 px', async ({ browser, browserName }) => {
      const { ctx, page } = await abrir(browser, browserName, opts);
      for (const r of ['/', '/placas-de-video', '/produto/amd-ryzen-5-5500']) {
        await page.goto(r);
        const miudos = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main *, header *, footer *, nav *')]
            .filter((e) => !e.closest('.sr-only') && e.getClientRects().length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()))
            .map((e) => ({ t: e.textContent!.trim().slice(0, 20), px: parseFloat(getComputedStyle(e).fontSize) }))
            .filter((x) => x.px < 11.9),
        );
        expect(miudos, `${r}: ${JSON.stringify(miudos.slice(0, 5))}`).toEqual([]);
      }
      await ctx.close();
    });
  });
}

test.describe('celular 390: navegação com o polegar', () => {
  test('barra inferior fixa com Início, Buscar, Monte seu PC e Carrinho; cabeçalho só com marca e botão Peças', async ({ browser, browserName }) => {
    const { ctx, page } = await abrir(browser, browserName, CELULAR);
    await page.goto('/placas-de-video');
    const barra = page.getByRole('navigation', { name: 'Atalhos' });
    await expect(barra).toBeVisible();
    const caixa = (await barra.boundingBox())!;
    expect(caixa.y + caixa.height, 'presa embaixo').toBeGreaterThanOrEqual(844 - 1);
    await expect(barra.getByRole('link')).toHaveCount(4);
    await expect(page.locator('.site-header__acoes')).toBeHidden();
    // categorias: botão "Peças" abre a folha com as 8 (sem arrastar para o lado), a atual marcada
    const pecas = page.getByRole('button', { name: /Peças/ });
    await expect(pecas).toBeVisible();
    expect((await pecas.boundingBox())!.height, 'alvo ≥ 44 px').toBeGreaterThanOrEqual(44);
    await expect(page.locator('.cat-nav__link')).toHaveCount(8);
    await expect(page.locator('.cat-nav__link').first()).toBeHidden();
    await pecas.click();
    const painel = page.locator('#pecas-painel');
    await expect(painel).toBeVisible();
    for (const link of await painel.getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'sem rolagem lateral').toBe(true);
    await expect(painel.locator('[aria-current="page"]')).toContainText('Placas de vídeo');
    await page.keyboard.press('Escape');
    await expect(painel).toBeHidden();
    await pecas.click();
    await painel.getByRole('link', { name: /Coolers/ }).click();
    await expect(page).toHaveURL(/\/coolers\/?$/);

    await barra.getByRole('link', { name: 'Buscar' }).click();
    await expect(page).toHaveURL(/\/busca\/?$/);
    await page.getByRole('navigation', { name: 'Atalhos' }).getByRole('link', { name: 'Monte seu PC' }).click();
    await expect(page.locator('h1')).toHaveText('Monte seu PC');
    await page.getByRole('navigation', { name: 'Atalhos' }).getByRole('link', { name: 'Início' }).click();
    await expect(page.locator('h1')).toContainText('Preço pelo desempenho');
    await ctx.close();
  });

  test('carrinho pela barra inferior: abre o drawer com o item adicionado', async ({ browser, browserName }) => {
    const { ctx, page } = await abrir(browser, browserName, CELULAR);
    await page.goto('/produto/amd-ryzen-5-5500');
    await page.locator('cart-add button').first().click();
    const barra = page.getByRole('navigation', { name: 'Atalhos' });
    await expect(barra.locator('cart-count')).toHaveText('1');
    await barra.getByRole('link', { name: /Carrinho/ }).click();
    await expect(page.locator('cart-drawer dialog')).toBeVisible();
    await expect(page.locator('cart-drawer dialog')).toContainText('Ryzen 5 5500');
    await ctx.close();
  });

  test('categoria e produto confortáveis: cards em uma coluna e preço visível', async ({ browser, browserName }) => {
    const { ctx, page } = await abrir(browser, browserName, CELULAR);
    await page.goto('/placas-de-video');
    const cards = page.locator('.pcard');
    expect(await cards.count()).toBeGreaterThan(3);
    const [a, b] = [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!];
    expect(b.y, 'um card por linha').toBeGreaterThan(a.y + a.height - 1);
    expect(a.width).toBeGreaterThan(300);
    await cards.first().locator('.pcard__nome a').click();
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.price').first()).toBeVisible();
    await ctx.close();
  });
});

for (const [nome, opts] of [['celular 390', CELULAR], ['tablet 768', TABLET], ['desktop 1440', DESKTOP]] as const) {
  test(`${nome}: home anima e mostra o 3D (ou o fallback visual), sem erros e sem baixar nada`, async ({ browser, browserName }) => {
    test.setTimeout(60_000);
    const { ctx, page } = await abrir(browser, browserName, opts);
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    const externos: string[] = [];
    const origem = new URL(test.info().project.use.baseURL!).origin;
    page.on('request', (r) => {
      const u = new URL(r.url());
      if (/^https?:$/.test(u.protocol) && u.origin !== origem) externos.push(r.url());
    });
    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
    await expect(page.locator('h1')).toBeVisible();
    await rolarAteExplosao(page);
    const secao = page.locator('[data-capitulo="explosao"]');
    if (await temGL(page)) {
      // 3D: palco + um único canvas WebGL ativo (aria-hidden) e as peças acendendo com a explosão
      await expect(secao).toHaveClass(/is-3d/, { timeout: 20_000 });
      await expect(page.locator('canvas.story-canvas.is-ativo[aria-hidden="true"]')).toHaveCount(1);
      await expect
        .poll(() => page.evaluate(() => Math.max(...[...document.querySelectorAll<HTMLElement>('.etiqueta')].map((e) => Number(getComputedStyle(e).opacity)))), { timeout: 10_000 })
        .toBeGreaterThan(0.5);
    } else {
      // sem GPU (headless/SwiftShader): fallback visual = poster da vista explodida carregado + legenda numerada
      test.info().annotations.push({ type: 'sem-gl', description: 'WebGL2 com GPU indisponível aqui: verificado o fallback' });
      const img = secao.locator('.explosao__poster img');
      await expect(img).toBeVisible();
      await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0), { timeout: 10_000 }).toBe(true);
      await expect(secao.locator('.etiqueta')).toHaveCount(8);
      await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(0);
    }
    expect(await overflowX(page)).toBeLessThanOrEqual(0);
    expect(erros, erros.join('\n')).toEqual([]);
    expect(externos, `nada de fora do site: ${externos.join(', ')}`).toEqual([]);
    await ctx.close();
  });
}

test('reduced-motion no celular: fallback bonito (poster + legenda), sem GSAP/three', async ({ browser, browserName }) => {
  const { ctx, page } = await abrir(browser, browserName, { ...CELULAR, reducedMotion: 'reduce' });
  const pesados: string[] = [];
  page.on('request', (r) => { if (/completo\.|stage\.|gpu\.glb/.test(r.url())) pesados.push(r.url()); });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
  await rolarAteExplosao(page);
  await page.waitForTimeout(500);
  const img = page.locator('[data-capitulo="explosao"] .explosao__poster img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await expect(page.locator('[data-capitulo="explosao"] .etiqueta').first()).toBeVisible();
  expect(pesados).toEqual([]);
  await ctx.close();
});

test('assets do 3D e posters servidos pelo próprio site, comprimidos e leves para rede móvel', async ({ request }) => {
  const limites: [string, number][] = [
    ['/models/gpu.glb', 300 * 1024],
    ['/posters/gpu-explodida-640.avif', 60 * 1024],
    ['/posters/gpu-hero-640.avif', 60 * 1024],
  ];
  for (const [rota, max] of limites) {
    const r = await request.get(rota);
    expect(r.status(), rota).toBe(200);
    expect((await r.body()).length, `${rota} ≤ ${max / 1024} KB`).toBeLessThanOrEqual(max);
  }
});
