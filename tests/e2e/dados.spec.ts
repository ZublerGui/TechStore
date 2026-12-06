// Regras de dados (seção 8) conferidas contra o HTML renderizado e contra src/content.
import { test, expect } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';

interface Preco { loja: string; precoPix: number | null; url: string | null; verificadoEm: string | null; disponibilidade: string }
interface Prod { slug: string; marca: string; modelo: string; specs: Record<string, unknown>; precos: Preco[] }
const produtos: Prod[] = readdirSync('src/content/produtos').filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(readFileSync(`src/content/produtos/${f}`, 'utf8')) as Prod[]);
const buildTime = new Date(statSync('dist/index.html').mtime);
const dd = (iso: string) => iso.split('-').reverse().join('/');
const dias = (iso: string) => Math.floor((buildTime.getTime() - new Date(iso + 'T12:00:00').getTime()) / 86_400_000);
const brl = (n: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n).replace(/\s/g, ' ');

// amostra: um produto de cada categoria + todos com preço antigo/nulo/esgotado
const cats = new Map<string, Prod>();
for (const p of produtos) if (!cats.has(String(p.specs.categoria))) cats.set(String(p.specs.categoria), p);
const interessantes = produtos.filter((p) => p.precos.some((x) => x.disponibilidade !== 'disponivel' && x.verificadoEm) || p.precos.some((x) => x.verificadoEm && dias(x.verificadoEm) > 7));
const amostra = [...new Set([...cats.values(), ...interessantes.slice(0, 8)])];

for (const p of amostra) {
  test(`preços de ${p.slug}: loja + link + data; null = "preço não encontrado"; selo > 7 dias`, async ({ page }) => {
    await page.goto(`/produto/${p.slug}`);
    const tabela = page.locator('table.pcmp__tabela tbody tr');
    await expect(tabela).toHaveCount(3);
    for (const pr of p.precos) {
      const linha = tabela.filter({ has: page.locator('.pcmp__loja', { hasText: new RegExp(`^${pr.loja}$`) }) });
      await expect(linha).toHaveCount(1);
      const txt = (await linha.innerText()).replace(/\s+/g, ' ');
      if (pr.precoPix === null) {
        expect(txt, `${pr.loja} sem preço`).toMatch(/preço não encontrado|indisponível|esgotado|pré-venda/i);
        expect(txt).not.toMatch(/R\$\s?0,00/);
      } else {
        expect(txt.replace(/\s/g, ''), `${pr.loja} valor`).toContain(brl(pr.precoPix).replace(/\s/g, ''));
        expect(txt, `${pr.loja} data`).toContain(dd(pr.verificadoEm!));
        const link = linha.locator(`a[href="${pr.url}"]`);
        await expect(link, `${pr.loja} link`).toHaveCount(1);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', /noopener/);
        const velho = dias(pr.verificadoEm!) > 7;
        if (velho) expect(txt, `${pr.loja} desatualizado (${dias(pr.verificadoEm!)} dias)`).toMatch(/desatualizado/i);
        else expect(txt, `${pr.loja} não deveria ter selo`).not.toMatch(/desatualizado/i);
      }
    }
    // nenhum R$ 0,00 em lugar algum e todo link de loja com noopener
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

test('cards de listagem: preço com loja e data; sem preço = "preço não encontrado"', async ({ page }) => {
  await page.goto('/placas-de-video');
  const cards = page.locator('[data-card]');
  const n = await cards.count();
  for (let i = 0; i < n; i++) {
    const t = (await cards.nth(i).innerText()).replace(/\s+/g, ' ');
    if (/R\$/.test(t)) {
      expect(t, `card ${i} loja`).toMatch(/KaBuM|Terabyte|Pichau/i);
      expect(t, `card ${i} data`).toMatch(/\d{2}\/\d{2}\/\d{4}/);
    } else expect(t, `card ${i}`).toMatch(/preço não encontrado/i);
  }
});

test('sem marcas proibidas no HTML (NVIDIA/GeForce/logo RTX da loja)', async ({ request }) => {
  for (const rota of ['/processadores', '/placas-de-video', '/carrinho', '/busca', '/sobre-os-precos']) {
    const html = await (await request.get(rota)).text();
    expect(html, rota).not.toMatch(/nvidia|geforce/i);
    expect(html.match(/<title>[^<]*<\/title>/)?.[0] ?? '', rota).not.toMatch(/rtx/i);
  }
});

for (const w of [390, 768, 1440]) {
  test(`listagem, produto, carrinho e busca em ${w}px: sem rolagem horizontal`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: w, height: 900 });
    for (const rota of ['/processadores', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/produto/asus-dual-rtx-5060-oc-8g', '/carrinho', '/busca?q=ryzen', '/404']) {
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
