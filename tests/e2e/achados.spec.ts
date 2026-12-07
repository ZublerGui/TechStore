// Achados do /code-review (Fase 3): regressões que precisam ficar travadas.
import { test, expect, type Page } from '@playwright/test';

const COR = `(css) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillStyle = css; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3]]; }`;
async function semear(page: Page) {
  await page.addInitScript(([k, v]) => localStorage.setItem(k, v), ['techstore:cart:v1', JSON.stringify({ v: 1, itens: [{ id: 'amd-ryzen-5-5500', qtd: 1 }, { id: 'msi-pro-a620m-b-evo', qtd: 2 }] })] as [string, string]);
}

async function estadoDesabilitado(el: import('@playwright/test').Locator) {
  await el.hover({ force: true });
  return el.evaluate((e, corSrc) => {
    const cor = (0, eval)(corSrc) as (c: string) => number[];
    const cs = getComputedStyle(e);
    return {
      disabled: (e as HTMLButtonElement).disabled || e.getAttribute('aria-disabled') === 'true',
      estilo: cs.borderTopStyle, img: cs.backgroundImage, depois: getComputedStyle(e, '::after').content,
      sombra: cs.boxShadow, filtro: cs.backdropFilter || (cs as unknown as Record<string, string>)['webkitBackdropFilter'] || 'none',
      translate: cs.translate, fundo: cor(cs.backgroundColor),
    };
  }, COR);
}
function conferir(s: Awaited<ReturnType<typeof estadoDesabilitado>>, nome: string) {
  expect(s.disabled, `${nome} está desabilitado`).toBe(true);
  expect(s.estilo, `${nome}: borda tracejada (não outset do navegador)`).toBe('dashed');
  expect(s.img, `${nome}: sem background-image`).toBe('none');
  expect(s.depois, `${nome}: sem ::after`).toBe('none');
  expect(s.sombra, `${nome}: sem box-shadow`).toBe('none');
  expect(s.filtro, `${nome}: sem backdrop-filter`).toBe('none');
  expect(['none', '0px', '0px 0px'], `${nome}: não desloca no hover (translate=${s.translate})`).toContain(s.translate);
  expect(s.fundo[3], `${nome}: fundo é tinta translúcida, não ButtonFace (${s.fundo})`).toBeLessThan(255);
}

for (const w of [390, 1440]) {
  test(`"−" desabilitado do carrinho (qtd 1) tem o estado de vidro desabilitado — ${w}px`, async ({ page }) => {
    await semear(page);
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/carrinho');
    const btn = page.locator('.cart-qbtn:disabled').first();
    await expect(btn).toBeVisible();
    conferir(await estadoDesabilitado(btn), '"−" da página do carrinho');
  });

  test(`"−" desabilitado no drawer do carrinho — ${w}px`, async ({ page }) => {
    await semear(page);
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/processadores');
    await page.locator('[data-cart-open]').first().click();
    await expect(page.locator('cart-drawer dialog')).toBeVisible();
    const btn = page.locator('cart-drawer .cart-qbtn:disabled').first();
    await expect(btn).toBeVisible();
    conferir(await estadoDesabilitado(btn), '"−" do drawer');
  });
}

test('.btn--glass e .btn--ghost desabilitados (styleguide) usam o mesmo estado', async ({ page }) => {
  await page.goto('/styleguide');
  const alvos = page.locator('.btn--glass:disabled, .btn--ghost:disabled, .btn--glass[aria-disabled="true"], .btn--ghost[aria-disabled="true"]');
  const n = await alvos.count();
  expect(n, 'o styleguide mostra botões de vidro desabilitados (FIG. 04.1)').toBeGreaterThan(0);
  for (let i = 0; i < n; i++) conferir(await estadoDesabilitado(alvos.nth(i)), `botão desabilitado ${i + 1}`);
});

