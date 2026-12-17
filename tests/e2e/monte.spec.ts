// Home enxuta (busca no topo + 3D + promoções), "Monte seu PC" e explosão automática (07/12/2026).
import { test, expect } from '@playwright/test';

const CART_KEY = 'techstore:cart:v1';

test('home: busca principal no topo leva à página de busca com o termo', async ({ page }) => {
  await page.goto('/');
  const campo = page.locator('#abertura input[name="q"]');
  await expect(campo).toBeVisible();
  await campo.fill('ryzen');
  await campo.press('Enter');
  await expect(page).toHaveURL(/\/busca\/?\?q=ryzen/);
});

test('home: só abertura, explosão e promoções; sem brilho de fundo nem números de capítulo', async ({ page }) => {
  await page.goto('/');
  const caps = await page.locator('[data-capitulo]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset['capitulo']));
  expect(caps).toEqual(['abertura', 'explosao', 'promocoes']);
  await expect(page.locator('[data-story-brilho], .story-brilho, .barra-leitura')).toHaveCount(0);
  await expect(page.locator('main .chapter-num')).toHaveCount(0);
  // mais desempenho por real: um card por categoria, com preço no PIX, índice e custo por ponto
  const cards = page.locator('#promocoes .pcard');
  await expect(cards).toHaveCount(8);
  await expect(cards.first().locator('.price__valor')).toBeVisible();
  await expect(cards.first().locator('.pcard__indice')).toHaveText(/Índice [\d,]+/);
  await expect(cards.first().locator('.pcard__nota')).toHaveText(/^R\$\s?[\d.,]+ por ponto de índice$/);
  await expect(page.locator('main')).not.toContainText(/KaBuM|Terabyte|Pichau/);
});

test('cabeçalho: botão "Monte seu PC" ao lado de Buscar e Carrinho', async ({ page }) => {
  await page.goto('/');
  const botao = page.locator('.site-header__acoes a.shop-hdr--monte');
  await expect(botao).toHaveAttribute('href', /\/monte-seu-pc$/);
  await botao.click();
  await expect(page.locator('h1')).toHaveText('Monte seu PC');
});

test('Monte seu PC: plataforma → processador → placa-mãe compatível → carrinho', async ({ page }) => {
  await page.goto('/monte-seu-pc');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: /^AMD/ }).click();
  await expect(page.locator('[data-titulo-etapa]')).toHaveText('Processador');
  await expect(page.locator('[data-titulo-etapa]')).toBeFocused();
  // só processadores AMD (AM4/AM5)
  const socketsCpu = await page.locator('.mpc-op__specs').allTextContents();
  expect(socketsCpu.length).toBeGreaterThan(0);
  for (const s of socketsCpu) expect(s).toMatch(/AM[45]/);
  const cpuSocket = /AM[45]/.exec(socketsCpu[0]!)![0];
  await page.locator('.mpc-op__btn').first().click();
  await expect(page.locator('[data-titulo-etapa]')).toHaveText('Placa-mãe');
  for (const s of await page.locator('.mpc-op__specs').allTextContents()) expect(s).toContain(cpuSocket);
  await page.locator('.mpc-op__btn').first().click();
  // total no resumo = soma com preço; manda para o carrinho
  await expect(page.locator('.mpc-res__valor')).toHaveText(/R\$\s?\d/);
  await page.getByRole('button', { name: 'Adicionar peças ao carrinho' }).click();
  const itens = await page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { itens?: unknown[] }).itens ?? [], CART_KEY);
  expect(itens.length).toBe(2);
  await expect(page.locator('[data-carrinho-ok]')).toBeVisible();
});

test('explosão automática: abre sozinha depois de entrar no capítulo, sem precisar rolar mais', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?motion=completo');
  await page.waitForLoadState('networkidle');
  const y = await page.evaluate(() => (document.querySelector('[data-capitulo="explosao"]') as HTMLElement).getBoundingClientRect().top + scrollY);
  await page.evaluate((yy) => scrollTo(0, yy), y);
  await page.waitForTimeout(3500);
  const is3d = await page.locator('[data-capitulo="explosao"].is-3d').count();
  test.skip(!is3d, 'sem WebGL2 de GPU neste projeto: a explosão só roda com a stage 3D');
  const ops = await page.locator('[data-capitulo="explosao"] li.etiqueta').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).opacity)));
  expect(ops.every((o) => o > 0.9), `etiquetas acesas: ${ops.join(', ')}`).toBe(true);
  // o percurso preso é curto (≤ 1,7 telas), não mais 3,4
  const alt = await page.evaluate(() => (document.querySelector('[data-capitulo="explosao"]') as HTMLElement).offsetHeight / innerHeight);
  expect(alt).toBeLessThanOrEqual(1.7);
});
