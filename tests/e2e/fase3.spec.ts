// Fase 3: janelas de desktop comuns (modo completo + pin), resize, saltos de scroll e botões de vidro.
import { test, expect, type Page } from '@playwright/test';

const JANELAS = [[1024, 700], [1280, 720], [1366, 768], [1600, 900]] as const;

/** WebGL2 utilizável sem "major performance caveat" (mesma condição do motion). Sem isso o 3D não entra por desenho. */
const temGL = (page: Page) => page.evaluate(() => {
  try { const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); if (!g) return false; const e = g.getExtension('WEBGL_debug_renderer_info'); const r = e ? String(g.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; return !/swiftshader|llvmpipe|software/i.test(r); } catch { return false; }
});
const pins = (page: Page) => page.locator('section[data-pin="sticky"]').count();
const modo = (page: Page) => page.locator('html').getAttribute('data-motion');

for (const [w, h] of JANELAS) {
  test(`janela ${w}x${h}: modo completo e pin ativo (detecção natural)`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
    expect(await pins(page), 'palcos sticky (montagem sempre; explosão com WebGL)').toBeGreaterThanOrEqual(1);
    if (await temGL(page)) {
      await expect(page.locator('[data-capitulo="explosao"]')).toHaveClass(/is-3d/, { timeout: 15_000 });
      expect(await pins(page), 'explosão + montagem').toBeGreaterThanOrEqual(2);
    } else test.info().annotations.push({ type: 'sem-gl', description: 'WebGL2 sem caveat indisponível aqui: só o pin da montagem foi verificado' });
  });
}

test('resize 1920x1080 → 1280x720 → 1920x1080 mantém modo completo e pins', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
  const gl = await temGL(page);
  if (gl) await expect(page.locator('[data-capitulo="explosao"]')).toHaveClass(/is-3d/, { timeout: 15_000 });
  const antes = await pins(page);
  expect(antes).toBeGreaterThanOrEqual(1);
  for (const [w, h] of [[1280, 720], [1920, 1080], [1366, 768], [1280, 720]] as const) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(700);
    expect(await modo(page), `modo em ${w}x${h}`).toBe('completo');
    expect(await pins(page), `pins em ${w}x${h}`).toBe(antes);
    if (gl) await expect(page.locator('[data-capitulo="explosao"]')).toHaveClass(/is-3d/);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `overflow em ${w}x${h}`).toBeLessThanOrEqual(0);
  }
});

test('scroll com a roda em passos fixos: sem saltos e sem deslocamento de layout ao soltar pins', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.addInitScript(() => {
    const w = window as unknown as { __shifts: number; __maxDelta: number; __ultimo: number; __altura: number[] };
    w.__shifts = 0; w.__maxDelta = 0; w.__ultimo = 0; w.__altura = [];
    new PerformanceObserver((l) => { for (const e of l.getEntries() as unknown as { value: number }[]) w.__shifts += e.value; }).observe({ type: 'layout-shift', buffered: true });
    const tick = () => { const y = scrollY; w.__maxDelta = Math.max(w.__maxDelta, Math.abs(y - w.__ultimo)); w.__ultimo = y; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setInterval(() => w.__altura.push(document.documentElement.scrollHeight), 250);
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500);
  const PASSO = 120;
  const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const passos = Math.ceil(total / PASSO) + 5;
  const w0 = await page.evaluate(() => { (window as any).__maxDelta = 0; return 0; });
  void w0;
  for (let i = 0; i < passos; i++) { await page.mouse.wheel(0, PASSO); await page.waitForTimeout(40); }
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => { const w = window as any; return { maxDelta: w.__maxDelta as number, shifts: w.__shifts as number, alturas: new Set<number>(w.__altura.map((x: number) => Math.round(x / 4))).size, y: scrollY as number }; });
  const resumo = `passo ${PASSO}px · maior Δ scrollY entre frames: ${r.maxDelta.toFixed(0)}px · CLS durante o scroll: ${r.shifts.toFixed(4)} · alturas distintas do documento: ${r.alturas}`;
  console.log('SCROLL:', resumo);
  test.info().annotations.push({ type: 'scroll', description: resumo });
  expect(r.y, 'chegou ao fim da página').toBeGreaterThan(total * 0.9);
  // O pin estende o documento (palco sticky); um pulo grande indica release descontrolado.
  expect(r.maxDelta, 'maior Δ entre frames').toBeLessThanOrEqual(PASSO * 3);
  expect(r.shifts, 'CLS durante o scroll').toBeLessThanOrEqual(0.1);
});

