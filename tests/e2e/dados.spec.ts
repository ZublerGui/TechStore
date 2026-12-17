// Regras de dados (seção 8, revisada em 17/12/2026: preço próprio por desempenho) conferidas contra o HTML
// renderizado e contra src/content.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';

interface Prod { slug: string; categoria: string; marca: string; modelo: string; specs: Record<string, unknown>; indice: number; preco: { pix: number; definidoEm: string } }
const produtos: Prod[] = readdirSync('src/content/produtos').filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(readFileSync(`src/content/produtos/${f}`, 'utf8')) as Prod[]);
const dd = (iso: string) => iso.split('-').reverse().join('/');
const brl = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n).replace(/\s/g, ' ');
const semEspaco = (t: string) => t.replace(/\s/g, '');
const LOJAS = /KaBuM|Terabyte|Pichau|meupc/i;

// amostra: o mais fraco e o mais forte de cada categoria
const amostra = [...new Set(produtos.map((p) => p.categoria))].flatMap((c) => {
  const l = produtos.filter((p) => p.categoria === c).sort((a, b) => a.indice - b.indice);
  return [l[0]!, l[l.length - 1]!];
});

for (const p of amostra) {
  test(`preço próprio de ${p.slug}: PIX, 10×, tabela, índice e vizinhos; nenhuma loja`, async ({ page }) => {
    await page.goto(`/produto/${p.slug}`);
    const compra = page.locator('.prod__compra');
    const t = (await compra.innerText()).replace(/\s+/g, ' ');
    expect(semEspaco(t), 'valor no PIX').toContain(semEspaco(brl(p.preco.pix)));
    expect(t).toMatch(/À vista no PIX/i);
    expect(t).toMatch(/em 10× de R\$\s?[\d.]+,\d{2} sem juros/);
    expect(t).toContain(`tabela TechStore de ${dd(p.preco.definidoEm)}`);
    // como chegamos neste preço: índice, fórmula e vizinhos coerentes (mais forte = mais caro)
    const bloco = page.locator('.ipreco');
    await expect(bloco).toContainText(String(p.indice).replace('.', ','));
    await expect(bloco).toContainText(/Fórmula de preço/);
    const linhas = await page.locator('.ipreco__tabela tbody tr').evaluateAll((trs) => trs.map((tr) => {
      const tds = tr.querySelectorAll('td');
      const num = (s: string) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
      return { indice: num(tds[1]?.textContent ?? ''), pix: num(tds[2]?.textContent ?? '') };
    }));
    expect(linhas.length).toBeGreaterThanOrEqual(2);
    for (let i = 1; i < linhas.length; i++) {
      expect(linhas[i]!.indice).toBeGreaterThan(linhas[i - 1]!.indice);
      expect(linhas[i]!.pix, 'vizinho mais forte custa mais').toBeGreaterThan(linhas[i - 1]!.pix);
    }
    const corpo = await page.locator('main').innerText();
    expect(corpo).not.toMatch(LOJAS);
    expect(corpo).not.toMatch(/desatualizado|preço consultado|menor preço/i);
    await expect(page.locator('body')).not.toContainText(/R\$\s?0,00\b/);
    for (const a of await page.locator('a[target="_blank"]').all()) await expect(a).toHaveAttribute('rel', /noopener/);
  });
}

test('compatibilidade com dado null nunca diz "compatível"', async ({ page }) => {
  const semDado = produtos.filter((p) => p.specs.tgpW === null && p.specs.categoria === 'placas-de-video').slice(0, 3);
  expect(semDado.length).toBeGreaterThan(0);
  for (const p of semDado) {
    await page.goto(`/produto/${p.slug}`);
    const corpo = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    // potência da fonte depende de tgpW: deve ser 0 compatíveis, 0 incompatíveis
    expect(corpo, p.slug).toMatch(/Potência da fonte · Fontes 0 compatíveis 0 incompatíveis \d+ não foi possível checar/i);
  }
});

test('cards de listagem: preço próprio no PIX e índice; ordem de preço segue o índice', async ({ page }) => {
  await page.goto('/placas-de-video');
  const cards = page.locator('[data-card]');
  const n = await cards.count();
  expect(n).toBe(produtos.filter((p) => p.categoria === 'placas-de-video').length);
  const dados: { indice: number; pix: number }[] = [];
  for (let i = 0; i < n; i++) {
    const t = (await cards.nth(i).innerText()).replace(/\s+/g, ' ');
    expect(t, `card ${i}`).toMatch(/À vista no PIX/i);
    expect(t, `card ${i}`).not.toMatch(LOJAS);
    const m = /Índice ([\d.,]+)/i.exec(t);
    expect(m, `card ${i} índice`).not.toBeNull();
    dados.push({ indice: Number(m![1]!.replace(',', '.')), pix: Number(await cards.nth(i).getAttribute('data-preco')) });
  }
  for (const a of dados) for (const b of dados) if (a.indice < b.indice) expect(a.pix, `${a.indice} < ${b.indice}`).toBeLessThan(b.pix);
});

// "GeForce RTX 4070" é dado de produto (GPU vendida por modelo de chip, decisão de 17/12/2026); a identidade da loja
// (título das páginas de categoria, cabeçalho, logo e rodapé) nunca usa NVIDIA, GeForce ou RTX.
test('sem marcas proibidas na identidade da loja (NVIDIA/GeForce/RTX)', async ({ page }) => {
  for (const rota of ['/', '/processadores', '/placas-de-video', '/carrinho', '/busca', '/sobre-os-precos']) {
    await page.goto(rota);
    expect(await page.title(), rota).not.toMatch(/nvidia|geforce|rtx/i);
    for (const sel of ['.site-header', '.site-footer', '.brand']) {
      const el = page.locator(sel).first();
      if (await el.count()) expect(await el.innerHTML(), `${rota} ${sel}`).not.toMatch(/nvidia|geforce|rtx/i);
    }
  }
});

for (const w of [390, 768, 1440]) {
  test(`listagem, produto, carrinho e busca em ${w}px: sem rolagem horizontal`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: 900 });
    for (const rota of ['/processadores', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/produto/nvidia-geforce-rtx-5060', '/carrinho', '/busca?q=ryzen', '/404', '/sobre-os-precos']) {
      await page.goto(rota);
      await page.waitForLoadState('networkidle');
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, `${rota} @${w}`).toBeLessThanOrEqual(0);
    }
  });
}

test('CLS das listagens e do produto (390 px, rede lenta, CPU 4x, sem cache)', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP só no Chromium');
  const out: string[] = [];
  for (const rota of ['/processadores', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/busca?q=ryzen', '/carrinho']) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.addInitScript(() => {
      (window as any).__cls = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) if (!e.hadRecentInput) (window as any).__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(rota, { waitUntil: 'load' });
    await page.mouse.wheel(0, 2500);
    await page.waitForTimeout(2000);
    const cls = await page.evaluate(() => (window as any).__cls as number);
    out.push(`${rota}: ${cls.toFixed(4)}`);
    await ctx.close();
    expect(cls, rota).toBeLessThanOrEqual(0.1);
  }
  console.log('CLS 390px:\n' + out.join('\n'));
});
