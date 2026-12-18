// Contatos (pedido do dono, 18/12/2026): botão acima do quadro da GPU na home → /contatos, com contatos (nome +
// WhatsApp), conversa, peças, propostas x preço TechStore, alertas de golpe, compatibilidade e checklist.
import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';

const CHAVE = 'techstore:contatos:v1';

async function limpo(page: Page) {
  await page.goto('/contatos');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('.ct-grade')).toBeVisible();
}

async function novoContato(page: Page, nome: string, tel: string) {
  await page.getByRole('button', { name: 'Novo contato' }).click();
  await page.getByLabel('Nome').fill(nome);
  await page.getByLabel('WhatsApp').fill(tel);
  await page.getByRole('button', { name: 'Salvar contato' }).click();
}

/** Escreve como "Eu" ou como o contato e envia. */
async function escrever(page: Page, texto: string, autor: 'eu' | 'contato' = 'eu') {
  await page.locator(`.ct-autor input[value="${autor}"]`).check({ force: true });
  await page.locator('#ct-texto').fill(texto);
  await page.locator('#ct-texto').press('Enter');
}

async function anexarPeca(page: Page, busca: string, nome: string) {
  await page.locator('.ct-tool[data-ferramenta="peca"]').click();
  await page.locator('#ct-busca-peca').fill(busca);
  await page.locator('.ct-resultado', { hasText: nome }).first().click();
}

test('home: botão Contatos fica logo acima do quadro de vidro da GPU e abre a página', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const botao = page.locator('#abertura a.abertura__contatos');
  await expect(botao).toBeVisible();
  await expect(botao).toHaveAttribute('href', /\/contatos$/);
  const b = (await botao.boundingBox())!;
  const fig = (await page.locator('.abertura__figura').boundingBox())!;
  // painel visível do vidro começa em ~17% da altura da figura (Cap00Abertura.astro): o botão termina antes dele
  expect(b.y + b.height).toBeLessThanOrEqual(fig.y + fig.height * 0.172 + 1);
  expect(b.y).toBeGreaterThan(0);
  await botao.click();
  await expect(page).toHaveURL(/\/contatos\/?$/);
  await expect(page.locator('h1')).toHaveText('Contatos');
});

test('celular: o botão Contatos não cobre as categorias', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const botao = (await page.locator('a.abertura__contatos').boundingBox())!;
  const cats = (await page.locator('.abertura__cats').boundingBox())!;
  expect(botao.y).toBeGreaterThanOrEqual(cats.y + cats.height);
});

