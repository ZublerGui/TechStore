// Prints do README (docs/prints/*.webp). Rode `npm run build` antes e depois `npm run prints`.
// `npm run prints -- home busca` refaz só os citados; QA_BASE_URL=https://… usa um site já no ar em vez do dist/.
// O 3D precisa de GPU de verdade: sem ela o site mostra o poster (por desenho) e o print 3D falha com aviso.
// Contatos: API interceptada e respondida em memória pelo mesmo serviço de produção; nomes e números são fictícios.
import { spawn } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import sharp from 'sharp';
import { tratarContatos } from '../src/lib/contatos/http.ts';
import { ArmazemMemoria, TelegramFalso } from '../src/lib/contatos/memoria.ts';
import { Servico } from '../src/lib/contatos/servico.ts';

const PORTA = 4387;
const BASE = (process.env['QA_BASE_URL'] ?? `http://localhost:${PORTA}`).replace(/\/$/, '');
const SAIDA = 'docs/prints';
const LIMITE = 300 * 1024;

interface Tela {
  nome: string;
  celular?: boolean;
  /** Altura da janela no desktop (padrão 810, 16:9). */
  altura?: number;
  preparar(page: Page): Promise<unknown>;
}

/** Montagem de exemplo, com as 8 categorias. */
const PECAS = {
  processadores: 'amd-ryzen-5-7600',
  'placas-mae': 'gigabyte-b650m-gaming-wifi-rev-1-0',
  'memoria-ram': 'kingston-fury-beast-32gb-2x16-ddr5-6000-cl40',
  'placas-de-video': 'nvidia-geforce-rtx-5070',
  armazenamento: 'kingston-nv3-1tb',
  fontes: 'msi-mag-a750gn-pcie5',
  coolers: 'thermalright-peerless-assassin-120',
  gabinetes: 'nzxt-h5-flow-preto',
};

const ir = (page: Page, rota: string) => page.goto(BASE + rota, { waitUntil: 'networkidle' });
const guardar = (page: Page, chave: string, valor: unknown) =>
  page.addInitScript(([k, v]) => localStorage.setItem(k!, v!), [chave, JSON.stringify(valor)]);

/** Rola até o elemento ficar logo abaixo do cabeçalho fixo. */
const rolarAte = (page: Page, seletor: string, topo: number) =>
  page.locator(seletor).first().evaluate((el, t) => scrollTo({ top: el.getBoundingClientRect().top + scrollY - t, behavior: 'instant' }), topo);

async function explosao(page: Page) {
  await ir(page, '/');
  const secao = page.locator('[data-capitulo="explosao"]');
  // no celular o three só é baixado depois do primeiro scroll
  await page.mouse.wheel(0, 300);
  await secao.evaluate((el) => scrollTo({ top: el.getBoundingClientRect().top + scrollY, behavior: 'instant' }));
  await page.waitForFunction(() => document.querySelector('[data-capitulo="explosao"]')?.classList.contains('is-3d'), null, { timeout: 20_000 })
    .catch(() => { throw new Error('o 3D não entrou: rode numa máquina com GPU'); });
  await page.waitForTimeout(5000); // a peça abre sozinha, por tempo
}

async function contatos(page: Page) {
  const tg = new TelegramFalso();
  const sv = new Servico(new ArmazemMemoria(), tg);
  let id = 1;
  await page.route('**/api/contatos**', async (route) => {
    const r = route.request();
    const resp = await tratarContatos(new Request(r.url(), { method: r.method(), headers: r.headers(), body: r.postData() ?? undefined }), sv);
    await route.fulfill({ status: resp.status, headers: Object.fromEntries(resp.headers), body: Buffer.from(await resp.arrayBuffer()) });
  });
  await ir(page, '/contatos');
  await page.getByLabel('Como você quer aparecer para os contatos?').fill('Visitante');
  await page.getByRole('button', { name: 'Ativar meus Contatos' }).click();
  await page.locator('.ct-grade').waitFor();
  const token = await page.evaluate(() => (JSON.parse(localStorage.getItem('techstore:contatos:conta:v1')!) as { token: string }).token);
  const ws = (await sv.autenticar(token))!;

  const conectar = async (nome: string, tel: string, chat: number) => {
    await page.getByRole('button', { name: 'Novo contato' }).click();
    await page.locator('#ct-nome').fill(nome);
    await page.getByLabel('Telefone').fill(tel);
    await page.getByRole('button', { name: 'Salvar contato' }).click();
    await page.locator('#ct-conv-t', { hasText: nome }).waitFor();
    const convite = (await sv.estado(ws)).contatos.find((c) => c.nome === nome)!.convite!;
    const from = { id: chat, first_name: nome };
    const receber = (extra: Record<string, unknown>) =>
      sv.atualizacao({ update_id: id++, message: { message_id: id, chat: { id: chat, type: 'private' }, from, date: 0, ...extra } });
    await receber({ text: `/start ${convite}` });
    await receber({ contact: { phone_number: `+55${tel.replace(/\D/g, '')}`, user_id: chat } });
    await page.locator('.ct-selo', { hasText: 'número confirmado' }).waitFor();
    return receber;
  };
  const escrever = async (texto: string) => {
    await page.locator('#ct-texto').fill(texto);
    await page.locator('#ct-texto').press('Enter');
    await page.locator('.ct-msg--eu', { hasText: texto }).waitFor();
  };

  const tecnica = await conectar('Técnico Exemplo', '11 90000-0001', 101);
  await tecnica({ text: 'Monto o PC no sábado, pode trazer as peças.' });
  const loja = await conectar('Loja Exemplo', '11 90000-0002', 102);
  await loja({ text: 'Temos o gabinete em estoque.' });
  const vendedor = await conectar('Vendedor Exemplo', '11 90000-0003', 103);
  await page.locator('.ct-tool[data-ferramenta="peca"]').click();
  await page.locator('#ct-busca-peca').fill('RX 9060 XT 16');
  await page.locator('.ct-resultado', { hasText: 'RX 9060 XT 16GB' }).first().click();
  await page.locator('.ct-msg .ct-peca').waitFor();
  await page.locator('.ct-tool[data-ferramenta="proposta"]').click();
  await page.locator('#ct-valor').fill('2000');
  await page.getByRole('button', { name: 'Enviar proposta' }).click();
  await page.locator('.ct-msg--eu .ct-prop').waitFor();
  await vendedor({ text: 'Fechado! Me manda um pix de sinal antes, tenho outro interessado.' });
  await page.locator('.ct-alerta').first().waitFor();
  await escrever('Prefiro pagar na entrega, em mãos.');
  await page.locator('#ct-texto').blur();
}

