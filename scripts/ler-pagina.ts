// Leitura pontual de UMA página pública (C3/C4). Não grava nada: imprime o resultado para o humano/agente decidir.
// Uso: node scripts/ler-pagina.ts <url> [--texto] [--filtro regex]
// Regras: Chromium isolado do Playwright (sem perfil, sem login, user-agent padrão), robots.txt respeitado,
// uma página por execução, pausa antes de navegar. Desafio/CAPTCHA/403 → para e avisa; nunca contorna.
import { chromium } from '@playwright/test';

const PAUSA_MS = 4000;
const [, , alvo, ...flags] = process.argv;
if (!alvo) {
  console.error('uso: node scripts/ler-pagina.ts <url> [--texto] [--filtro regex]');
  process.exit(2);
}
const url = new URL(alvo);
const mostrarTexto = flags.includes('--texto');
const iFiltro = flags.indexOf('--filtro');
const filtro = iFiltro >= 0 && flags[iFiltro + 1] ? new RegExp(flags[iFiltro + 1]!, 'gi') : null;

/** Regras `User-agent: *` do robots.txt → lista de [allow|disallow, padrão]. */
function regrasGlobais(robots: string): { tipo: 'allow' | 'disallow'; padrao: string }[] {
  const regras: { tipo: 'allow' | 'disallow'; padrao: string }[] = [];
  let aplica = false;
  let emCabecalho = false;
  for (const bruta of robots.split(/\r?\n/)) {
    const linha = bruta.replace(/#.*/, '').trim();
    if (!linha) continue;
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(linha);
    if (!m) continue;
    const chave = m[1]!.toLowerCase();
    const valor = m[2]!.trim();
    if (chave === 'user-agent') {
      if (!emCabecalho) aplica = false;
      if (valor === '*') aplica = true;
      emCabecalho = true;
    } else {
      emCabecalho = false;
      if (aplica && (chave === 'allow' || chave === 'disallow') && valor) regras.push({ tipo: chave, padrao: valor });
    }
  }
  return regras;
}

function casa(padrao: string, caminho: string): boolean {
  const fim = padrao.endsWith('$');
  const re = new RegExp('^' + padrao.replace(/\$$/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + (fim ? '$' : ''));
  return re.test(caminho);
}

/** Regra mais específica (padrão mais longo) vence; empate favorece allow. */
function permitido(regras: ReturnType<typeof regrasGlobais>, caminhoComQuery: string): { ok: boolean; regra?: string } {
  let melhor: { tipo: string; padrao: string } | null = null;
  for (const r of regras) {
    if (!casa(r.padrao, caminhoComQuery)) continue;
    if (!melhor || r.padrao.length > melhor.padrao.length || (r.padrao.length === melhor.padrao.length && r.tipo === 'allow')) melhor = r;
  }
  return melhor && melhor.tipo === 'disallow' ? { ok: false, regra: `Disallow: ${melhor.padrao}` } : { ok: true, regra: melhor ? `Allow: ${melhor.padrao}` : undefined };
}

const navegador = await chromium.launch({ headless: true });
try {
  const ctx = await navegador.newContext({ locale: 'pt-BR' });
  const pagina = await ctx.newPage();

  // 1) robots.txt do domínio
  const respRobots = await pagina.request.get(`${url.origin}/robots.txt`);
  console.log(`robots.txt: HTTP ${respRobots.status()}`);
  if (respRobots.ok()) {
    const v = permitido(regrasGlobais(await respRobots.text()), url.pathname + url.search);
    console.log(`robots.txt para ${url.pathname + url.search}: ${v.ok ? 'PERMITIDO' : 'PROIBIDO'}${v.regra ? ` (${v.regra})` : ''}`);
    if (!v.ok) {
      console.log('NÃO LIDO: robots.txt proíbe. Valor fica como está.');
      process.exitCode = 3;
    }
  } else if (respRobots.status() === 404 || respRobots.status() === 410) {
    console.log('robots.txt ausente (404/410): sem restrições declaradas.');
  } else {
    console.log('robots.txt inacessível: não leio.');
    process.exitCode = 3;
  }

  if (!process.exitCode) {
    await new Promise((r) => setTimeout(r, PAUSA_MS));
    const resp = await pagina.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await pagina.waitForTimeout(2500);
    const status = resp?.status() ?? 0;
    const titulo = await pagina.title();
    const texto = (await pagina.evaluate(() => document.body?.innerText ?? '')).replace(/[ \t]+\n/g, '\n');
    const desafio = status === 403 || status === 429 || /captcha|just a moment|verifying you are human|access denied|attention required|checking your browser/i.test(`${titulo}\n${texto.slice(0, 1500)}`);
    console.log(`HTTP ${status} | título: ${titulo}`);
    if (desafio) {
      console.log('BLOQUEIO/DESAFIO detectado: parei neste domínio. Não contornar; valor fica como está.');
      process.exitCode = 4;
    } else {
      const jsonld = await pagina.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent ?? '').filter(Boolean));
      // Só campos de oferta do JSON-LD (a descrição é longa e irrelevante).
      const ofertas = jsonld.flatMap((j) => j.match(/"(price|lowPrice|highPrice|priceCurrency|availability|seller)"\s*:\s*("[^"]*"|\{[^}]*\}|[\d.]+)/g) ?? []);
      console.log('JSON-LD (oferta):\n' + (ofertas.join('\n') || '(sem campos de oferta)'));
      const re = filtro ?? /R\$\s?[\d.]+,\d{2}[^\n]{0,80}|[^\n]*(indispon|esgotad|avise-me|pré-venda|pre-venda)[^\n]*/gi;
      const achados = [...new Set((texto.match(re) ?? []).map((s) => s.trim()))].slice(0, 40);
      console.log('Trechos:\n' + (achados.join('\n') || '(nenhum)'));
      if (mostrarTexto) console.log('--- TEXTO ---\n' + texto.slice(0, 8000));
    }
  }
} finally {
  await navegador.close();
}
