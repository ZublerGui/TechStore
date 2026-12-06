// Varre todas as rotas do build (dist/) e aplica checagens genéricas: CSP, console, h1, meta, overflow.
import { test, expect } from '@playwright/test';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';

const BS = String.fromCharCode(92);
function walk(d: string): string[] {
  return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
}
const rotas = existsSync('dist')
  ? walk('dist').filter((f) => f.endsWith('.html') && !f.endsWith('404.html'))
      .map((f) => '/' + relative('dist', dirname(f)).replaceAll(BS, '/').replace(/^\.$/, ''))
      .sort()
  : [];
// Amostra: todas as rotas fixas e até 6 produtos por execução (QA_ALL=1 para todas).
const fixas = rotas.filter((r) => !r.startsWith('/produto/'));
const produtos = rotas.filter((r) => r.startsWith('/produto/'));
const amostra = [...fixas, ...(process.env.QA_ALL ? produtos : produtos.filter((_, i) => i % Math.max(1, Math.floor(produtos.length / 6)) === 0))];

for (const rota of amostra) {
  test(`rota ${rota}: sem erros, CSP ok, h1 único, meta description, sem overflow`, async ({ page }) => {
    test.setTimeout(60_000);
    const erros: string[] = [];
    page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
    page.on('pageerror', (e) => erros.push(String(e)));
    await page.addInitScript(() => {
      (window as any).__csp = [];
      document.addEventListener('securitypolicyviolation', (e) => (window as any).__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const res = await page.goto(rota);
    expect(res?.status()).toBe(200);
    await page.waitForLoadState('networkidle');
    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
    expect(await page.locator('meta[name="description"]').count(), 'meta description').toBeGreaterThan(0);
    expect(await page.evaluate(() => (window as any).__csp), 'violações de CSP').toEqual([]);
    expect(erros, erros.join('\n')).toEqual([]);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, 'overflow horizontal em 390px').toBeLessThanOrEqual(0);
    const semAlt = await page.locator('img:not([alt])').count();
    expect(semAlt, 'img sem alt').toBe(0);
  });
}

// Build sem CSS (risco relatado pelo motion): toda rota referencia CSS existente e renderiza com o fundo do token.
import { readFileSync } from 'node:fs';
test('dist: todo HTML referencia folhas de estilo que existem e não estão vazias', () => {
  const faltando: string[] = [];
  for (const f of walk('dist').filter((x) => x.endsWith('.html'))) {
    const html = readFileSync(f, 'utf8');
    const links = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => m[1]!);
    const inline = (html.match(/<style/g) ?? []).length;
    if (!links.length && !inline) faltando.push(`${f}: sem CSS`);
    for (const l of links) {
      const p = join('dist', l.split('?')[0]!);
      if (!existsSync(p) || statSync(p).size < 200) faltando.push(`${f}: ${l} ausente ou vazio`);
    }
  }
  expect(faltando, faltando.join('\n')).toEqual([]);
});

for (const rota of ['/', ...amostra.filter((r) => r !== '/'), '/nao-existe-xyz']) {
  test(`rota ${rota}: renderiza com estilo (fundo = --bg-0)`, async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto(rota);
    const r = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.backgroundColor = getComputedStyle(document.documentElement).getPropertyValue('--bg-0').trim();
      document.body.append(probe);
      const esperado = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { bg: getComputedStyle(document.body).backgroundColor, esperado, fonte: getComputedStyle(document.body).fontFamily };
    });
    expect(r.esperado, 'token --bg-0 definido').not.toBe('rgba(0, 0, 0, 0)');
    expect(r.bg).toBe(r.esperado);
  });
}