test('contato: valida o número, salva, formata e abre a conversa', async ({ page }) => {
  await limpo(page);
  await expect(page.locator('.ct-boasvindas')).toBeVisible();
  await novoContato(page, 'Rafa Hardware', '123');
  await expect(page.locator('#ct-tel-erro')).toContainText('Número inválido');
  await expect(page.getByLabel('WhatsApp')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('WhatsApp').fill('(11) 98765-4321');
  await page.getByRole('button', { name: 'Salvar contato' }).click();
  await expect(page.locator('#ct-conv-t')).toHaveText('Rafa Hardware');
  await expect(page.locator('.ct-conv__meta')).toContainText('+55 (11) 98765-4321');
  await expect(page.locator('.ct-n')).toHaveText('1');
  // mesmo número de novo → erro de duplicado
  await novoContato(page, 'Outro', '11987654321');
  await expect(page.locator('#ct-tel-erro')).toContainText('já é de Rafa Hardware');
});

test('conversa: mensagem com link do WhatsApp, pergunta rápida e persistência', async ({ page }) => {
  await limpo(page);
  await novoContato(page, 'Loja do Bairro', '21 99999-8888');
  await escrever(page, 'Oi! Tem a RX 9060 XT?');
  const msg = page.locator('.ct-msg--eu').last();
  await expect(msg).toContainText('Oi! Tem a RX 9060 XT?');
  await expect(msg.getByRole('link', { name: /Enviar no WhatsApp/ })).toHaveAttribute('href', /^https:\/\/wa\.me\/5521999998888\?text=Oi!%20Tem%20a%20RX%209060%20XT%3F$/);
  await page.locator('.ct-rapida', { hasText: 'Tem nota fiscal e garantia?' }).click();
  await expect(page.locator('#ct-texto')).toHaveValue('Tem nota fiscal e garantia?');
  await page.reload();
  await expect(page.locator('.ct-item__previa').first()).toContainText('Você: Oi! Tem a RX 9060 XT?');
  await expect(page.locator('.ct-msg')).toHaveCount(1);
});

test('negociação: peça, proposta comparada ao preço TechStore e alertas de golpe', async ({ page }) => {
  await limpo(page);
  await novoContato(page, 'Vendedor OLX', '11 91234-5678');
  await anexarPeca(page, 'RX 9060 XT 16', 'AMD Radeon RX 9060 XT 16GB');
  const card = page.locator('.ct-msg .ct-peca').last();
  await expect(card).toContainText('AMD Radeon RX 9060 XT 16GB');
  await expect(card.locator('.ct-peca__preco')).toContainText(/R\$\s?2\.349,90/);
  // perguntas rápidas passam a ser da categoria da peça
  await expect(page.locator('.ct-rapida').first()).toHaveText('Já foi usada em mineração?');

  // o "vendedor" pede bem menos que uma nova: proposta suspeita
  await page.locator('.ct-autor input[value="contato"]').check({ force: true });
  await page.locator('.ct-tool[data-ferramenta="proposta"]').click();
  await expect(page.locator('.ct-propform__peca')).toContainText('RX 9060 XT 16GB');
  await page.locator('#ct-valor').fill('900');
  await expect(page.locator('#ct-valor-av')).toContainText('suspeito');
  await page.getByRole('button', { name: 'Registrar proposta' }).click();
  await expect(page.locator('.ct-msg--contato .ct-prop__valor')).toContainText(/R\$\s?900,00/);

  await escrever(page, 'Me manda um pix de sinal antes que eu separo, tenho outro interessado', 'contato');
  const alertas = page.locator('.ct-alerta');
  await expect(alertas.filter({ hasText: 'Preço bom demais' })).toHaveCount(1);
  await expect(alertas.filter({ hasText: 'Pagamento antecipado' })).toHaveCount(1);
  await expect(alertas.filter({ hasText: 'Pressão para decidir' })).toHaveCount(1);
  await expect(page.locator('.ct-item__risco')).toBeVisible();

  // painel: peça em negociação com o preço TechStore e o pedido do vendedor; comprar nova vai para o carrinho
  const neg = page.locator('.ct-neg__item').first();
  await expect(neg).toContainText('Pedido dele');
  await neg.getByRole('button', { name: /Comprar .* nova na TechStore/ }).click();
  const itens = await page.evaluate(() => (JSON.parse(localStorage.getItem('techstore:cart:v1') ?? '{}') as { itens?: { id: string }[] }).itens ?? []);
  expect(itens.map((i) => i.id)).toContain('amd-radeon-rx-9060-xt-16gb');
});

test('compatibilidade das peças da conversa e checklist que persiste', async ({ page }) => {
  await limpo(page);
  await novoContato(page, 'Técnico Zé', '11 3333-4444');
  await anexarPeca(page, 'Ryzen 5 7600', 'AMD Ryzen 5 7600');
  await anexarPeca(page, 'B760M-A', 'ASUS Prime B760M-A D4');
  await expect(page.locator('.ct-compat-geral')).toHaveText('incompatível');
  await expect(page.locator('.ct-compat')).toContainText('AM5');

  await page.locator('label[for="ct-ck-nf"]').click();
  await page.locator('label[for="ct-ck-video"]').click();
  await expect(page.locator('#ct-sec-ck')).toContainText('2/7');
  await page.reload();
  await expect(page.locator('#ct-ck-nf')).toBeChecked();
  await expect(page.locator('.ct-item__ck')).toContainText('2/7');
  const salvo = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as { contatos: unknown[] }, CHAVE);
  expect(salvo.contatos).toHaveLength(1);
});

test('remover contato pede confirmação e apaga a conversa', async ({ page }) => {
  await limpo(page);
  await novoContato(page, 'Temporário', '11 95555-0000');
  await escrever(page, 'teste');
  await page.getByRole('button', { name: 'Remover Temporário' }).click();
  await page.getByRole('button', { name: 'Confirmar remoção' }).click();
  await expect(page.locator('.ct-n')).toHaveText('0');
  const salvo = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as { mensagens: unknown[] }, CHAVE);
  expect(salvo.mensagens).toHaveLength(0);
});

test('celular: lista → conversa → voltar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await limpo(page);
  await novoContato(page, 'Ana', '11 97777-6666');
  await expect(page.locator('.ct-conversa')).toBeVisible();
  await expect(page.locator('.ct-lista')).toBeHidden();
  await page.locator('.ct-voltar').click();
  await expect(page.locator('.ct-lista')).toBeVisible();
  await expect(page.locator('.ct-conversa')).toBeHidden();
  await page.locator('.ct-item', { hasText: 'Ana' }).click();
  await expect(page.locator('#ct-conv-t')).toHaveText('Ana');
});

test('/contatos: sem erros de console/CSP e sem atributo style= no HTML', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await limpo(page);
  await novoContato(page, 'Console', '11 94444-3333');
  await anexarPeca(page, 'Ryzen 5 7600', 'AMD Ryzen 5 7600');
  await expect(page.locator('.ct-peca')).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
  const html = await (await request.get('/contatos')).text();
  expect(html).not.toMatch(/<[a-z][^>]*\sstyle=/i);
});
