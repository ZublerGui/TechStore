---
name: performance-budget
description: Metas de Core Web Vitals, orçamentos de JS e assets e o procedimento de medição (build, JS gzip por rota, Lighthouse mobile, screenshots 390/768/1440). Use ao medir, otimizar ou reportar desempenho.
allowed-tools: Bash(npm *) Bash(npx *)
---
# Orçamento de performance (seção 7 do briefing)

## Metas
- LCP ≤ 2,5 s · INP ≤ 200 ms · CLS ≤ 0,1 (p75). Laboratório: **Lighthouse mobile ≥ 90** em Performance.
- JS por rota de catálogo/produto ≤ **100 KB gzip**. Home antes do 3D ≤ **150 KB gzip**.
- Three.js em chunk separado via `import()` (≈ 150–250 KB gzip), só após LCP/viewport.
- Image sequence ≤ 8–12 MB desktop, metade no mobile. Modelo ≤ 2–3 MB.
- Imagens AVIF + WebP com `width`/`height`. Fontes self-hosted, `swap`, preload só da display.

## Procedimento
1. `npm run build` (avise o time: só um build por vez, `dist/` é compartilhado).
2. JS gzip por rota: para cada `dist/**/index.html`, colete os `<script src>` e `import` estáticos de `/_astro/*.js` e some o tamanho gzip (`node` + `zlib.gzipSync`). Reporte em tabela rota × KB. Chunks carregados por `import()` dinâmico contam à parte.
3. Peso de assets: `public/models`, `public/sequences`, `public/posters`, fontes em `dist/_astro/fonts`.
4. Servir: `npx astro preview --port 4322` (em background).
5. Lighthouse mobile: `npx lighthouse http://localhost:4322/<rota> --form-factor=mobile --only-categories=performance,accessibility --output=json --output-path=docs/qa/<marco>/lh-<rota>.json --chrome-flags="--headless=new"`. Rotas: `/`, uma categoria, um produto.
6. Screenshots com o Playwright MCP em 390, 768 e 1440 px (página inteira) → `docs/qa/<marco>/<rota>-<largura>.png`. Repita com `prefers-reduced-motion: reduce` emulado na home.
7. Relatório `docs/qa/<marco>/resumo.md`: números vs. metas, ✅/❌, e para cada ❌ o arquivo e o dono responsável.
