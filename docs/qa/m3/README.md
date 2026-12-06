# QA M3 — verificação final

Build limpo em `dist/` (92 páginas), preview na porta 4322, `node_modules` atual. Regressão feita depois da mudança do design no BaseLayout (fallback mono com métricas ajustadas, `<style>` inline com hash de CSP). Home aprovada pelo design. Nenhuma falha aberta; uma observação do WebKit abaixo.

## Ciclo (seção 12)
| Etapa | Resultado |
|---|---|
| `npm run check` | 0 erros, 0 avisos, 0 hints |
| `npm run validate:catalog` | OK, 78 produtos nas 8 categorias |
| `npm run test:unit` | 67/67 |
| `npm run build` | 92 páginas |
| `npm run test:e2e` | 407 verdes, 37 pulados, 0 falhas (Chromium, Firefox, WebKit) |

### Os 37 pulados (nenhum esconde falha)
- 27: `shots.spec.ts` (9 por navegador). Só rodam com `QA_SHOTS=<marco>` e só no Chromium.
- 2 + 2: CLS a 390 px com rede lenta e CPU 4x (`dados.spec.ts` e `m1.spec.ts`), pulados no Firefox e WebKit porque usam CDP.
- 2: FPS (`q5.spec.ts`), pulado no Firefox e WebKit (medidor e WebGL por software só são úteis no Chromium).
- 2: perda de contexto WebGL (`WEBGL_lose_context`), pulado no Firefox e WebKit.
- 2: foco do drawer e filtros por teclado no WebKit, onde o Tab não percorre links e botões sem a preferência de teclado do Safari.

## Orçamento (gzip)
| Rota | JS | CSS | HTML | Limite JS |
|---|---|---|---|---|
| `/` | 6,7 KB (antes do 3D) | 13,9 KB | 11,3 KB | 150 KB |
| `/processadores` | 6,7 KB | 13,1 KB | 9,8 KB | 100 KB |
| `/produto/amd-ryzen-5-5500` | 5,2 KB | 11,4 KB | 7,7 KB | 100 KB |
| `/carrinho` | 8,1 KB | 9,4 KB | 4,2 KB | 100 KB |
| `/busca` | 6,6 KB | 11,2 KB | 4,8 KB | 100 KB |
| `/sobre-os-precos` | 5,2 KB | 9,6 KB | 6,0 KB | 100 KB |

Chunk do Three ~162 KB e `completo` ~49 KB: só depois do LCP, no desktop. Sequência de imagens 4,65 MB (limite 12 MB), posters 260 KB, `gpu.glb` 124 KB.

## Lighthouse mobile
| Rota | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 | 1,35 s | 0 | 91 ms |
| `/placas-de-video` | 100 | 100 | 100 | 100 | 1,43 s | 0 | 32 ms |
| `/produto/amd-ryzen-5-5500` | 100 | 100 | 100 | 100 | 1,36 s | 0 | 0 |
| `/carrinho` | 99 | 100 | 100 | 63 | 1,96 s | 0,02 | 0 |
| `/busca?q=ryzen` | 100 | 100 | 100 | 63 | 1,36 s | 0 | 1 ms |
| `/sobre-os-precos` | 100 | 100 | 100 | 100 | 0,90 s | 0 | 0 |

SEO 63 em carrinho e busca é o `noindex` (esperado). CLS a 390 px com rede 1,6 Mbps, CPU 4x e sem cache: 0,0000 em listagem, produto, busca e carrinho.

## Fontes (mudança do BaseLayout)
- `--font-mono` começa com `"TS Mono"` e inclui `"TS Mono Reserva"` em home, produto e listagem; só 2 woff2 distintos por página; sem download duplicado no Chromium e no Firefox. Sem violação de CSP.
- **Observação (WebKit, sem tarefa bloqueante):** o mesmo arquivo da Anybody (`acb85d2f9b336c40.woff2`) é requisitado 2 vezes no WebKit (preload e uso da fonte não são reaproveitados). São 3 requests para 2 arquivos. Dono: design/lead, a critério deles (o preload usa `crossorigin`?).

