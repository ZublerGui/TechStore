import { test, expect } from '@playwright/test';

test('home carrega, pt-BR, sem erros de console/CSP', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  const res = await page.goto('/');
  expect(res?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page).toHaveTitle(/.+/);
  expect(errors, errors.join('\n')).toEqual([]);
});

test('sem atributo style= no HTML (CSP)', async ({ request }) => {
  const html = await (await request.get('/')).text();
  expect(html).not.toMatch(/<[a-z][^>]*\sstyle=/i);
});

for (const rota of ['/', '/processadores', '/produto/amd-ryzen-5-5500', '/styleguide']) {
  test(`ordem das @layer declarada primeiro em ${rota}`, async ({ page }) => {
    await page.goto(rota);
    const r = await page.evaluate(() => {
      const regra = document.styleSheets[0]?.cssRules[0] as CSSLayerStatementRule | undefined;
      const link = document.querySelector('.cat-nav__link');
      return {
        eLayer: typeof CSSLayerStatementRule !== 'undefined' && regra instanceof CSSLayerStatementRule,
        ordem: regra && 'nameList' in regra ? [...regra.nameList].join(',') : '',
        sublinhado: link ? getComputedStyle(link).textDecorationLine : 'sem-link',
      };
    });
    expect(r.eLayer, 'primeira regra é @layer').toBe(true);
    expect(r.ordem).toBe('reset,tokens,base,layout,components,utilities');
    expect(r.sublinhado).toBe('none');
  });
}

for (const rota of ['/', '/produto/amd-ryzen-5-5500', '/processadores']) {
  test(`fontes em ${rota}: --font-mono com reserva "TS Mono" e só 2 woff2 distintos`, async ({ page, browserName }) => {
    const woff: string[] = [];
    page.on('request', (r) => { if (/\.woff2?(\?|$)/.test(r.url())) woff.push(new URL(r.url()).pathname); });
    await page.goto(rota);
    await page.waitForLoadState('networkidle');
    const mono = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-mono').trim());
    expect(mono.startsWith('"TS Mono"'), mono).toBe(true);
    expect(mono).toContain('TS Mono Reserva');
    expect(new Set(woff).size, woff.join(', ')).toBeLessThanOrEqual(2);
    // sem download duplicado do mesmo arquivo (no WebKit o preload da Anybody é baixado 2x: achado aberto)
    if (browserName !== 'webkit') expect(woff.length, woff.join(', ')).toBe(new Set(woff).size);
    else test.info().annotations.push({ type: 'webkit-woff2', description: `${woff.length} requests para ${new Set(woff).size} arquivos` });
  });
}
