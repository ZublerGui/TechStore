// Contatos (pedido do dono, 18/12/2026): botão acima do quadro da GPU na home → /contatos. Conversa dentro do site,
// entregue pelo bot do Telegram. Aqui a API é interceptada e respondida pelo MESMO serviço de produção
// (src/lib/contatos/servico.ts) com Redis e Telegram em memória; o "contato" é simulado por updates do webhook.
import { test, expect } from '@playwright/test';
import type { Page, Route } from '@playwright/test';
import { tratarContatos } from '../../src/lib/contatos/http.ts';
import { ArmazemMemoria, TelegramFalso } from '../../src/lib/contatos/memoria.ts';
import { Servico } from '../../src/lib/contatos/servico.ts';
import type { TgUpdate } from '../../src/lib/contatos/telegram.ts';

const API = 'https://techstorezubler.vercel.app/api/contatos**';
const BOT = 'TechStoreContatosBot';
const CHAT = 4242;
const ELE = { id: CHAT, first_name: 'Rafa', last_name: 'Silva' };
let upd = 1;

interface Api {
  sv: Servico;
  tg: TelegramFalso;
  /** Envia um update do Telegram como se viesse do contato. */
  telegram(u: Omit<TgUpdate, 'update_id'>): Promise<void>;
  texto(t: string, extra?: Record<string, unknown>): Promise<void>;
  /** Id da conta criada no navegador. */
  ws(): Promise<string>;
  convite(nome: string): Promise<string>;
  fora: boolean;
}

async function abrir(page: Page): Promise<Api> {
  const tg = new TelegramFalso();
  const sv = new Servico(new ArmazemMemoria(), tg);
  const api: Api = {
    sv,
    tg,
    fora: false,
    async telegram(u) { await sv.atualizacao({ update_id: upd++, ...u }); },
    async texto(t, extra = {}) {
      await api.telegram({ message: { message_id: upd, chat: { id: CHAT, type: 'private' }, from: ELE, date: 0, text: t, ...extra } });
    },
    async ws() {
      const token = await page.evaluate(() => (JSON.parse(localStorage.getItem('techstore:contatos:conta:v1') ?? '{}') as { token: string }).token);
      return (await sv.autenticar(token))!;
    },
    async convite(nome) {
      const e = await sv.estado(await api.ws());
      return e.contatos.find((c) => c.nome === nome)!.convite!;
    },
  };
  await page.route(API, async (route: Route) => {
    if (api.fora) return route.abort('connectionrefused');
    const r = route.request();
    const corpo = r.postData();
    const resp = await tratarContatos(new Request(r.url(), { method: r.method(), headers: r.headers(), body: corpo ?? undefined }), sv);
    const buf = Buffer.from(await resp.arrayBuffer());
    await route.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: buf });
  });
  await page.goto('/contatos');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  return api;
}

async function ativar(page: Page, nome = 'Gui') {
  await page.getByLabel('Como você quer aparecer para os contatos?').fill(nome);
  await page.getByRole('button', { name: 'Ativar meus Contatos' }).click();
  await expect(page.locator('.ct-grade')).toBeVisible();
}

async function novoContato(page: Page, nome: string, tel: string) {
  await page.getByRole('button', { name: 'Novo contato' }).click();
  await page.locator('#ct-nome').fill(nome);
  await page.getByLabel('Telefone').fill(tel);
  await page.getByRole('button', { name: 'Salvar contato' }).click();
}

async function escrever(page: Page, texto: string) {
  await page.locator('#ct-texto').fill(texto);
  await page.locator('#ct-texto').press('Enter');
}

async function anexarPeca(page: Page, busca: string, nome: string) {
  await page.locator('.ct-tool[data-ferramenta="peca"]').click();
  await page.locator('#ct-busca-peca').fill(busca);
  await page.locator('.ct-resultado', { hasText: nome }).first().click();
}

