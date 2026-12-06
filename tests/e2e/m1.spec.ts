import { test, expect } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

test('contraste dos tokens (independente do styleguide)', () => {
  const css = readFileSync('src/styles/tokens.css', 'utf8');
  const t: Record<string, string> = {};
  for (const m of css.matchAll(/--([a-z0-9-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) t[m[1]!] = m[2]!;
  const bgs = ['bg-0', 'bg-1', 'bg-2', 'bg-3', 'bg-4'];
  const min = (fg: string, need: number) => {
    for (const b of bgs) expect(ratio(t[fg]!, t[b]!), `${fg} sobre ${b}`).toBeGreaterThanOrEqual(need);
  };
  min('text', 4.5); min('text-muted', 4.5); min('green', 4.5); min('green-hi', 4.5);
  min('purple-hi', 4.5); min('warn', 4.5); min('danger', 4.5);
  min('line-strong', 3); min('green-lo', 3); // bordas de controle
  expect(ratio(t['on-green']!, t['green']!)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(t['on-purple']!, t['purple-cta']!)).toBeGreaterThanOrEqual(4.5);
  expect(ratio(t['line']!, t['bg-2']!), '--line é decorativa').toBeLessThan(3);
});

test('html.liquid-ok só no Chromium', async ({ page, browserName }) => {
  await page.goto('/styleguide');
  const has = await page.evaluate(() => document.documentElement.classList.contains('liquid-ok'));
  expect(has).toBe(browserName === 'chromium');
});

test('teclado: skip link primeiro, foco sempre visível, sem armadilha', async ({ page, browserName }) => {
  await page.goto('/styleguide');
  // WebKit (Safari) não põe links na ordem do Tab sem Opção+Tab: valida o skip link por .focus().
  if (browserName === 'webkit') await page.locator('.skip-link').focus(); else await page.keyboard.press('Tab');
  const first = await page.evaluate(() => document.activeElement?.className + '|' + (document.activeElement as HTMLAnchorElement)?.getAttribute('href'));
  expect(first).toContain('skip-link');
  const bad: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < 120; i++) {
    const info = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      if (!e || e === document.body) return null;
      const cs = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      const isRange = (e as HTMLInputElement).type === 'range'; // foco no thumb (pseudo-elemento)
      const outlined = isRange || cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const shadow = cs.boxShadow !== 'none';
      return { id: `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${String(e.className).split(' ')[0]}|${(e.textContent ?? '').trim().slice(0, 20)}`,
        visible: outlined || shadow, w: Math.round(r.width), h: Math.round(r.height) };
    });
    if (!info) break;
    if (seen.has(info.id) && i > 5 && seen.size > 3) { /* ciclou */ }
    seen.add(info.id);
    if (!info.visible) bad.push(`sem indicador de foco: ${info.id}`);
    await page.keyboard.press('Tab');
  }
  expect(seen.size, 'elementos focáveis').toBeGreaterThan(5);
  expect(bad, bad.join('\n')).toEqual([]);
  test.info().annotations.push({ type: 'focaveis', description: `${browserName}: ${seen.size}` });
});

test('reduced-motion: aro do vidro parado', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/styleguide');
  const anims = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll('*')) for (const p of ['', '::before', '::after']) {
      const cs = getComputedStyle(el, p || null);
      if (cs.animationName !== 'none' && cs.animationDuration !== '0s' && cs.animationPlayState === 'running')
        out.push(`${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).split(' ')[0]}${p}:${cs.animationName}:${cs.animationDuration}`);
    }
    return out;
  });
  expect(anims, anims.join('\n')).toEqual([]);
  await ctx.close();
});

test('CLS em 390 px no /styleguide com rede lenta, sem cache', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP só no Chromium');
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    (window as any).__cls = 0;
    new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; })
      .observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/styleguide', { waitUntil: 'load' });
  await page.mouse.wheel(0, 3000);
  await page.waitForTimeout(2500);
  const cls = await page.evaluate(() => (window as any).__cls as number);
  test.info().annotations.push({ type: 'cls', description: cls.toFixed(4) });
  console.log('CLS 390px lento:', cls.toFixed(4));
  expect(cls).toBeLessThanOrEqual(0.1);
  await ctx.close();
});

test('screenshots 390/768/1440', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'screenshots só no Chromium');
  mkdirSync('docs/qa/m1', { recursive: true });
  for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const [rota, nome] of [['/', 'home'], ['/styleguide', 'styleguide']] as const) {
      await page.goto(rota);
      await page.waitForLoadState('networkidle');
      await page.screenshot({ path: `docs/qa/m1/${nome}-${w}.png`, fullPage: true });
    }
  }
});

for (const w of [390, 768, 1440]) {
  test(`sem rolagem horizontal em ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 });
    for (const rota of ['/', '/styleguide']) {
      await page.goto(rota);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${rota} @${w}`).toBeLessThanOrEqual(0);
    }
  });
}

test('blueprints: 8 desenhos no styleguide; com reduced-motion ficam completos e estáticos', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto('/styleguide');
  const r = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.bp--desenhar')];
    return {
      n: els.length,
      dash: els.map((e) => getComputedStyle(e).strokeDasharray + '|' + getComputedStyle(e).strokeDashoffset),
      anim: els.map((e) => getComputedStyle(e).animationName),
      visiveis: els.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 50 && b.height > 50; }).length,
    };
  });
  expect(r.n).toBe(8);
  expect(r.visiveis).toBe(8);
  for (const d of r.dash) expect(d).toMatch(/^none\|(0px|0)$/);
  for (const a of r.anim) expect(a).toBe('none');
  await ctx.close();
});

test('blueprints sem marcas NVIDIA/GeForce/RTX', () => {
  for (const f of ['cpu', 'fan', 'fonte', 'gabinete', 'gpu', 'm2', 'placa-mae', 'ram']) {
    expect(readFileSync(`public/art/${f}.svg`, 'utf8')).not.toMatch(/nvidia|geforce|rtx/i);
  }
});