## Q5 — vidro, 3D e FPS
- `url(#liquid-glass)` e `html.liquid-ok` só no Chromium; Firefox e WebKit usam as camadas (blur + tinta escura). O CSS declara `@supports not backdrop-filter`, `prefers-reduced-transparency` e o mobile sem blur em cards.
- No máximo 3 elementos com `backdrop-filter` visíveis por viewport em 390 e 768 px, em home, categoria, produto, carrinho e busca. Canvas e etiquetas 3D não têm `backdrop-filter`.
- 3D desligado (modo `lite`, sem three/GSAP/glb/sequência, sem pin, poster e texto visíveis) em: viewport ≤ 768 px, reduced-motion, `hardwareConcurrency` ≤ 4 e `deviceMemory` ≤ 4. Um único canvas WebGL no modo completo; todos os canvases `aria-hidden`.
- Sem WebGL: poster, sem pin da explosão, sem `gpu.glb`, sem erro de página (3 navegadores). Perda de contexto WebGL (Chromium): o capítulo perde `.is-3d`, o pin some e o poster volta. O pin que resta no modo completo é o da montagem (sequência 2D).
- FPS com GPU real (`node tests/perf/fps-gpu.mjs`, ANGLE/D3D11, NVIDIA RTX 4050 Laptop, 1440x900, build, só janelas com `fase === 'scroll'`): página mediana 60 fps, pior p5 59,5; stage mediana 31 fps (máx. 31, teto de 30 respeitado); DPR 1; 2 tarefas longas no total. A carga é medida à parte (`fase === 'carga'`): 28 fps na 1ª janela, antes do 1º scroll. Depois da correção do motion (inicialização da stage adiada), a janela de p5 4,6 fps da rodada anterior deixou de existir. Em SwiftShader (headless padrão) os números são piores e não valem como aparelho.
- **Limitação:** Firefox e WebKit headless no Windows não pintam `backdrop-filter`. Só o estilo computado é validado; a conferência visual do blur depende de navegador real.

## Build sem CSS (risco relatado pelo motion)
Não reproduzido no build limpo: todo HTML de `dist/` referencia folhas de estilo existentes e não vazias, e todas as rotas amostradas mais o 404 renderizam com o fundo `--bg-0`. A suspeita é de builds simultâneos de teammates disputando o `dist/`.

## Dados e acessibilidade
- Regras da seção 8 verificadas por teste: todo preço com loja, link e "preço consultado em DD/MM/AAAA"; `rel="noopener"`; null = "preço não encontrado" (nunca R$ 0,00); compatibilidade com dado null = "não foi possível checar"; carrinho com loja sem preço e com loja parcial ("incompleto").
- Selo "pode estar desatualizado" decidido no relógio do cliente, testado com `page.clock`: 20/12/2026 → selo sem rebuild; 06/12/2026 → só preços com mais de 7 dias. Cobre listagem, produto, busca, carrinho e capítulo 04 da home.
- Teclado (skip link, foco visível, nome acessível, drawer com foco devolvido), reduced-motion (sem animação rodando), rótulo no nome (2.5.3) e alvos ≥ 24 px (2.5.8) em home e páginas de loja.
- Ordem das `@layer` e CSP (sem `style=`, sem violações no console) em todas as rotas.

## Falhas por dono
Nenhuma aberta. Corrigidas durante o M2/M3: ordenação fora do `<form>`, foco do drawer no WebKit, CLS da busca e do produto, 2.5.3, alvos de toque, CSP com WASM, overflow da home, h1/meta description, ordem das `@layer`, selo de desatualizado em runtime, notas internas no catálogo.

## Screenshots (JPEG, 4,1 MB, 42 arquivos)
`docs/qa/m3/`, cada um em 390, 768 e 1440, regravados depois da mudança do BaseLayout: `home-topo`, `home-01-explosao`, `home-02-montagem`, `home-03-camadas`, `home-05-menor-preco`, `placas-de-video`, `produto-precos`, `carrinho` (3 itens), `busca-ryzen`; estados: `listagem-vazia`, `produto-esgotado`, `carrinho-vazio`, `busca-sem-resultado`, `404`. Para regerar: `QA_SHOTS=m3 npx playwright test shots --project=chromium`.