/** Contato com convite aberto (conectado). */
async function conectado(page: Page, api: Api, nome = 'Rafa', tel = '11 98765-4321') {
  await novoContato(page, nome, tel);
  await expect(page.locator('#ct-conv-t')).toHaveText(nome);
  await api.texto(`/start ${await api.convite(nome)}`);
  await expect(page.locator('.ct-selo')).toHaveText('número não confirmado', { timeout: 8000 });
}

test('home: botão Contatos fica logo acima do quadro de vidro da GPU e abre a página', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const botao = page.locator('#abertura a.abertura__contatos');
  await expect(botao).toBeVisible();
  await expect(botao).toHaveAttribute('href', /\/contatos$/);
  await expect(botao).not.toContainText(/whats/i);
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

test('ativação: nome obrigatório, conta criada no servidor e lembrada no aparelho', async ({ page }) => {
  await abrir(page);
  await page.getByRole('button', { name: 'Ativar meus Contatos' }).click();
  await expect(page.locator('#ct-conta-erro')).toHaveText('Informe um nome.');
  await ativar(page, 'Gui Zubler');
  await expect(page.locator('.ct-conta summary')).toContainText('Você aparece como Gui Zubler');
  await page.reload();
  await expect(page.locator('.ct-grade')).toBeVisible();
  await expect(page.locator('.ct-conta summary')).toContainText('Gui Zubler');
  // cache local velho com a mesma versão do servidor: ao abrir a página, vale o servidor
  await page.evaluate(() => {
    const k = 'techstore:contatos:v2';
    const e = JSON.parse(localStorage.getItem(k)!);
    localStorage.setItem(k, JSON.stringify({ ...e, conta: { nome: 'Velho' } }));
  });
  await page.reload();
  await expect(page.locator('.ct-conta summary')).toContainText('Gui Zubler');
});

test('contato: valida o número, convite do bot, fila e entrega quando ele abre o convite; nada de WhatsApp', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await novoContato(page, 'Rafa Hardware', '123');
  await expect(page.locator('#ct-tel-erro')).toContainText('Número inválido');
  await expect(page.getByLabel('Telefone')).toHaveAttribute('aria-invalid', 'true');
  await page.getByLabel('Telefone').fill('(11) 98765-4321');
  await page.getByRole('button', { name: 'Salvar contato' }).click();
  await expect(page.locator('#ct-conv-t')).toHaveText('Rafa Hardware');
  await expect(page.locator('.ct-conv__meta')).toContainText('+55 (11) 98765-4321');
  await expect(page.locator('.ct-selo')).toHaveText('convite pendente');
  const convite = await api.convite('Rafa Hardware');
  await expect(page.locator('.ct-convite__link')).toHaveValue(`https://t.me/${BOT}?start=${convite}`);

  await escrever(page, 'Oi! Tem a RX 9060 XT?');
  await expect(page.locator('.ct-msg--eu .ct-entrega')).toHaveText('na fila');
  expect(api.tg.enviadasPara(CHAT)).toHaveLength(0);

  await api.texto(`/start ${convite}`);
  await expect(page.locator('.ct-msg--eu .ct-entrega')).toHaveText('entregue', { timeout: 8000 });
  await expect(page.locator('.ct-convite')).toHaveCount(0);
  await expect(page.locator('#ct-texto')).toHaveAttribute('placeholder', 'Escreva uma mensagem');
  await expect(page.locator('.ct-sistema')).toContainText('conversa pelo Telegram como “Rafa Silva”');
  expect(api.tg.enviadasPara(CHAT).at(-1)).toBe('<b>Gui</b> <i>· via TechStore</i>\nOi! Tem a RX 9060 XT?');

  // nenhum link ou botão para o WhatsApp
  await expect(page.locator('a[href*="wa.me"], a[href*="whatsapp"]')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText(/whats ?app/i);

  // mesmo número de novo → erro de duplicado
  await novoContato(page, 'Outro', '11987654321');
  await expect(page.locator('#ct-tel-erro')).toContainText('já é de Rafa Hardware');
});

test('resposta do contato chega sozinha: texto, foto e alerta de golpe', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await conectado(page, api);
  await api.texto('Disponível! Me manda um pix de sinal antes, tenho outro interessado');
  const msg = page.locator('.ct-msg--contato').last();
  await expect(msg).toContainText('Me manda um pix de sinal', { timeout: 8000 });
  await expect(page.locator('.ct-alerta').filter({ hasText: 'Pagamento antecipado' })).toHaveCount(1);
  await expect(page.locator('.ct-alerta').filter({ hasText: 'Pressão para decidir' })).toHaveCount(1);
  await expect(page.locator('.ct-item__risco')).toBeVisible();

  await api.telegram({ message: { message_id: 90, chat: { id: CHAT, type: 'private' }, from: ELE, date: 0, photo: [{ file_id: 'f1', width: 800, height: 600 }], caption: 'Etiqueta do número de série' } });
  const foto = page.locator('.ct-midia img');
  await expect(foto).toBeVisible({ timeout: 8000 });
  await expect(foto).toHaveAttribute('src', /^blob:/);
  await expect(foto).toHaveAttribute('alt', 'Foto de Rafa: Etiqueta do número de série');
});

