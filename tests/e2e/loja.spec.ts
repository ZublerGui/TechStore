// Q4: home → categoria → filtro → produto → carrinho, e a busca.
import { test, expect, type Page } from '@playwright/test';

const CART_KEY = 'techstore:cart:v1';
const cartLS = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), CART_KEY);
const BRL = /R\$\s?\d{1,3}(\.\d{3})*,\d{2}/;

test.describe('fluxo de compra', () => {
  test('home leva às 8 categorias, na ordem do briefing', async ({ page }) => {
    await page.goto('/');
    const ordem = ['processadores', 'placas-mae', 'memoria-ram', 'placas-de-video', 'armazenamento', 'fontes', 'coolers', 'gabinetes'];
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href')!.replace(/\/$/, '')));
    const cats = [...new Set(hrefs.filter((h) => ordem.includes(h.slice(1))))].map((h) => h.slice(1));
    expect(cats).toEqual(ordem);
    await page.locator('a[href="/processadores"]:visible').first().click();
    await expect(page).toHaveURL(/\/processadores\/?$/);
  });

  test('home → categoria → filtro (URL) → produto → carrinho → reload', async ({ page }) => {
    await page.goto('/processadores');
    await expect(page).toHaveURL(/\/processadores\/?$/);
    await expect(page.locator('h1')).toBeVisible();
    const total = await page.locator('[data-card]:visible').count();
    expect(total).toBeGreaterThan(3);
    await expect(page.locator('[data-resumo]')).toContainText(`${total} produtos`);

    // filtro por marca: clica no label (checkbox nativo oculto)
    await page.locator('label.check', { hasText: /^\s*AMD/ }).first().click();
    await expect(page).toHaveURL(/marca=AMD/);
    const filtrados = await page.locator('[data-card]:visible').count();
    expect(filtrados).toBeGreaterThan(0);
    expect(filtrados).toBeLessThan(total);
    for (const t of await page.locator('[data-card]:visible .pcard__corpo').allInnerTexts()) expect(t).toMatch(/AMD/i);
    await expect(page.locator('[data-resumo]')).toContainText(`${filtrados}`);

    // URL compartilhável reproduz o estado
    const url = page.url();
    const p2 = await page.context().newPage();
    await p2.goto(url);
    await expect(p2.locator('[data-card]:visible')).toHaveCount(filtrados);
    await p2.close();

    // limpar
    await page.locator('[data-limpar]').first().click();
    await expect(page.locator('[data-card]:visible')).toHaveCount(total);
    await expect(page).not.toHaveURL(/marca=/);

    // produto
    await page.locator('[data-card]:visible a[href^="/produto/"]:not([aria-hidden])').first().click();
    await expect(page).toHaveURL(/\/produto\//);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('.prod__compra')).toContainText(/À vista no PIX/);
    await expect(page.locator('.prod__compra')).toContainText(/tabela TechStore de \d{2}\/\d{2}\/\d{4}/);
    await expect(page.locator('.ipreco__tabela tbody tr').first()).toBeVisible();
    for (const a of await page.locator('a[target="_blank"]').all()) await expect(a).toHaveAttribute('rel', /noopener/);

    // adicionar ao carrinho
    await page.locator('cart-add button').first().click();
    await expect(page.locator('cart-count').first()).toHaveText('1');
    await expect(page.locator('#cart-live')).not.toBeEmpty();
    const ls = await cartLS(page);
    expect(ls?.v).toBe(1);
    expect(ls?.itens).toHaveLength(1);
    expect(ls.itens[0].qtd).toBe(1);

    // carrinho (página)
    await page.goto('/carrinho');
    await expect(page.locator('cart-page')).toContainText(BRL);
    await expect(page.locator('cart-page')).toContainText(/Total no PIX/);
    await expect(page.locator('cart-page')).toContainText(/10× de R\$/);
    await expect(page.locator('cart-page')).not.toContainText(/KaBuM|Terabyte|Pichau/);
    await page.reload();
    await expect(page.locator('cart-count').first()).toHaveText('1');
    await expect(page.locator('cart-page')).toContainText(BRL);
    // sem checkout: sem formulário de pagamento
    await expect(page.locator('cart-page input[autocomplete^="cc-"]')).toHaveCount(0);
  });

  test('ordenação por preço atualiza URL e ordem dos cards', async ({ page }) => {
    await page.goto('/processadores');
    await page.locator('select[name="ord"]').selectOption('maior-preco');
    await expect(page).toHaveURL(/ord=maior-preco/);
    const precos = await page.locator('[data-card]:visible').evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.preco)));
    expect(precos.slice().sort((a, b) => b - a)).toEqual(precos);

  });

  test('drawer do carrinho abre, é diálogo com foco gerenciado e fecha com Esc', async ({ page }) => {
    await page.goto('/produto/amd-ryzen-5-5500');
    await page.locator('cart-add button').first().click();
    await page.locator('[data-cart-open]').first().click();
    const dlg = page.locator('cart-drawer dialog');
    await expect(dlg).toBeVisible();
    await expect(dlg).toHaveAttribute('aria-labelledby', 'cart-titulo');
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
    await expect(page.locator('[data-cart-open]').first()).toBeFocused();
  });

  test('carrinho vazio mostra estado vazio sem erro', async ({ page }) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(String(e)));
    await page.goto('/carrinho');
    await expect(page.locator('cart-page')).not.toBeEmpty();
    await expect(page.locator('cart-page')).toContainText(/vazio/i);
    expect(erros).toEqual([]);
  });
});

