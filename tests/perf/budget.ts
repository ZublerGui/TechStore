// Dono: qa. Orçamento por rota sobre dist/ (rode `npm run build` antes).
// Uso: node tests/perf/budget.ts [--json] [--out docs/qa/budget.md]
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join, relative, extname, dirname } from 'node:path';

const DIST = join(process.cwd(), 'dist');
const KB = 1024;
const BS = String.fromCharCode(92);
// Seção 7: JS ≤ 100 KB gzip por rota de loja; home ≤ 150 KB antes do 3D.
const JS_BUDGET_SHOP = 100 * KB;
const JS_BUDGET_HOME = 150 * KB;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const gz = (p: string) => gzipSync(readFileSync(p), { level: 9 }).length;
const route = (f: string) => f.endsWith('404.html') ? '/404' : '/' + relative(DIST, dirname(f)).replaceAll(BS, '/');

if (!existsSync(DIST)) { console.error('dist/ não existe: rode npm run build'); process.exit(2); }

const files = walk(DIST);
const htmls = files.filter((f) => f.endsWith('.html') && !f.endsWith('404.html') || f.endsWith('404.html'));
const rows = htmls.map((f) => {
  const html = readFileSync(f, 'utf8');
  const refs = new Set<string>();
  for (const m of html.matchAll(/(?:src|href)="(\/[^"#?]+\.(?:js|mjs|css))"/g)) refs.add(m[1]);
  let js = 0, css = 0;
  const seenJs: string[] = [];
  const walkJs = (u: string) => {
    if (seenJs.includes(u)) return;
    const p = join(DIST, u);
    if (!existsSync(p)) return;
    seenJs.push(u);
    js += gz(p);
    // imports estáticos relativos entre chunks
    for (const m of readFileSync(p, 'utf8').matchAll(/from\s*"(\.[^"]+\.js)"|import\s*"(\.[^"]+\.js)"/g)) {
      walkJs('/' + join(dirname(u), m[1] ?? m[2]!).replaceAll(BS, '/').replace(/^\/+/, ''));
    }
  };
  for (const u of refs) {
    if (/\.css$/.test(u)) { const p = join(DIST, u); if (existsSync(p)) css += gz(p); }
    else walkJs(u);
  }
  let inlineJs = 0, inlineCss = 0;
  for (const m of html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)) inlineJs += gzipSync(m[1]!).length;
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) inlineCss += gzipSync(m[1]!).length;
  return { route: route(f) || '/', htmlGz: gz(f), jsGz: js + inlineJs, cssGz: css + inlineCss, scripts: seenJs.length };
});

const byExt: Record<string, { n: number; raw: number }> = {};
for (const f of files) {
  const e = extname(f) || '(sem)';
  (byExt[e] ??= { n: 0, raw: 0 }).n++;
  byExt[e]!.raw += statSync(f).size;
}
const heavy = files.map((f) => ({ f: relative(DIST, f).replaceAll(BS, '/'), s: statSync(f).size }))
  .filter((x) => x.s > 300 * KB).sort((a, b) => b.s - a.s);

const kb = (n: number) => (n / KB).toFixed(1) + ' KB';
let fail = 0;
const lines = ['# Orçamento por rota (gzip)', '', '| Rota | HTML | JS | CSS | Limite JS | OK |', '|---|---|---|---|---|---|'];
for (const r of rows.sort((a, b) => a.route.localeCompare(b.route))) {
  const lim = r.route === '/' ? JS_BUDGET_HOME : JS_BUDGET_SHOP;
  const ok = r.jsGz <= lim;
  if (!ok) fail++;
  lines.push(`| ${r.route} | ${kb(r.htmlGz)} | ${kb(r.jsGz)} | ${kb(r.cssGz)} | ${kb(lim)} | ${ok ? 'sim' : 'NÃO'} |`);
}
lines.push('', '## Assets por tipo (bruto)', '', '| Tipo | Arquivos | Tamanho |', '|---|---|---|');
for (const [e, v] of Object.entries(byExt).sort((a, b) => b[1].raw - a[1].raw)) lines.push(`| ${e} | ${v.n} | ${kb(v.raw)} |`);
const seqDir = join(DIST, 'sequences');
if (existsSync(seqDir)) {
  const total = walk(seqDir).reduce((s, f) => s + statSync(f).size, 0);
  const ok = total <= 12 * 1024 * KB;
  if (!ok) fail++;
  lines.push('', `Sequência de imagens: ${(total / KB / KB).toFixed(2)} MB (limite 12 MB desktop): ${ok ? 'OK' : 'NÃO'}`);
}
if (heavy.length) { lines.push('', '## Arquivos > 300 KB', ''); for (const h of heavy) lines.push(`- ${h.f}: ${kb(h.s)}`); }
const out = lines.join('\n');
console.log(out);
const i = process.argv.indexOf('--out');
if (i > 0) writeFileSync(process.argv[i + 1]!, out + '\n');
process.exit(fail ? 1 : 0);