test('proposta: botões no Telegram, aceite vira acordo; contraproposta barata acende alerta', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await conectado(page, api, 'Vendedor OLX', '11 91234-5678');
  await anexarPeca(page, 'RX 9060 XT 16', 'AMD Radeon RX 9060 XT 16GB');
  const card = page.locator('.ct-msg .ct-peca').last();
  await expect(card.locator('.ct-peca__preco')).toContainText(/R\$\s?2\.349,90/);
  await expect(page.locator('.ct-rapida').first()).toHaveText('Já foi usada em mineração?');

  await page.locator('.ct-tool[data-ferramenta="proposta"]').click();
  await expect(page.locator('.ct-propform__peca')).toContainText('RX 9060 XT 16GB');
  await page.locator('#ct-valor').fill('2000');
  await expect(page.locator('#ct-valor-av')).toContainText('abaixo');
  await page.getByRole('button', { name: 'Enviar proposta' }).click();
  const prop = page.locator('.ct-msg--eu .ct-prop').last();
  await expect(prop.locator('.ct-prop__valor')).toContainText(/R\$\s?2\.000,00/);
  await expect(prop.locator('.ct-prop__estado')).toContainText('aguardando resposta');

  const envio = api.tg.ultimaPara(CHAT)!;
  const botoes = (envio.params['reply_markup'] as { inline_keyboard: { text: string; callback_data: string }[][] }).inline_keyboard.flat();
  expect(botoes.map((b) => b.text)).toEqual(['✅ Aceitar', '❌ Recusar', '💬 Fazer contraproposta']);
  const tgMsgId = api.tg.chamadas.filter((c) => c.metodo === 'sendMessage').length - 1 + 1000;
  const clicar = (data: string) => api.telegram({ callback_query: { id: `q${upd}`, from: ELE, data, message: { message_id: tgMsgId, chat: { id: CHAT } } } });

  await clicar(botoes[0]!.callback_data);
  await expect(prop.locator('.ct-prop__estado')).toHaveText('Aceita', { timeout: 8000 });
  await expect(page.locator('.ct-resposta')).toContainText('Aceitou a proposta de R$');
  await expect(page.locator('.ct-neg__acordo')).toContainText(/Acordo fechado\s*R\$\s?2\.000,00/);

  // contraproposta: ele toca no botão e responde com o valor
  await clicar(botoes[2]!.callback_data);
  await api.texto('900');
  const contra = page.locator('.ct-msg--contato .ct-prop').last();
  await expect(contra.locator('.ct-prop__valor')).toContainText(/R\$\s?900,00/, { timeout: 8000 });
  await expect(contra.locator('.ct-faixa')).toContainText('suspeito');
  await expect(page.locator('.ct-alerta').filter({ hasText: 'Preço bom demais' })).toHaveCount(1);
  await expect(page.locator('.ct-neg__item').first()).toContainText('Pedido dele');

  // comprar nova vai para o carrinho
  await page.locator('.ct-neg__item').first().getByRole('button', { name: /Comprar .* nova na TechStore/ }).click();
  const itens = await page.evaluate(() => (JSON.parse(localStorage.getItem('techstore:cart:v1') ?? '{}') as { itens?: { id: string }[] }).itens ?? []);
  expect(itens.map((i) => i.id)).toContain('amd-radeon-rx-9060-xt-16gb');
});

