// Dono: qa. Lighthouse mobile contra o preview. Uso: node tests/perf/lighthouse.mjs [/rota ...]
// Requer `npm run build` e servidor em QA_BASE_URL (padrÃ£o: sobe `astro preview` na 4323).
import { spawn, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';

const PORT = 4323;
const base = process.env.QA_BASE_URL ?? `http://localhost:${PORT}`;
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/'];
let server;
if (!process.env.QA_BASE_URL) {
  server = spawn('npx', ['astro', 'preview', '--port', String(PORT)], { shell: true, stdio: 'ignore' });
  for (let i = 0; i < 60; i++) { try { if ((await fetch(base)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 500)); }
}
const chrome = await launch({ chromePath: chromium.executablePath(), chromeFlags: ['--headless=new', '--no-sandbox'] });
const rows = [];
const fails = [];
for (const r of routes) {
  const { lhr } = await lighthouse(base + r, { port: chrome.port, output: 'json', logLevel: 'error', formFactor: 'mobile' });
  const a = lhr.audits;
  const sc = (k) => Math.round((lhr.categories[k]?.score ?? 0) * 100);
  for (const c of ['accessibility','seo']) for (const ref of lhr.categories[c].auditRefs) { const au = a[ref.id]; if (au.score === 0 && au.scoreDisplayMode === 'binary') fails.push({ rota: r, id: ref.id, titulo: au.title, itens: (au.details?.items ?? []).slice(0, 5).map((i) => i.node?.snippet ?? i.node?.selector ?? JSON.stringify(i).slice(0, 120)) }); }
  rows.push({ rota: r, perf: sc('performance'), a11y: sc('accessibility'), bp: sc('best-practices'), seo: sc('seo'),
    lcp: Math.round(a['largest-contentful-paint'].numericValue), cls: +a['cumulative-layout-shift'].numericValue.toFixed(3),
    tbt: Math.round(a['total-blocking-time'].numericValue) });
}
chrome.kill();
if (server) spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
const md = ['# Lighthouse mobile', '', '| Rota | Perf | A11y | BP | SEO | LCP ms | CLS | TBT ms |', '|---|---|---|---|---|---|---|---|',
  ...rows.map((x) => `| ${x.rota} | ${x.perf} | ${x.a11y} | ${x.bp} | ${x.seo} | ${x.lcp} | ${x.cls} | ${x.tbt} |`)].join('\n');
console.log(md);
writeFileSync('docs/qa/lighthouse-fails.json', JSON.stringify(fails, null, 1));
writeFileSync('docs/qa/lighthouse.md', md + '\n');
process.exit(rows.some((x) => x.perf < 90 || x.lcp > 2500 || x.cls > 0.1) ? 1 : 0);

