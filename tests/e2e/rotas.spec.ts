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