test('número confirmado no Telegram: bate → selo verde; não bate → alerta', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await conectado(page, api);
  await api.texto('', { text: undefined, contact: { phone_number: '+5511987654321', user_id: CHAT } });
  await expect(page.locator('.ct-selo')).toHaveText('número confirmado', { timeout: 8000 });
  await api.texto('', { text: undefined, contact: { phone_number: '5521911112222', user_id: CHAT } });
  await expect(page.locator('.ct-selo')).toHaveText('confirmou +55 (21) 91111-2222', { timeout: 8000 });
  await expect(page.locator('.ct-alerta').first()).toContainText('Número diferente do cadastrado');
});

test('compatibilidade das peças, checklist salvo no servidor e a mesma conta em outro aparelho', async ({ page, browser }) => {
  const api = await abrir(page);
  await ativar(page);
  await novoContato(page, 'Técnico Zé', '11 3333-4444');
  await anexarPeca(page, 'Ryzen 5 7600', 'AMD Ryzen 5 7600');
  await anexarPeca(page, 'B760M-A', 'ASUS Prime B760M-A D4');
  await expect(page.locator('.ct-compat-geral')).toHaveText('incompatível');
  await expect(page.locator('.ct-compat')).toContainText('AM5');
  await page.locator('label[for="ct-ck-nf"]').click();
  await expect(page.locator('#ct-sec-ck')).toContainText('1/7');
  await page.locator('label[for="ct-ck-video"]').click();
  await expect(page.locator('#ct-sec-ck')).toContainText('2/7');
  expect((await api.sv.estado(await api.ws())).checklist).toEqual({ [(await api.sv.estado(await api.ws())).contatos[0]!.id]: ['nf', 'video'] });

  // outro aparelho: entra com a chave e vê o mesmo contato, conversa e checklist
  await page.locator('.ct-conta summary').click();
  const chave = await page.locator('.ct-conta__chave').inputValue();
  const outro = await browser.newContext({ locale: 'pt-BR' });
  const p2 = await outro.newPage();
  await p2.route(API, async (route) => {
    const r = route.request();
    const resp = await tratarContatos(new Request(r.url(), { method: r.method(), headers: r.headers(), body: r.postData() ?? undefined }), api.sv);
    await route.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: Buffer.from(await resp.arrayBuffer()) });
  });
  await p2.goto('/contatos');
  await p2.locator('.ct-ativar__mais summary').click();
  await p2.locator('#ct-chave').fill(chave);
  await p2.getByRole('button', { name: 'Entrar' }).click();
  await expect(p2.locator('.ct-item')).toContainText('Técnico Zé');
  await expect(p2.locator('#ct-ck-nf')).toBeChecked();
  await outro.close();
});

test('remover contato pede confirmação e apaga a conversa no servidor', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await novoContato(page, 'Temporário', '11 95555-0000');
  await escrever(page, 'teste');
  await expect(page.locator('.ct-msg--eu')).toHaveCount(1);
  await page.getByRole('button', { name: 'Remover Temporário' }).click();
  await page.getByRole('button', { name: 'Confirmar remoção' }).click();
  await expect(page.locator('.ct-n')).toHaveText('0');
  const e = await api.sv.estado(await api.ws());
  expect([e.contatos.length, e.mensagens.length]).toEqual([0, 0]);
});

