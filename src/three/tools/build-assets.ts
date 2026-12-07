// `npm run build:assets` — gera os assets 3D do motion a partir do modelo PROCEDURAL. Dono: motion.
// Nunca importado por código de página (Playwright/sharp ficam fora do bundle).
//
//   1. GLB: criarGPU() → GLTFExporter (no Chromium) → gltfpack -cc -kn → public/models/gpu.glb (+ conferência)
//   2. Posters AVIF/WebP: GPU montada (LCP do cap. 00), GPU explodida e montagem final (fallbacks)
//   3. Sequência do capítulo 02: N quadros 1280×720 (desktop) e 640×360 (mobile), AVIF e WebP
//   4. src/three/ativos.gerado.json: contagem, dimensões e pesos (lido pelos componentes da home)
//
// Uso: node src/three/tools/build-assets.ts [--so=glb,posters,quadros] [--quadros=90] [--ss=2] [--gpu]
// O TS do modelo é servido ao Chromium com os tipos removidos (node:module stripTypeScriptTypes).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..', '..', '..');
const args = new Map<string, string | undefined>(
  process.argv.slice(2).map((a): [string, string | undefined] => {
    const [k, v] = a.replace(/^--/, '').split('=');
    return [k ?? '', v];
  }),
);
const so = new Set((args.get('so') ?? 'glb,posters,quadros').split(','));
const N_QUADROS = Number(args.get('quadros') ?? 90);
const SS = Number(args.get('ss') ?? 2);
const ORIGEM = 'http://ativos.local';

const pub = (...p: string[]) => join(raiz, 'public', ...p);
const tmp = join(tmpdir(), 'techstore-ativos');
mkdirSync(tmp, { recursive: true });