test.describe('botões de vidro', () => {
  const SEL = '.btn--vidro, .btn--glass, .btn--ghost, .vidro-ctl, [data-vidro], .glass .btn, .glass a.btn, .glass button';

  test('contraste do texto ≥ 4,5:1 contra o pior fundo, foco visível e sem blur CSS no botão', async ({ page }) => {
    for (const rota of ['/', '/styleguide']) {
      await page.goto(rota);
      const achados = await page.evaluate((sel) => {
        const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
        // normaliza qualquer sintaxe (rgb, oklch, color-mix) lendo o pixel; 1px sobre fundo transparente preserva o alfa
        const parse = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 }; };
        const lum = ({ r, g, b }: { r: number; g: number; b: number }) => { const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const razao = (a: ReturnType<typeof parse>, b: ReturnType<typeof parse>) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
        const sobre = (fg: ReturnType<typeof parse>, bg: { r: number; g: number; b: number }) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
        const out: { id: string; razaoPreto: number; razaoBranco: number; blur: string; foco: boolean }[] = [];
        for (const el of document.querySelectorAll<HTMLElement>(sel)) {
          const r = el.getBoundingClientRect(); if (!r.width || getComputedStyle(el).visibility === 'hidden') continue;
          const cs = getComputedStyle(el);
          const fundo = parse(cs.backgroundColor);
          const texto = parse(cs.color);
          // pior caso: fundo translúcido sobre preto (--bg-0) e sobre branco (fundo imprevisto atrás do vidro)
          const nPreto = razao(sobre(texto, sobre(fundo, { r: 5, g: 6, b: 7 })), sobre(fundo, { r: 5, g: 6, b: 7 }));
          const nBranco = razao(sobre(texto, sobre(fundo, { r: 255, g: 255, b: 255 })), sobre(fundo, { r: 255, g: 255, b: 255 }));
          const blurRepouso = cs.backdropFilter || 'none'; // antes do foco: a refração é só em hover/foco, por desenho
          const desabilitado = (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true';
          el.focus({ focusVisible: true } as FocusOptions);
          const f = getComputedStyle(el);
          out.push({ id: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} "${(el.textContent ?? '').trim().slice(0, 18)}"`, razaoPreto: nPreto, razaoBranco: nBranco, blur: blurRepouso, foco: desabilitado || (f.outlineStyle !== 'none' && parseFloat(f.outlineWidth) > 0) || f.boxShadow !== 'none' });
          const blurFoco = /blur\(/.test(f.backdropFilter || '');
          el.blur();
          if (blurFoco) out[out.length - 1]!.blur = 'blur-no-foco';
        }
        return out;
      }, SEL);
      test.info().annotations.push({ type: `vidro ${rota}`, description: `${achados.length} botões` });
      for (const a of achados) {
        expect(a.razaoPreto, `contraste sobre preto: ${a.id}`).toBeGreaterThanOrEqual(4.5);
        expect(a.blur, `botão sem blur CSS: ${a.id}`).toBe('none');
        expect(a.foco, `foco visível: ${a.id}`).toBe(true);
      }
    }
  });

  for (const [w, h] of [[390, 844], [768, 1024]] as const) {
    test(`mobile ${w}px: ≤ 3 backdrop-filter por viewport depois da mudança dos botões`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      for (const rota of ['/', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/carrinho', '/styleguide']) {
        await page.goto(rota);
        for (const y of [0, 700, 1500, 2500]) {
          await page.evaluate((yy) => scrollTo(0, yy), y);
          await page.waitForTimeout(120);
          const n = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('body *')].filter((e) => {
            const bf = getComputedStyle(e).backdropFilter; if (!bf || bf === 'none') return false;
            const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0 && r.height > 0;
          }).length);
          expect(n, `${rota} @${w} y=${y}`).toBeLessThanOrEqual(3);
        }
      }
    });
  }

  const CTL = '.btn--glass, .btn--ghost, .vidro-ctl';

  test('390 px: botões e controles de vidro sem backdrop-filter, aro parado em repouso', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    for (const rota of ['/styleguide', '/', '/produto/amd-ryzen-5-5500', '/processadores']) {
      await page.goto(rota);
      const r = await page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].map((e) => ({ id: `${e.tagName.toLowerCase()}.${String(e.className).split(' ').slice(0, 2).join('.')}`, bf: getComputedStyle(e).backdropFilter || 'none' })), CTL);
      for (const x of r) expect(x.bf, `${rota} ${x.id}`).toBe('none');
    }
  });

  test('repouso: sem animação no aro e sem refração; hover (Chromium, 1440) refrata só o controle sob o mouse', async ({ page, browserName }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/styleguide');
    const repouso = await page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => e.getBoundingClientRect().width > 0).map((e) => {
      const cs = getComputedStyle(e); const b = getComputedStyle(e, '::before'); const a = getComputedStyle(e, '::after');
      const rodando = (x: CSSStyleDeclaration) => x.animationName !== 'none' && x.animationPlayState === 'running';
      return { id: `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`, bf: cs.backdropFilter || 'none', anim: cs.animationName, animBefore: rodando(b) ? b.animationName : 'none', animAfter: rodando(a) ? a.animationName : 'none', rodando: 'paused' };
    }), CTL);
    expect(repouso.length).toBeGreaterThan(0);
    for (const x of repouso) {
      expect(x.bf, `repouso sem refração: ${x.id}`).toBe('none');
      expect(x.anim, `sem animação no controle: ${x.id}`).toBe('none');
      expect(x.animBefore, `aro (::before) parado em repouso: ${x.id}`).toBe('none');
      expect(x.animAfter, `aro (::after) parado em repouso: ${x.id}`).toBe('none');
    }
    const alvo = page.locator('.btn--glass').first();
    await alvo.scrollIntoViewIfNeeded();
    await alvo.hover();
    await page.waitForTimeout(300);
    const emHover = await page.evaluate((sel) => [...document.querySelectorAll<HTMLElement>(sel)].filter((e) => (getComputedStyle(e).backdropFilter || 'none').includes('url(')).length, CTL);
    if (browserName === 'chromium') expect(emHover, 'só o controle sob o mouse refrata').toBe(1);
    else expect(emHover, `${browserName} não refrata`).toBe(0);
  });
});

// Regra de modo (decisão do usuário): lite = (≤ 768 px com pointer coarse/hover none) OU (≤ 599 px), além de ≤ 4 núcleos,
// ≤ 4 GB e reduced-motion. Desktop com mouse anima a partir de 600 px.
test.describe('regra de modo lite por largura e ponteiro', () => {
  const casos: [string, number, number, 'completo' | 'lite'][] = [
    ['390 com mouse', 390, 844, 'lite'],
    ['500 com mouse', 500, 800, 'lite'],
    ['599 com mouse', 599, 800, 'lite'],
    ['600 com mouse', 600, 800, 'completo'],
    ['650 com mouse', 650, 800, 'completo'],
    ['768 com mouse', 768, 1024, 'completo'],
    ['1024 com mouse', 1024, 768, 'completo'],
  ];
  for (const [nome, w, h, esperado] of casos) {
    test(`${nome}: modo ${esperado}`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      await page.goto('/');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveAttribute('data-motion', esperado);
      const motivos = (await page.locator('html').getAttribute('data-motion-motivos')) ?? '';
      if (esperado === 'lite') expect(motivos).toContain('estreito');
      else expect(motivos).not.toContain('estreito');
      const pinsN = await page.locator('section[data-pin="sticky"]').count();
      if (esperado === 'lite') expect(pinsN, 'lite sem pin').toBe(0);
      else expect(pinsN, 'completo com pin').toBeGreaterThanOrEqual(1);
    });
  }

  test('768 com toque (tablet emulado): continua lite', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 768, height: 1024 }, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'lite');
    expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches || matchMedia('(hover: none)').matches)).toBe(true);
    expect(await page.locator('section[data-pin="sticky"]').count()).toBe(0);
    await ctx.close();
  });

  test('resize 1280 → 650 → 500 → 1280 troca de modo sem recarregar', async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => { (window as unknown as { __marca: number }).__marca = Math.random(); });
    const marca = await page.evaluate(() => (window as unknown as { __marca: number }).__marca);
    const passos: [number, string][] = [[650, 'completo'], [500, 'lite'], [1280, 'completo']];
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
    for (const [w, esperado] of passos) {
      await page.setViewportSize({ width: w, height: 800 });
      await expect(page.locator('html'), `modo em ${w}px`).toHaveAttribute('data-motion', esperado, { timeout: 8000 });
      await page.waitForTimeout(400);
      const pinsN = await page.locator('section[data-pin="sticky"]').count();
      if (esperado === 'lite') expect(pinsN, `sem pin em ${w}px`).toBe(0);
      else expect(pinsN, `com pin em ${w}px`).toBeGreaterThanOrEqual(1);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `overflow em ${w}px`).toBeLessThanOrEqual(0);
    }
    // sem recarregar: a marca em memória sobrevive
    expect(await page.evaluate(() => (window as unknown as { __marca: number }).__marca)).toBe(marca);
  });
});

test('header: controles de vidro sem borda em repouso; borda 1 px opaca e ≥ 3:1 nos demais controles', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const hdr = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.site-header .vidro-ctl')].filter((e) => e.getBoundingClientRect().width > 0)
    .map((e) => ({ id: String(e.className).split(' ')[0] + ' ' + (e.textContent ?? '').trim().slice(0, 12), borda: getComputedStyle(e).borderTopColor, larg: getComputedStyle(e).borderTopWidth })));
  for (const x of hdr) expect(x.borda === 'rgba(0, 0, 0, 0)' || x.larg === '0px', `header sem borda em repouso: ${x.id} (${x.borda} ${x.larg})`).toBe(true);
  await page.goto('/styleguide');
  const demais = await page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const px = (c: string) => { ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; return { r: d[0]!, g: d[1]!, b: d[2]!, a: d[3]! / 255 }; };
    const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (c: { r: number; g: number; b: number }) => 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
    return [...document.querySelectorAll<HTMLElement>('.btn--glass, .vidro-ctl')].filter((e) => !e.closest('.site-header') && e.getBoundingClientRect().width > 0).map((e) => {
      const cs = getComputedStyle(e); const c = px(cs.borderTopColor);
      return { id: String(e.className).split(' ')[0], larg: cs.borderTopWidth, a: c.a, razao: (lum(c) + 0.05) / (lum({ r: 5, g: 6, b: 7 }) + 0.05) };
    });
  });
  expect(demais.length).toBeGreaterThan(0);
  for (const x of demais) {
    expect(x.larg, `espessura ${x.id}`).toBe('1px');
    expect(x.a, `borda opaca ${x.id}`).toBe(1);
    expect(x.razao, `borda ≥ 3:1 sobre bg-0 ${x.id}`).toBeGreaterThanOrEqual(3);
  }
});

test('pin sticky de verdade: o palco fica travado no topo durante o percurso e a seção solta no fim', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
  const secoes = await page.locator('section[data-pin="sticky"]').count();
  expect(secoes).toBeGreaterThanOrEqual(1);
  for (let i = 0; i < secoes; i++) {
    const info = await page.evaluate((idx) => {
      const sec = document.querySelectorAll<HTMLElement>('section[data-pin="sticky"]')[idx]!;
      const sticky = [...sec.querySelectorAll<HTMLElement>('*')].find((e) => getComputedStyle(e).position === 'sticky');
      if (!sticky) return null;
      const top = parseFloat(getComputedStyle(sticky).top) || 0;
      return { y0: sec.getBoundingClientRect().top + scrollY, h: sec.offsetHeight, top, id: sec.dataset.capitulo ?? String(idx) };
    }, i);
    expect(info, `seção ${i} tem um filho position: sticky`).not.toBeNull();
    expect(info!.h, `seção ${info!.id} é mais alta que a viewport (há percurso)`).toBeGreaterThan(768 * 1.5);
    for (const f of [0.15, 0.5, 0.85]) {
      const alvo = info!.y0 + (info!.h - 768) * f;
      await page.evaluate((y) => scrollTo(0, y), alvo);
      await page.waitForTimeout(250);
      const topo = await page.evaluate((idx) => {
        const sec = document.querySelectorAll<HTMLElement>('section[data-pin="sticky"]')[idx]!;
        const sticky = [...sec.querySelectorAll<HTMLElement>('*')].find((e) => getComputedStyle(e).position === 'sticky')!;
        return sticky.getBoundingClientRect().top;
      }, i);
      expect(Math.abs(topo - info!.top), `${info!.id}: palco travado em ${Math.round(f * 100)}% do percurso (top=${topo.toFixed(1)}, esperado ${info!.top})`).toBeLessThanOrEqual(2);
    }
    // depois do fim da seção, o palco acompanha a rolagem (solta)
    await page.evaluate((y) => scrollTo(0, y), info!.y0 + info!.h + 200);
    await page.waitForTimeout(250);
    const solto = await page.evaluate((idx) => {
      const sec = document.querySelectorAll<HTMLElement>('section[data-pin="sticky"]')[idx]!;
      return sec.getBoundingClientRect().bottom < 0;
    }, i);
    expect(solto, `${info!.id}: a seção terminou e saiu da tela`).toBe(true);
  }
});

test('legenda FIG. 01 mantém margem das bordas de 600 a 1440 px (modo completo)', async ({ page }) => {
  for (const w of [600, 650, 768, 1024, 1440]) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'completo');
    const r = await page.evaluate(() => { const e = document.querySelector('.explosao__legenda'); if (!e) return null; const b = e.getBoundingClientRect(); return { l: b.left, r: innerWidth - b.right }; });
    expect(r, `legenda existe em ${w}`).not.toBeNull();
    expect(r!.l, `margem esquerda em ${w}`).toBeGreaterThanOrEqual(16);
    expect(r!.r, `margem direita em ${w}`).toBeGreaterThanOrEqual(16);
  }
});