test.describe('carrinho com preço próprio', () => {
  const semear = async (page: Page, itens: { id: string; qtd: number }[]) => {
    await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [CART_KEY, JSON.stringify({ v: 1, itens })] as [string, string]);
    await page.goto('/carrinho');
    await expect(page.locator('cart-page .cp-menor')).toBeVisible();
  };

  test('total no PIX = soma de preço × quantidade; parcelado em 10×', async ({ page }) => {
    await semear(page, [{ id: 'amd-ryzen-5-5600', qtd: 2 }, { id: 'msi-pro-a620m-b-evo', qtd: 1 }]);
    const dados = await (await page.request.get('/carrinho-dados.json')).json() as Record<string, { preco: { pix: number } }>;
    const esperado = dados['amd-ryzen-5-5600']!.preco.pix * 2 + dados['msi-pro-a620m-b-evo']!.preco.pix;
    const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(esperado).replace(/\s/g, '');
    const total = (await page.locator('cart-page .cp-menor .cart-total').innerText()).replace(/\s/g, '');
    expect(total).toBe(brl);
    await expect(page.locator('cart-page .cp-menor')).toContainText(/10× de R\$/);
    await expect(page.locator('body')).not.toContainText(/R\$\s?0,00/);
  });

  test('item salvo que saiu do catálogo fica fora do total, com aviso', async ({ page }) => {
    await semear(page, [{ id: 'asus-dual-rtx-5060-oc-8g', qtd: 1 }, { id: 'kingston-nv3-1tb', qtd: 1 }]);
    await expect(page.locator('cart-page .cart-item')).toHaveCount(1);
    await expect(page.locator('cart-page')).toContainText(/saíram do catálogo/);
  });
});

test.describe('busca', () => {
  test('termo na URL, resultado com preço/loja/data, link para o produto', async ({ page }) => {
    await page.goto('/busca?q=ryzen');
    const itens = page.locator('[data-resultados] .bsc__item');
    await expect(itens.first()).toBeVisible();
    await expect(page.locator('[data-status]')).toContainText(/resultados? para "ryzen"/);
    await expect(itens.first()).toContainText(/R\$\s?[\d.]+,\d{2} no PIX · índice [\d,]+/);
    await itens.first().locator('a.bsc__nome').click();
    await expect(page).toHaveURL(/\/produto\//);
  });

  test('ignora acento e caixa; sem resultado mostra estado vazio', async ({ page }) => {
    await page.goto('/busca');
    const campo = page.getByRole('searchbox');
    await campo.fill('RYZEN');
    await expect(page.locator('[data-resultados] .bsc__item').first()).toBeVisible();
    const n1 = await page.locator('[data-resultados] .bsc__item').count();
    await campo.fill('ryzen');
    await expect(page.locator('[data-status]')).toContainText('ryzen');
    expect(await page.locator('[data-resultados] .bsc__item').count()).toBe(n1);
    await campo.fill('memória');
    await expect(page.locator('[data-status]')).toContainText('"memória"');
    const n2 = await page.locator('[data-resultados] .bsc__item').count();
    expect(n2).toBeGreaterThan(0);
    await campo.fill('memoria');
    await expect(page.locator('[data-status]')).toContainText('"memoria"');
    await expect(page.locator('[data-resultados] .bsc__item')).toHaveCount(n2);
    await campo.fill('zzzxyz');
    await expect(page.locator('[data-vazio]')).toBeVisible();
  });

  test('índice de busca ≤ 100 KB gzip', async ({ request }) => {
    const r = await request.get('/busca-indice.json');
    expect(r.ok()).toBe(true);
    const { gzipSync } = await import('node:zlib');
    expect(gzipSync(await r.body()).length).toBeLessThan(100 * 1024);
  });
});

test('404 existe e orienta o usuário', async ({ page }) => {
  const res = await page.goto('/nao-existe-xyz');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toBeVisible();
});
