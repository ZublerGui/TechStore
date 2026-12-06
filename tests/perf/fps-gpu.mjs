// Dono: qa. FPS da home com GPU real (ANGLE/D3D11). Requer preview em QA_BASE_URL (padrão 4322).
// Uso: npx astro preview --port 4322 &  node tests/perf/fps-gpu.mjs
import { chromium } from '@playwright/test';
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-unsafe-swiftshader=false'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto((process.env.QA_BASE_URL ?? 'http://localhost:4322') + '/?fps&motion=completo');
await p.waitForTimeout(3000);
for (let i = 0; i < 30; i++) { await p.mouse.wheel(0, 500); await p.waitForTimeout(250); }
await p.waitForTimeout(1500);
const a = await p.evaluate(() => window.__motionFPS);
const gpu = await p.evaluate(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); const e = g?.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/d'; });
const med = (v) => v.length ? [...v].sort((x, y) => x - y)[Math.floor(v.length / 2)] : null;
const pgTodas = a.filter((x) => x.fonte === 'pagina'); const pg = pgTodas.some((x) => x.fase) ? pgTodas.filter((x) => x.fase === 'scroll') : pgTodas; const carga = pgTodas.filter((x) => x.fase === 'carga'), st = a.filter((x) => x.fonte === 'stage');
console.log(JSON.stringify({ gpu, n: a.length, paginaMediana: med(pg.map((x) => x.fps)), paginaP5min: Math.min(...pg.map((x) => x.p5 ?? 99)), longos: pg.reduce((s, x) => s + (x.longos ?? 0), 0), stageMediana: med(st.map((x) => x.fps)), stageMax: Math.max(...st.map((x) => x.fps)), carga: carga.map((x) => x.fps), janelasScroll: pg.length, dpr: Math.max(...a.map((x) => x.dpr)) }));
await b.close();
