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
    for (const rota of ['/processadores', '/placas-de-video', '/produto/amd-ryzen-5-5500', '/produto/asus-dual-rtx-5060-oc-8g', '/carrinho', '/busca?q=ryzen', '/404', '/sobre-os-precos']) {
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

// Selo "pode estar desatualizado" recalculado no cliente (data-verificado-em), sem rebuild.
test.describe('selo de desatualizado com relógio do navegador', () => {
  const rotas = ['/produto/amd-ryzen-5-5500', '/processadores'];
  const temSelo = (page: import('@playwright/test').Page) => page.locator('body').innerText().then((t) => /desatualizado/i.test(t));

  for (const rota of rotas) {
    test(`${rota}: com a data em 20/12/2026 o preço de 05/12 ganha o selo`, async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-20T12:00:00-03:00') });
      await page.goto(rota);
      await expect(page.locator('.price__selo[data-verificado-em]').first()).toBeAttached();
      await expect(page.locator('.price__selo[data-verificado-em]:visible').first(), 'selo apareceu sem rebuild').toBeVisible();
    });

    test(`${rota}: com a data em 06/12/2026 (1 dia depois) não há selo`, async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-06T12:00:00-03:00') });
      await page.goto(rota);
      const selos = page.locator('.price__selo[data-verificado-em]');
      await expect(selos.first()).toBeAttached();
      await page.waitForTimeout(500);
      const recentes = await selos.evaluateAll((els) => els.filter((e) => (Date.now() - new Date((e as HTMLElement).dataset.verificadoEm + 'T12:00:00').getTime()) / 86_400_000 <= 7)
        .map((e) => (e as HTMLElement).hidden || getComputedStyle(e).display === 'none'));
      expect(recentes.length, 'selos de preços recentes existem no DOM').toBeGreaterThan(0);
      expect(recentes.every(Boolean), 'todos os selos de preços recentes estão ocultos').toBe(true);
    });
  }


  // Selos montados por ilhas (busca, carrinho): classe .cart-selo, texto "pode estar desatualizado"
  test('busca ?q=fontes: relógio em 20/12 → todos os resultados de 05/12 com selo; em 06/12 só os antigos', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-20T12:00:00-03:00') });
    await page.goto('/busca?q=fontes');
    const itens = page.locator('.bsc__item');
    await expect(itens.first()).toBeVisible();
    const comPreco = await itens.filter({ hasText: /preço consultado em/ }).count();
    expect(comPreco).toBeGreaterThan(0);
    await expect(page.locator('.bsc__item .cart-selo')).toHaveCount(comPreco);

    const p2 = await page.context().newPage();
    await p2.clock.install({ time: new Date('2026-12-06T12:00:00-03:00') });
    await p2.goto('/busca?q=fontes');
    await expect(p2.locator('.bsc__item').first()).toBeVisible();
    const velhos = await p2.locator('.bsc__item').evaluateAll((els) => els.filter((e) => /\/10\/2026|\/11\/2026|\/09\/2026/.test(e.textContent ?? '') ).length);
    expect(await p2.locator('.bsc__item .cart-selo').count(), 'em 06/12 só datas > 7 dias').toBe(velhos);
    await p2.close();
  });

  test('carrinho: relógio em 20/12 → itens de 05/12 com selo; em 06/12 sem selo', async ({ page }) => {
    const ids = ['amd-ryzen-5-5500', 'msi-pro-a620m-b-evo'];
    const semear = (pg: import('@playwright/test').Page) => pg.addInitScript(([k, v]) => localStorage.setItem(k, v), ['techstore:cart:v1', JSON.stringify({ v: 1, itens: ids.map((id) => ({ id, qtd: 1 })) })] as [string, string]);
    await semear(page);
    await page.clock.install({ time: new Date('2026-12-20T12:00:00-03:00') });
    await page.goto('/carrinho');
    await expect(page.locator('cart-page table.cp-tabela')).toBeVisible();
    expect(await page.locator('cart-page .cart-selo').count(), 'selos em 20/12').toBeGreaterThan(0);

    const p2 = await page.context().newPage();
    await semear(p2);
    await p2.clock.install({ time: new Date('2026-12-06T12:00:00-03:00') });
    await p2.goto('/carrinho');
    await expect(p2.locator('cart-page table.cp-tabela')).toBeVisible();
    await expect(p2.locator('cart-page .cart-selo')).toHaveCount(0);
    await p2.close();
  });


  test('home, capítulo 04: relógio em 20/12 → todos os selos visíveis; em 06/12 só os de preço antigo', async ({ page }) => {
    const selos = (pg: import('@playwright/test').Page) => pg.locator('[data-capitulo="categorias"] .categoria__selo[data-verificado-em]');
    await page.clock.install({ time: new Date('2026-12-20T12:00:00-03:00') });
    await page.goto('/');
    const n = await selos(page).count();
    expect(n, 'selos no capítulo 04').toBeGreaterThan(0);
    const visiveis = await selos(page).evaluateAll((els) => els.filter((e) => !(e as HTMLElement).hidden && getComputedStyle(e).visibility !== 'hidden').length);
    expect(visiveis).toBe(n);

    const p2 = await page.context().newPage();
    await p2.clock.install({ time: new Date('2026-12-06T12:00:00-03:00') });
    await p2.goto('/');
    await p2.waitForTimeout(500);
    const errados = await selos(p2).evaluateAll((els) => els.filter((e) => {
      const velho = (Date.now() - new Date((e as HTMLElement).dataset.verificadoEm + 'T12:00:00').getTime()) / 86_400_000 > 7;
      const oculto = (e as HTMLElement).hidden || getComputedStyle(e).visibility === 'hidden';
      return velho === oculto;
    }).length);
    expect(errados, 'selo visível só quando > 7 dias').toBe(0);
    await p2.close();
  });

  test('o selo vem de dados antigos reais: 14/10 sempre tem selo, mesmo em 06/12', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-06T12:00:00-03:00') });
    // produto com preço de 2026-10-14 (cache antigo do catálogo)
    const antigo = produtos.find((p) => p.precos.some((x) => x.verificadoEm === '2026-10-14'));
    test.skip(!antigo, 'nenhum preço de 14/10 no catálogo');
    await page.goto(`/produto/${antigo!.slug}`);
    await expect.poll(() => temSelo(page)).toBe(true);
  });
});