const MIME: Record<string, string> = { '.js': 'text/javascript', '.ts': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.wasm': 'application/wasm' };

const HTML = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/src/styles/tokens.css">
<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script>
</head><body><script type="module" src="/src/three/tools/pagina-render.ts"></script></body></html>`;

function kb(bytes: number) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function main() {
  const flagsGPU = args.has('gpu') ? ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  const browser = await chromium.launch({ args: flagsGPU });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(`[navegador ${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => console.error('[navegador] erro:', e.message));

  await page.route(`${ORIGEM}/**`, async (rota) => {
    const caminho = decodeURIComponent(new URL(rota.request().url()).pathname);
    if (caminho === '/' || caminho === '/index.html') return rota.fulfill({ contentType: 'text/html', body: HTML });
    const arquivo = caminho.startsWith('/public/') ? join(raiz, caminho) : join(raiz, caminho.slice(1));
    if (!arquivo.startsWith(raiz) || !existsSync(arquivo)) return rota.fulfill({ status: 404, body: 'não encontrado' });
    const ext = extname(arquivo);
    let corpo: string | Buffer = readFileSync(arquivo);
    if (ext === '.ts') corpo = stripTypeScriptTypes(corpo.toString('utf8'), { mode: 'strip' });
    return rota.fulfill({ contentType: MIME[ext] ?? 'application/octet-stream', body: corpo });
  });

  await page.goto(`${ORIGEM}/`);
  await page.waitForFunction(() => document.title === 'pronto', null, { timeout: 60_000 });
  const info = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'desconhecido';
  });
  console.log(`renderizador: ${info}`);

  const relatorio: Record<string, unknown> = {};

  // ── 1. GLB ──────────────────────────────────────────────────────────────────────────────
  if (so.has('glb')) {
    const r = await page.evaluate(() => (window as any).__ativos.exportarGLB());
    const bruto = join(tmp, 'gpu-bruto.glb');
    writeFileSync(bruto, Buffer.from(r.base64, 'base64'));
    mkdirSync(pub('models'), { recursive: true });
    const saida = pub('models', 'gpu.glb');
    // -cc: compressão meshopt (decoder no loader) · -kn: preserva os nomes das partes.
    // -tc (KTX2) não se aplica: o modelo não tem texturas (cor vem dos tokens em runtime).
    execFileSync(process.execPath, [join(raiz, 'node_modules', 'gltfpack', 'cli.js'), '-i', bruto, '-o', saida, '-cc', '-kn', '-km'], { stdio: 'inherit' });
    const conf = await page.evaluate((u) => (window as any).__ativos.conferirGLB(u), `${ORIGEM}/public/models/gpu.glb`);
    relatorio['glb'] = { bruto: statSync(bruto).size, final: statSync(saida).size, trianguloGerados: r.triangulos, ...conf };
    console.log(`GLB: ${kb(statSync(bruto).size)} → ${kb(statSync(saida).size)} · ${conf.triangulos} triângulos · partes ${conf.partes.length}/${r.partes.length} · instanced ${conf.instanced}`);
    if (conf.faltando.length) throw new Error(`partes sem nome no GLB: ${conf.faltando.join(', ')}`);
  }

  // ── 2. Posters ──────────────────────────────────────────────────────────────────────────
  async function salvar(dataURL: string, base: string, larguras: number[], w: number, h: number, alfa: boolean) {
    const png = Buffer.from(dataURL.split(',')[1]!, 'base64');
    const pesos: Record<string, number> = {};
    for (const lw of larguras) {
      const lh = Math.round((lw * h) / w);
      const img = sharp(png).resize(lw, lh, { kernel: 'lanczos3' });
      const avif = `${base}-${lw}.avif`;
      const webp = `${base}-${lw}.webp`;
      await img.clone().avif({ quality: alfa ? 58 : 52, effort: 6, chromaSubsampling: '4:2:0' }).toFile(avif);
      await img.clone().webp({ quality: 78, alphaQuality: 80, effort: 6 }).toFile(webp);
      pesos[`${lw}.avif`] = statSync(avif).size;
      pesos[`${lw}.webp`] = statSync(webp).size;
    }
    return pesos;
  }

  // --so=explodida: só o poster da vista explodida (o da abertura e o da montagem ficam como estão)
  if (so.has('posters') || so.has('explodida')) {
    mkdirSync(pub('posters'), { recursive: true });
    const W = 1200;
    const H = 900;
    const todos = so.has('posters');
    const explodida = await page.evaluate(([w, h]) => (window as any).__ativos.posterGPU(1, w, h, true), [W * SS, H * SS]);
    const p: Record<string, unknown> = {
      'gpu-explodida': await salvar(explodida, pub('posters', 'gpu-explodida'), [640, 1200], W, H, true),
    };
    if (todos) {
      const hero = await page.evaluate(([w, h]) => (window as any).__ativos.posterGPU(0.06, w, h, false), [W * SS, H * SS]);
      const final = await page.evaluate(([w, h]) => (window as any).__ativos.quadroMontagem(1, w, h), [1280 * SS, 720 * SS]);
      p['gpu-hero'] = await salvar(hero, pub('posters', 'gpu-hero'), [640, 1200], W, H, true);
      p['montagem-final'] = await salvar(final, pub('posters', 'montagem-final'), [640, 1280], 1280, 720, false);
    }
    relatorio['posters'] = p;
    console.log('posters:', JSON.stringify(relatorio['posters']));
  }

  // ── 3. Sequência do capítulo 02 ─────────────────────────────────────────────────────────
  if (so.has('quadros')) {
    const dir = pub('sequences', 'montagem');
    rmSync(dir, { recursive: true, force: true });
    for (const s of ['d', 'm']) mkdirSync(join(dir, s), { recursive: true });
    const tot = { 'd.avif': 0, 'd.webp': 0, 'm.avif': 0, 'm.webp': 0 } as Record<string, number>;
    for (let i = 0; i < N_QUADROS; i++) {
      const t = i / (N_QUADROS - 1);
      const url = await page.evaluate(([tt, w, h]) => (window as any).__ativos.quadroMontagem(tt, w, h), [t, 1280 * SS, 720 * SS]);
      const png = Buffer.from(url.split(',')[1]!, 'base64');
      const nome = String(i + 1).padStart(3, '0');
      for (const [s, w, h] of [['d', 1280, 720], ['m', 640, 360]] as const) {
        const img = sharp(png).resize(w, h, { kernel: 'lanczos3' });
        const a = join(dir, s, `${nome}.avif`);
        const b = join(dir, s, `${nome}.webp`);
        await img.clone().avif({ quality: s === 'd' ? 58 : 52, effort: 5 }).toFile(a);
        await img.clone().webp({ quality: s === 'd' ? 74 : 70, effort: 5 }).toFile(b);
        tot[`${s}.avif`]! += statSync(a).size;
        tot[`${s}.webp`]! += statSync(b).size;
      }
      if ((i + 1) % 10 === 0) console.log(`quadros: ${i + 1}/${N_QUADROS}`);
    }
    relatorio['quadros'] = { n: N_QUADROS, totais: tot };
    console.log('sequência (total por conjunto):', Object.fromEntries(Object.entries(tot).map(([k, v]) => [k, kb(v)])));
  }

  await browser.close();

  // ── 4. Manifesto para os componentes ────────────────────────────────────────────────────
  const manifesto = join(raiz, 'src', 'three', 'ativos.gerado.json');
  const anterior = existsSync(manifesto) ? JSON.parse(readFileSync(manifesto, 'utf8')) : {};
  const contar = (s: string, ext: string) => {
    const d = pub('sequences', 'montagem', s);
    return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(ext)).reduce((acc, f) => acc + statSync(join(d, f)).size, 0) : 0;
  };
  const nQuadros = existsSync(pub('sequences', 'montagem', 'd')) ? readdirSync(pub('sequences', 'montagem', 'd')).filter((f) => f.endsWith('.avif')).length : 0;
  const novo = {
    ...anterior,
    geradoEm: new Date().toLocaleDateString('sv-SE'),
    modelo: { url: '/models/gpu.glb', bytes: existsSync(pub('models', 'gpu.glb')) ? statSync(pub('models', 'gpu.glb')).size : 0, ...(relatorio['glb'] ? { triangulos: (relatorio['glb'] as any).triangulos } : anterior.modelo ?? {}) },
    sequencia: {
      quadros: nQuadros,
      d: { largura: 1280, altura: 720, bytes: { avif: contar('d', '.avif'), webp: contar('d', '.webp') } },
      m: { largura: 640, altura: 360, bytes: { avif: contar('m', '.avif'), webp: contar('m', '.webp') } },
    },
  };
  writeFileSync(manifesto, JSON.stringify(novo, null, 2) + '\n');
  writeFileSync(join(tmp, 'relatorio.json'), JSON.stringify(relatorio, null, 2));
  console.log(`manifesto: ${manifesto}`);
  console.log(`relatório: ${join(tmp, 'relatorio.json')}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
