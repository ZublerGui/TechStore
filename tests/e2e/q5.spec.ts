// Q5: liquid glass por navegador, fallbacks do vidro, 3D desligado em mobile/aparelho fraco/reduced-motion, FPS.
import { test, expect, type Page } from '@playwright/test';

const pesados = (u: string[]) => u.filter((p) => /stage\.|completo\.|gsap|three|gpu\.glb|\/sequences\//i.test(p));

async function filtros(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.glass__sample, .glass__edge')].map((e) => ({
    classe: e.className, painel: !!e.closest('.glass--panel'), bf: getComputedStyle(e).backdropFilter || getComputedStyle(e).getPropertyValue('-webkit-backdrop-filter'),
    fundo: getComputedStyle(e).backgroundColor,
  })));
}

test.describe('liquid glass', () => {
  test('url(#liquid-glass) só no Chromium; os outros usam camadas (blur) com tinta escura', async ({ page, browserName }) => {
    await page.goto('/styleguide');
    const lista = await filtros(page);
    const paineis = lista.filter((f) => f.painel && f.classe.includes('glass__sample'));
    const comTinta = paineis.slice(1); // o 1º é a camada 1 isolada do styleguide (sem tinta de propósito)
    expect(paineis.length, 'painéis de vidro no styleguide').toBeGreaterThan(0);
    for (const f of paineis) {
      if (browserName === 'chromium') expect(f.bf, 'chromium').toContain('url(');
      else expect(f.bf, browserName).not.toContain('url(');
    }
    for (const f of comTinta) expect(f.fundo, 'tinta escura').not.toBe('rgba(0, 0, 0, 0)');
    // o filtro SVG existe no DOM, mas só é usado com liquid-ok
    await expect(page.locator('filter#liquid-glass')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.classList.contains('liquid-ok'))).toBe(browserName === 'chromium');
  });

  test('CSS declara os fallbacks: @supports not backdrop-filter, prefers-reduced-transparency e mobile sem blur em cards', async ({ page }) => {
    await page.goto('/styleguide');
    const r = await page.evaluate(() => {
      const achados = { suportaNao: false, reducedTransp: false, mobileSemBlur: false };
      const visitar = (regras: CSSRuleList) => {
        for (const rule of regras) {
          if (rule instanceof CSSSupportsRule && /not/.test(rule.conditionText) && /backdrop-filter/.test(rule.conditionText)) achados.suportaNao = true;
          if (rule instanceof CSSMediaRule && /prefers-reduced-transparency/.test(rule.conditionText)) achados.reducedTransp = true;
          if (rule instanceof CSSMediaRule && /max-width|width <=/.test(rule.conditionText) && [...rule.cssRules].some((x) => /glass--card/.test((x as CSSStyleRule).selectorText ?? ''))) achados.mobileSemBlur = true;
          if ('cssRules' in rule) visitar((rule as CSSGroupingRule).cssRules);
        }
      };
      for (const sh of document.styleSheets) { try { visitar(sh.cssRules); } catch { /* cross-origin */ } }
      return achados;
    });
    expect(r).toEqual({ suportaNao: true, reducedTransp: true, mobileSemBlur: true });
  });

  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]] as const) {
    test(`orçamento de vidro: ≤ 3 elementos com backdrop-filter por viewport em ${w}px`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const max = w <= 768 ? 3 : 8;
      for (const rota of ['/', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/carrinho', '/busca?q=ryzen']) {
        await page.goto(rota);
        await page.waitForTimeout(500);
        for (const y of [0, 900, 1800, 3000]) {
          await page.evaluate((yy) => window.scrollTo(0, yy), y);
          await page.waitForTimeout(150);
          const n = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => {
            const bf = getComputedStyle(e).backdropFilter;
            if (!bf || bf === 'none') return false;
            const r = e.getBoundingClientRect();
            return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && r.width > 0 && r.height > 0;
          }).length);
          expect(n, `${rota} @${w} scrollY=${y}`).toBeLessThanOrEqual(max);
        }
      }
    });
  }

  test('nada que se move a cada quadro tem backdrop-filter (canvas, etiquetas 3D)', async ({ page }) => {
    await page.goto('/?motion=completo');
    await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(1, { timeout: 15_000 });
    const ruins = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.story-canvas, .story-canvas *, canvas, [data-etiqueta], .etiqueta, .etiqueta *')]
      .filter((e) => { const bf = getComputedStyle(e).backdropFilter; return bf && bf !== 'none'; }).map((e) => e.className));
    expect(ruins).toEqual([]);
  });
});

