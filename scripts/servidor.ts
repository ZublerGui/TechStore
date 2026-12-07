/**
 * Servidor estático de produção para o site publicado no próprio PC (sem dependências).
 * Uso: node scripts/servidor.ts [pasta]   (padrão: %LOCALAPPDATA%/TechStore/site, gerada por `npm run publicar:local`)
 * Variáveis: PORTA (padrão 8080), HOST (padrão 127.0.0.1: só o túnel do Tailscale Funnel acessa).
 *
 * - Rotas do Astro em formato diretório: /busca → /busca/index.html (sem redirecionar).
 * - /_astro/* tem hash no nome → cache imutável de 1 ano; o resto revalida (Last-Modified/304).
 * - Brotli ou gzip para texto, com cache em memória por arquivo + mtime.
 * - 404 → 404.html com status 404. Bloqueia path traversal. Só GET/HEAD.
 */
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { readFileSync, statSync, existsSync } from 'node:fs';
import type { Stats } from 'node:fs';
import { join, resolve, extname, sep } from 'node:path';
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';

const RAIZ = resolve(process.argv[2] ?? process.env['SITE_DIR'] ?? join(process.env['LOCALAPPDATA'] ?? '.', 'TechStore', 'site'));
const PORTA = Number(process.env['PORTA'] ?? 8080);
const HOST = process.env['HOST'] ?? '127.0.0.1';

if (!existsSync(join(RAIZ, 'index.html'))) {
  console.error(`[servidor] ${RAIZ} não tem index.html. Rode "npm run publicar:local" antes.`);
  process.exit(1);
}

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};
const COMPRIMIVEL = new Set(['.html', '.css', '.js', '.mjs', '.json', '.txt', '.xml', '.svg', '.wasm']);

const SEGURANCA: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // O CSP completo vem no <meta> de cada página; frame-ancestors só funciona como cabeçalho.
  'Content-Security-Policy': "frame-ancestors 'none'",
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000',
};

interface Entrada { mtime: number; corpo: Buffer; br?: Buffer; gz?: Buffer }
const cache = new Map<string, Entrada>();

function localizar(pathname: string): { arquivo: string; info: Stats } | null {
  let caminho: string;
  try {
    caminho = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (caminho.includes('\0')) return null;
  const alvo = resolve(RAIZ, `.${caminho}`);
  if (alvo !== RAIZ && !alvo.startsWith(RAIZ + sep)) return null;
  for (const candidato of [alvo, join(alvo, 'index.html'), `${alvo}.html`]) {
    try {
      const info = statSync(candidato);
      if (info.isFile()) return { arquivo: candidato, info };
    } catch {
      /* tenta o próximo */
    }
  }
  return null;
}

function ler(arquivo: string, info: Stats): Entrada {
  const atual = cache.get(arquivo);
  if (atual && atual.mtime === info.mtimeMs) return atual;
  const nova: Entrada = { mtime: info.mtimeMs, corpo: readFileSync(arquivo) };
  cache.set(arquivo, nova);
  return nova;
}

function enviar(req: IncomingMessage, res: ServerResponse, arquivo: string, info: Stats, status: number): void {
  const ext = extname(arquivo).toLowerCase();
  const entrada = ler(arquivo, info);
  const cabecalhos: Record<string, string> = {
    ...SEGURANCA,
    'Content-Type': TIPOS[ext] ?? 'application/octet-stream',
    'Last-Modified': info.mtime.toUTCString(),
    'Cache-Control': arquivo.includes(`${sep}_astro${sep}`) ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
    Vary: 'Accept-Encoding',
  };

  const desde = req.headers['if-modified-since'];
  if (status === 200 && desde && Math.floor(info.mtimeMs / 1000) <= Math.floor(Date.parse(desde) / 1000)) {
    res.writeHead(304, cabecalhos).end();
    return;
  }

  let corpo = entrada.corpo;
  const aceita = String(req.headers['accept-encoding'] ?? '');
  if (COMPRIMIVEL.has(ext) && corpo.length > 1024) {
    if (/\bbr\b/.test(aceita)) {
      entrada.br ??= brotliCompressSync(corpo, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
      corpo = entrada.br;
      cabecalhos['Content-Encoding'] = 'br';
    } else if (/\bgzip\b/.test(aceita)) {
      entrada.gz ??= gzipSync(corpo, { level: 9 });
      corpo = entrada.gz;
      cabecalhos['Content-Encoding'] = 'gzip';
    }
  }
  cabecalhos['Content-Length'] = String(corpo.length);
  res.writeHead(status, cabecalhos);
  res.end(req.method === 'HEAD' ? undefined : corpo);
}

const servidor = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...SEGURANCA, Allow: 'GET, HEAD' }).end();
    return;
  }
  const { pathname } = new URL(req.url ?? '/', 'http://local');
  const achado = localizar(pathname);
  if (achado) {
    enviar(req, res, achado.arquivo, achado.info, 200);
    return;
  }
  const naoAchado = join(RAIZ, '404.html');
  if (existsSync(naoAchado)) enviar(req, res, naoAchado, statSync(naoAchado), 404);
  else res.writeHead(404, SEGURANCA).end('404');
});

servidor.listen(PORTA, HOST, () => {
  console.log(`[servidor] ${new Date().toISOString()} servindo ${RAIZ} em http://${HOST}:${PORTA}`);
});