const TELAS: readonly Tela[] = [
  { nome: 'home', preparar: (p) => ir(p, '/') },
  { nome: 'explosao-3d', preparar: explosao },
  {
    nome: 'listagem',
    async preparar(p) {
      await ir(p, '/placas-de-video');
      await rolarAte(p, '.pcard', 76);
    },
  },
  { nome: 'produto', preparar: (p) => ir(p, '/produto/nvidia-geforce-rtx-5070') },
  {
    nome: 'monte-seu-pc',
    async preparar(p) {
      await guardar(p, 'techstore:monte:v1', { plataforma: 'amd', pecas: PECAS });
      await ir(p, '/monte-seu-pc');
      await p.locator('.mpc-res__valor').first().waitFor();
      await rolarAte(p, '[data-titulo-etapa]', 104);
    },
  },
  { nome: 'contatos', altura: 900, preparar: contatos },
  { nome: 'celular-explosao-3d', celular: true, preparar: explosao },
  { nome: 'celular-listagem', celular: true, preparar: (p) => ir(p, '/placas-de-video') },
];

async function fotografar(browser: Browser, tela: Tela) {
  const ctx = await browser.newContext({
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ...(tela.celular
      ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
      : { viewport: { width: 1440, height: tela.altura ?? 810 }, deviceScaleFactor: 1.5 }),
  });
  try {
    const page = await ctx.newPage();
    await tela.preparar(page);
    // fontes e imagens visíveis prontas, depois as animações de entrada
    await page.evaluate(async () => {
      await document.fonts.ready;
      const visiveis = [...document.images].filter((i) => { const r = i.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight; });
      await Promise.all(visiveis.map((i) => i.decode()));
    });
    await page.waitForTimeout(1500);
    const png = await page.screenshot();
    const destino = `${SAIDA}/${tela.nome}.webp`;
    for (let quality = 88; quality >= 50; quality -= 8) {
      await sharp(png).webp({ quality, effort: 6 }).toFile(destino);
      if ((await stat(destino)).size <= LIMITE) break;
    }
    console.log(`${destino}  ${Math.round((await stat(destino)).size / 1024)} KB`);
  } finally {
    await ctx.close();
  }
}

const pedidas = process.argv.slice(2);
const desconhecidas = pedidas.filter((n) => !TELAS.some((t) => t.nome === n));
if (desconhecidas.length) throw new Error(`Print desconhecido: ${desconhecidas.join(', ')}. Opções: ${TELAS.map((t) => t.nome).join(', ')}`);
const fila = TELAS.filter((t) => !pedidas.length || pedidas.includes(t.nome));

await mkdir(SAIDA, { recursive: true });
const servidor = process.env['QA_BASE_URL']
  ? undefined
  : spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'preview', '--port', String(PORTA)], { stdio: 'ignore' });
let browser: Browser | undefined;
try {
  for (let i = 0; !(await fetch(BASE).then((r) => r.ok, () => false)); i++) {
    if (i > 60) throw new Error(`${BASE} não respondeu (rodou npm run build?)`);
    await new Promise((r) => setTimeout(r, 500));
  }
  browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
  const b = browser;
  // três telas por vez: mais que isso disputa a GPU e atrasa o 3D
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let t = fila.shift(); t; t = fila.shift()) {
      const { nome } = t;
      await fotografar(b, t).catch((e: unknown) => { process.exitCode = 1; console.error(`${nome}: ${e instanceof Error ? e.message : String(e)}`); });
    }
  }));
} finally {
  await browser?.close();
  servidor?.kill();
}
