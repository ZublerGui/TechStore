# QA M2 — verificação completa

Build limpo em `dist/` (92 páginas), preview na porta 4322, `node_modules` atual.

## Ciclo (seção 12)
| Etapa | Resultado |
|---|---|
| `npm run check` | 0 erros, 0 avisos, 0 hints (106 arquivos) |
| `npm run validate:catalog` | OK, 78 produtos nas 8 categorias |
| `npm run test:unit` | 60/60 |
| `npm run build` | 92 páginas |
| `npm run test:e2e` | 267 verdes, 6 pulados, 0 falhas (Chromium, Firefox, WebKit) |

Cobertura e2e: smoke e ordem das `@layer`; tokens e contraste; fluxo categoria → filtro (URL) → ordenação → produto → carrinho → reload; carrinho com loja sem preço e com loja parcial; busca (acento, caixa, índice); regras de dados (loja + link + data, "preço não encontrado", selo > 7 dias, compat null); teclado, foco, aria-live, drawer, label in name, alvos ≥ 24 px, reduced-motion nas rotas da loja e na home; modos da home (lite no mobile e com reduced-motion, 3D no desktop, um canvas WebGL); varredura de CSP, console e overflow em todas as rotas.

## Orçamento (gzip)
| Rota | JS | CSS | HTML | Limite JS |
|---|---|---|---|---|
| `/` | 6,2 KB (antes do 3D) | 13,9 KB | 12,6 KB | 150 KB |
| `/processadores` | 6,2 KB | 13,1 KB | 11,0 KB | 100 KB |
| `/produto/amd-ryzen-5-5500` | 4,7 KB | 11,1 KB | 8,9 KB | 100 KB |
| `/carrinho` | 7,5 KB | 9,4 KB | 5,8 KB | 100 KB |
| `/busca` | 6,0 KB | 11,0 KB | 6,4 KB | 100 KB |

Chunk do Three (`stage`) 162 KB gzip e `completo` 48,9 KB: só depois do LCP, no desktop. Sequência de imagens 5,0 MB (limite 12 MB), posters 236 KB, `gpu.glb` 124 KB.

## Lighthouse mobile
| Rota | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 | 1,35 s | 0 | 0 |
| `/placas-de-video` | 100 | 100 | 100 | 100 | 1,36 s | 0 | 0 |
| `/produto/amd-ryzen-5-5500` | 100 | 100 | 100 | 100 | 1,13 s | 0,005 | 0 |
| `/carrinho` | 99 | 100 | 100 | 63 | 1,95 s | 0,015 | 0 |
| `/busca?q=ryzen` | 100 | 100 | 100 | 63 | 1,51 s | 0,002 | 0 |

SEO 63 em carrinho e busca é o `noindex` (esperado). Nenhuma rota passa de CLS 0,1; CLS a 390 px com rede 1,6 Mbps, CPU 4x e sem cache: 0,0000 nas listagens, produto, busca e carrinho.

## Achados do M2 e situação
Todos corrigidos e reverificados: ordenação fora do `<form>` (loja); foco do drawer no WebKit (loja); CLS de `/busca?q=` (loja); label in name 2.5.3 (loja); alvos de 19 e 13 px em cards, breadcrumb e fontes das specs (loja); CSP bloqueando WASM do 3D (lead: `'wasm-unsafe-eval'`); overflow horizontal da home em 390 e 1440 px (motion); meta description e h1 duplicado (design/motion); ordem das `@layer` (design).

## Falhas abertas
Nenhuma.

## Observações (sem tarefa)
- No quadro do capítulo 01 a 1440 px, o parágrafo de apoio encosta na borda superior esquerda da placa 3D (`home-01-explosao-1440.jpg`). Não é falha de contraste nem de foco; fica a critério do motion.
- Firefox e WebKit headless no Windows não renderizam `backdrop-filter`; o liquid glass é validado pela classe `html.liquid-ok` (só no Chromium). A checagem em navegador real é do M3 (Q5).
- Testes não gravam mais em `docs/qa/m1/`. Screenshots: `QA_SHOTS=m2 npx playwright test shots --project=chromium`.

## Screenshots (JPEG, 2,8 MB no total)
`docs/qa/m2/`: `home-topo`, `home-01-explosao`, `home-02-montagem`, `home-03-camadas`, `home-05-menor-preco`, `placas-de-video`, `produto-precos`, `carrinho` (3 itens), `busca-ryzen`, cada um em 390, 768 e 1440.