test.describe('home completa', () => {
  test.beforeEach(async ({ browserName }) => {
    test.skip(browserName !== 'chromium', 'Cenários de 3D atrasado/linhas usam o Chromium (WebGL de GPU no projeto chromium-gpu)');
  });

  for (const modo of ['atrasado 8 s', 'bloqueado'] as const) {
    test(`etiquetas do cap. 01 ficam visíveis quando o 3D está ${modo} (gpu.glb)`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.route('**/models/gpu.glb', async (r) => {
        if (modo === 'bloqueado') return r.abort();
        await new Promise((ok) => setTimeout(ok, 8000));
        return r.continue();
      });
      await page.setViewportSize({ width: 1366, height: 768 });
      await page.goto('/?motion=completo');
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1500);
      const y = await page.evaluate(() => { const s = document.querySelector('[data-capitulo="explosao"]') as HTMLElement; return s.getBoundingClientRect().top + scrollY + (s.classList.contains('is-palco') ? (s.offsetHeight - innerHeight) * 0.6 : 0); });
      await page.evaluate((yy) => scrollTo(0, yy), y);
      // a explosão é automática (2,6 s depois de entrar no capítulo)
      await page.waitForTimeout(3500);
      const palco = await page.locator('[data-capitulo="explosao"].is-palco').count();
      const et = page.locator('[data-capitulo="explosao"] li.etiqueta');
      expect(await et.count()).toBe(8);
      for (let i = 0; i < 8; i++) {
        if (!palco) await et.nth(i).scrollIntoViewIfNeeded();
        const e = await et.nth(i).evaluate((el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { op: parseFloat(cs.opacity), vis: cs.visibility, w: r.width, h: r.height, dentro: r.left >= 0 && r.right <= innerWidth && r.bottom > 0 && r.top < innerHeight }; });
        const ctx = `(palco=${palco}, 3D ${modo})`;
        expect(e.vis, `etiqueta ${i + 1} visibility ${ctx}`).toBe('visible');
        expect(e.op, `etiqueta ${i + 1} opacity ${ctx}`).toBeGreaterThan(0.9);
        expect(e.w * e.h, `etiqueta ${i + 1} tem área ${ctx}`).toBeGreaterThan(0);
        expect(e.dentro, `etiqueta ${i + 1} dentro da janela ${ctx}`).toBe(true);
      }
    });
  }

  test('janela de 808 px com mouse: linhas-guia da explosão completa não se cruzam', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 808, height: 800 });
    await page.goto('/?motion=completo');
    await page.waitForLoadState('networkidle');
    const y = await page.evaluate(() => { const s = document.querySelector('[data-capitulo="explosao"]') as HTMLElement; return s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * 0.92; });
    await page.evaluate((yy) => scrollTo(0, yy), y);
    await page.waitForTimeout(3800);
    const is3d = await page.locator('[data-capitulo="explosao"].is-3d').count();
    test.skip(!is3d, 'sem WebGL2 de GPU neste projeto: as linhas só existem com a stage 3D (cobre-se no chromium-gpu)');
    const segs = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-capitulo="explosao"] .etiqueta__linha')].map((l) => {
      const t = l.style.transform; l.style.transform = 'none';
      const r = l.getBoundingClientRect(); l.style.transform = t;
      const m = new DOMMatrix(getComputedStyle(l).transform);
      const x0 = r.left + m.e, y0 = r.top + r.height / 2 + m.f;
      return { x0, y0, x1: x0 + m.a, y1: y0 + m.b, vis: parseFloat(getComputedStyle(l.closest('.etiqueta')!).opacity) };
    }).filter((s) => s.vis > 0.5));
    expect(segs.length, 'as 8 linhas aparecem na explosão completa').toBe(8);
    const cruza = (a: typeof segs[0], b: typeof segs[0]) => {
      const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
      const d1 = o(a.x0, a.y0, a.x1, a.y1, b.x0, b.y0), d2 = o(a.x0, a.y0, a.x1, a.y1, b.x1, b.y1);
      const d3 = o(b.x0, b.y0, b.x1, b.y1, a.x0, a.y0), d4 = o(b.x0, b.y0, b.x1, b.y1, a.x1, a.y1);
      return d1 * d2 < 0 && d3 * d4 < 0;
    };
    const pares: string[] = [];
    for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) if (cruza(segs[i]!, segs[j]!)) pares.push(`${i + 1}x${j + 1}`);
    expect(pares, `linhas que se cruzam: ${pares.join(', ')}`).toEqual([]);
  });

  test('resize durante o carregamento da sequência do cap. 02: só um passo com is-atual', async ({ page }) => {
    test.setTimeout(90_000);
    await page.route('**/sequences/**', async (r) => { await new Promise((ok) => setTimeout(ok, 700)); await r.continue(); });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?motion=completo');
    const y = await page.evaluate(() => { const s = document.querySelector('[data-capitulo="montagem"]') as HTMLElement; return s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * 0.4; });
    await page.evaluate((yy) => scrollTo(0, yy), y);
    for (const [w, h] of [[1100, 800], [1440, 900], [900, 700], [1366, 768]] as const) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150); }
    for (let i = 0; i < 6; i++) {
      await page.mouse.wheel(0, 150);
      await page.waitForTimeout(400);
      const n = await page.locator('[data-capitulo="montagem"] .montagem__etapas li.is-atual').count();
      expect(n, `passos com is-atual após o passo ${i + 1} da rolagem`).toBeLessThanOrEqual(1);
    }
    await page.waitForTimeout(4000);
    expect(await page.locator('[data-capitulo="montagem"] .montagem__etapas li.is-atual').count(), 'depois de carregar').toBe(1);
  });
});