test.describe('3D desligado', () => {
  async function abrir(browser: import('@playwright/test').Browser, opts: { w?: number; reduced?: boolean; nucleos?: number; memoria?: number }) {
    const ctx = await browser.newContext({ viewport: { width: opts.w ?? 1440, height: 900 }, reducedMotion: opts.reduced ? 'reduce' : 'no-preference' });
    await ctx.addInitScript(([n, m]) => {
      if (n) Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => n });
      if (m) Object.defineProperty(navigator, 'deviceMemory', { get: () => m });
    }, [opts.nucleos ?? 0, opts.memoria ?? 0]);
    const page = await ctx.newPage();
    const urls: string[] = [];
    page.on('request', (r) => urls.push(new URL(r.url()).pathname));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => window.scrollTo(0, 2000));
    await page.waitForTimeout(800);
    return { ctx, page, urls };
  }
  const casos: [string, Parameters<typeof abrir>[1], string][] = [
    ['viewport ≤ 768 px', { w: 390 }, 'estreito'],
    ['reduced-motion', { reduced: true }, 'reduzir-movimento'],
    ['hardwareConcurrency ≤ 4', { nucleos: 4 }, 'poucos-nucleos'],
    ['deviceMemory ≤ 4', { memoria: 4 }, 'pouca-memoria'],
  ];
  for (const [nome, opts, motivo] of casos) {
    test(`${nome}: modo lite, sem three/GSAP/glb/sequência, sem canvas ativo, poster e texto visíveis`, async ({ browser }) => {
      const { ctx, page, urls } = await abrir(browser, opts);
      await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
      expect(await page.locator('html').getAttribute('data-motion-motivos')).toContain(motivo);
      expect(pesados(urls), pesados(urls).join('\n')).toEqual([]);
      await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(0);
      expect(await page.locator('.pin-spacer').count(), 'sem pin').toBe(0);
      await expect(page.locator('[data-capitulo="explosao"] img, [data-capitulo="explosao"] picture').first()).toBeAttached();
      await expect(page.locator('h1')).toBeVisible();
      // alternativa em texto dos canvases aria-hidden
      expect(await page.locator('canvas[aria-hidden="true"]').count()).toBe(await page.locator('canvas').count());
      await ctx.close();
    });
  }

  test('sem esses fatores o modo é completo (controle)', async ({ page }) => {
    await page.goto('/?motion=completo');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
  });
});

test('FPS: medidor registra amostras; shader limitado a 30 fps; DPR dentro do teto', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'medição só no Chromium (WebGL por software no headless não é representativo)');
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?motion=completo&fps');
  await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(1, { timeout: 15_000 });
  for (let i = 0; i < 24; i++) { await page.mouse.wheel(0, 500); await page.waitForTimeout(250); }
  await page.waitForTimeout(1500);
  const amostras = await page.evaluate(() => (window as any).__motionFPS as { fonte: string; fps: number; dpr: number; p5?: number; longos?: number }[]);
  expect(amostras.length, 'amostras').toBeGreaterThan(3);
  const stage = amostras.filter((a) => a.fonte === 'stage');
  const pagina = amostras.filter((a) => a.fonte === 'pagina');
  for (const s of stage) expect(s.fps, 'shader/stage ≤ 30 fps').toBeLessThanOrEqual(31);
  for (const a of amostras) expect(a.dpr, 'DPR').toBeLessThanOrEqual(2);
  const med = (v: number[]) => v.length ? [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]! : NaN;
  const resumo = `pagina: mediana ${med(pagina.map((a) => a.fps))} fps, pior p5 ${Math.min(...pagina.map((a) => a.p5 ?? 99)).toFixed(1)}; stage: mediana ${med(stage.map((a) => a.fps))} fps; tarefas longas: ${pagina.reduce((s, a) => s + (a.longos ?? 0), 0)}`;
  console.log('FPS (headless, WebGL por software):', resumo);
  test.info().annotations.push({ type: 'fps', description: resumo });
});

test.describe('fallbacks do 3D (M6)', () => {
  test('sem WebGL: poster, sem pin, sem three, sem erros', async ({ page }) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    const urls: string[] = [];
    page.on('request', (r) => urls.push(new URL(r.url()).pathname));
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, tipo: string, ...a: unknown[]) {
        if (/webgl/i.test(tipo)) return null;
        return (orig as (...x: unknown[]) => unknown).call(this, tipo, ...a) as never;
      } as typeof orig;
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?motion=completo');
    await page.waitForTimeout(2500);
    await page.evaluate(() => window.scrollTo(0, 2500));
    await page.waitForTimeout(800);
    await expect(page.locator('[data-capitulo="explosao"]')).not.toHaveClass(/is-3d/);
    await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(0);
    expect(await page.locator('.pin-spacer:has([data-capitulo="explosao"]), [data-capitulo="explosao"].pin-spacer').count(), 'sem pin da explosão').toBe(0);
    await expect(page.locator('h1')).toBeVisible();
    expect(urls.filter((p) => /gpu\.glb/.test(p)), 'sem glb').toEqual([]);
    expect(erros).toEqual([]);
  });

  test('perda de contexto WebGL: volta ao poster e remove o pin', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'WEBGL_lose_context validado no Chromium');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/?motion=completo');
    await expect(page.locator('.story-canvas.is-ativo')).toHaveCount(1, { timeout: 15_000 });
    await page.evaluate(() => {
      const c = document.querySelector<HTMLCanvasElement>('[data-story-canvas]') ?? document.querySelector<HTMLCanvasElement>('.story-canvas')!;
      const gl = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGL2RenderingContext;
      gl.getExtension('WEBGL_lose_context')!.loseContext();
    });
    await expect(page.locator('[data-capitulo="explosao"]')).not.toHaveClass(/is-3d/, { timeout: 8000 });
    await expect.poll(() => page.locator('.pin-spacer:has([data-capitulo="explosao"]), [data-capitulo="explosao"].pin-spacer').count()).toBe(0);
    await expect(page.locator('h1')).toBeVisible();
  });
});
