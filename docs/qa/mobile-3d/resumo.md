# Celular prático + 3D/animação para todos — 16/12/2026

Pedido do dono: "Melhore o site para que fique prático para o celular, a animação do site e 3D seja visível por
todos sem fazer quaisquer download na máquina."

Produção (Vercel, pública, sem login): https://techstorezubler.vercel.app — o mesmo site serve celular, tablet e
computador (layout responsivo). O projeto de teste `mobile-3d-vercel` era uma cópia do mesmo código e foi apagado
em 21/12/2026; as medições abaixo de 16/12 foram feitas nele.

## Antes × depois

| Métrica | Antes | Depois | Meta |
|---|---|---|---|
| Modo da home em 390 px (toque) | lite (poster, sem 3D) | completo: GSAP + explosão Three.js | 3D para todos |
| Modo da home em 768 px (toque) | lite | completo | 3D para todos |
| Lighthouse mobile `/` (Perf/A11y/BP/SEO) | 100/100/100/100 | 100/100/100/100 | ≥ 90 ✅ |
| Lighthouse mobile `/placas-de-video` | 100/100/100/100 | 100/100/100/100 | ≥ 90 ✅ |
| Lighthouse mobile `/produto/amd-ryzen-5-5500` | 100/100/100/100 | 100/100/100/100 | ≥ 90 ✅ |
| LCP / CLS / TBT `/` (produção) | 1355 ms / 0 / 0 | 1309 ms / 0 / 0 | ≤ 2500 / ≤ 0,1 ✅ |
| JS gzip `/` antes do 3D | 7,2 KB | 7,7 KB | ≤ 150 KB ✅ |
| JS gzip categoria / produto | 7,1 / 5,6 KB | 7,1 / 5,6 KB | ≤ 100 KB ✅ |
| Chunks sob demanda | GSAP 48,2 KB · three 163,3 KB | GSAP 48,1 KB · three 163,4 KB | three ≈ 150–250 KB ✅ |
| Modelo `gpu.glb` (rede) | 123 KB | 46 KB com brotli na Vercel | ≤ 2–3 MB ✅ |
| Controles < 44 px em 390 px (diagnóstico) | 47 na home, 111 na categoria | 0 (cards inteiros já eram clicáveis) | ≥ 44 px ✅ |
| Texto < 12 px em 390 px | 113 elementos na home, mín. 9,2 px | 0 | legível ✅ |
| Rolagem horizontal 390/768 | 0 | 0 | 0 ✅ |

Lighthouse "antes": `docs/qa/lighthouse.md` (commit e673f03). "Depois": `node tests/perf/lighthouse.mjs` com
`QA_BASE_URL=https://mobile-3d-vercel.vercel.app`. Sem a carga do three só no 1º scroll, a home caía para Perf 75–81
(TBT 0,8–1,4 s com CPU 4×): por isso o 3D no toque espera a pessoa rolar.

## O que mudou

- **Navegação com o polegar** (`TabBar.astro`): barra fixa embaixo (< 48em) com Início, Buscar, Monte seu PC e
  Carrinho (abre o drawer), com `safe-area-inset-bottom` (iPhone, `viewport-fit=cover`). O cabeçalho no celular fica
  só com a marca e a faixa rolável das 8 categorias (44 px de altura).
- **Alvos de toque**: token `--alvo-compacto` (32 px com mouse, 44 px no toque/celular) em botão sm, checkbox, range,
  rodapé, trilha, resultados da busca, chips de categoria e "Recomeçar".
- **Texto**: `--step--2` ≥ 12 px e `--step--1` ≥ 13 px; R$ e centavos do preço ≥ 12 px.
- **3D/animação no celular**: a largura não rebaixa mais o modo. Lite só com reduced-motion, ≤ 2 GB, ≤ 2 núcleos
  (só onde há `deviceMemory`; o Safari limita núcleos), sem WebGL2 com GPU (SwiftShader/llvmpipe = sem GPU), falha da
  stage ou FPS < ~14 depois de 3 quedas de DPR.
- **Palco estreito**: marcadores numerados sobre cada peça (os traços longos cruzavam a GPU em 390 px) e a legenda
  01–08 em ordem, em 2 colunas.
- **Fallback visual**: poster AVIF da vista explodida + legenda; com movimento permitido, a vista "abre" no scroll
  só com CSS (`animation-timeline: view()`), sem JS.
- **Nada para instalar**: tudo é servido pelo próprio site (fontes self-hosted, `gpu.glb`, posters AVIF/WebP); o teste
  `mobile.spec.ts` falha se a home pedir qualquer URL de outra origem.

## Testes Playwright

- Local (preview): suíte inteira, 4 projetos — 580 passaram; falhas restantes = 3 testes de selo de data em
  `dados.spec.ts` (falham igual no commit base e673f03: preços de 05/12 com relógio fixo; não tocados aqui).
- `mobile.spec.ts` (novo, 14 testes × projeto): sem overflow, alvos ≥ 44 px, texto ≥ 12 px, barra inferior e drawer,
  cards em 1 coluna, 3D com GPU (chromium-gpu: palco + canvas único + etiquetas acendendo) ou fallback (poster
  carregado + 8 peças), reduced-motion, nenhum asset externo, peso dos assets 3D.
- Produção (`QA_BASE_URL=https://mobile-3d-vercel.vercel.app`, mobile + smoke + home em chromium, chromium-gpu,
  firefox e webkit): **98/98 passaram**.
- 21/12/2026, no projeto único (`QA_BASE_URL=https://techstorezubler.vercel.app`): mobile + smoke + home **98/98** e
  `contatos.spec.ts` (inclui 390 px) **36/36**, nos 4 projetos.

## Screenshots (produção)

`docs/qa/mobile-3d/depois/`: `home-topo-{390,768,1440}.jpg`, `home-explosao-{390,768,1440}.jpg`,
`home-{390,768,1440}.jpg`, `categoria-{390,768,1440}.jpg`, `produto-{390,768,1440}.jpg`. O "antes" está em
`docs/qa/mobile-3d/antes/`. Nas capturas de página inteira a barra inferior (fixa) aparece no meio da imagem: é
efeito da captura.