test('servidor fora do ar: aviso e o texto não se perde', async ({ page }) => {
  const api = await abrir(page);
  await ativar(page);
  await novoContato(page, 'Ana', '11 97777-6666');
  await expect(page.locator('#ct-conv-t')).toHaveText('Ana');
  api.fora = true;
  await escrever(page, 'Ainda tem?');
  await expect(page.locator('.ct-erro-envio')).toContainText('Sem conexão');
  await expect(page.locator('#ct-texto')).toHaveValue('Ainda tem?');
  await expect(page.locator('.ct-offline')).toBeVisible();
  api.fora = false;
  await escrever(page, 'Ainda tem?');
  await expect(page.locator('.ct-msg--eu')).toHaveCount(1);
  await expect(page.locator('.ct-offline')).toBeHidden({ timeout: 8000 });
});

test('celular: lista → conversa → painel → conversa → lista, sem a página rolar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await ativar(page);
  await novoContato(page, 'Ana', '11 97777-6666');
  await expect(page.locator('.ct-conversa')).toBeVisible();
  await expect(page.locator('.ct-lista')).toBeHidden();
  await expect(page.locator('.ct-painel')).toBeHidden();
  await page.getByRole('button', { name: 'Painel da compra' }).click();
  await expect(page.locator('.ct-painel')).toBeVisible();
  await expect(page.locator('.ct-conversa')).toBeHidden();
  await expect(page.locator('.ct-ck__item')).toHaveCount(7);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'painel rola por dentro, a página não').toBe(true);
  await page.getByRole('button', { name: 'Voltar para a conversa com Ana' }).click();
  await expect(page.locator('.ct-conversa')).toBeVisible();
  await page.locator('.ct-voltar').click();
  await expect(page.locator('.ct-lista')).toBeVisible();
  await expect(page.locator('.ct-conversa')).toBeHidden();
  await page.locator('.ct-item', { hasText: 'Ana' }).click();
  await expect(page.locator('#ct-conv-t')).toHaveText('Ana');
});

for (const [w, h] of [[1440, 900], [1024, 768], [390, 844]] as const) {
  test(`${w}px: a tela cabe na janela (sem rodapé, sem rolar a página) e só a conversa rola`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const api = await abrir(page);
    await ativar(page);
    await conectado(page, api);
    for (let i = 0; i < 25; i++) await api.texto(`mensagem ${i}`);
    await expect(page.locator('.ct-msg--contato')).toHaveCount(25, { timeout: 8000 });
    await expect(page.locator('.site-footer')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'página do tamanho da janela').toBe(true);
    const log = await page.locator('.ct-log').evaluate((el) => ({ rola: el.scrollHeight > el.clientHeight, noFim: el.scrollHeight - el.scrollTop - el.clientHeight < 2 }));
    expect(log).toEqual({ rola: true, noFim: true });
  });
}

test('suporte: abre pelo botão, mostra as opções de erro com a solução e fecha com Esc', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await abrir(page);
  await page.getByRole('button', { name: 'Suporte' }).click();
  const painel = page.locator('#ct-suporte');
  await expect(painel).toBeVisible();
  await expect(painel.locator('summary')).toHaveCount(9);
  await painel.getByText('A mensagem aparece como "não entregue"').click();
  await expect(painel.getByText('Tentar de novo', { exact: false })).toBeVisible();
  for (const s of await painel.locator('summary').all()) expect((await s.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.keyboard.press('Escape');
  await expect(painel).toBeHidden();
});

test('/contatos: sem erros de console/CSP e sem atributo style= no HTML', async ({ page, request }) => {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e)));
  await abrir(page);
  await ativar(page);
  await novoContato(page, 'Console', '11 94444-3333');
  await anexarPeca(page, 'Ryzen 5 7600', 'AMD Ryzen 5 7600');
  await expect(page.locator('.ct-peca')).toBeVisible();
  expect(errors, errors.join('\n')).toEqual([]);
  const html = await (await request.get('/contatos')).text();
  expect(html).not.toMatch(/<[a-z][^>]*\sstyle=/i);
  expect(html).not.toMatch(/whats ?app|wa\.me/i);
});
