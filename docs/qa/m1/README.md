# QA M1 — verificação

Ambiente: `node_modules` atual (sem `npm ci`), build limpo, preview na porta 4322.

## Ciclo
| Etapa | Resultado |
|---|---|
| `npm run check` | 0 erros, 0 avisos, 1 hint (era `await` inútil em `tests/perf/lighthouse.mjs`; corrigido) |
| `npm run validate:catalog` | OK, 78 produtos nas 8 categorias |
| `npm run test:unit` | 30/30 |
| `npm run build` | 2 páginas (`/`, `/styleguide`) |
| `npm run test:e2e` | 26 verdes, 4 pulados (CLS e screenshots só no Chromium), **3 falhas** (rolagem horizontal em 390 px, ver abaixo) |
| Sem `style=` no HTML construído | 0 em `/` e `/styleguide` |

## Orçamento (gzip)
| Rota | HTML | JS | CSS | Limite JS |
|---|---|---|---|---|
| `/` | 2,8 KB | 0,0 KB | 2,3 KB | 150 KB |
| `/styleguide` | 12,5 KB | 0,9 KB | 9,6 KB | 100 KB |

Fontes woff2: 93 KB (2 arquivos). Sem arquivo > 300 KB.

## Lighthouse mobile
| Rota | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 90 | 605 ms | 0 | 0 ms |
| `/styleguide` | 100 | 97 | 100 | 63 | 777 ms | 0 | 6 ms |

## Pontos pedidos
- (a) CLS em 390 px no /styleguide, Chromium, rede 1,6 Mbps / 150 ms, CPU 4x, sem cache, com rolagem: **0,0000** (Lighthouse também 0). Não reproduzi o 0,098 do design; ele provavelmente mediu outra condição (fonte sem cache + rolagem longa). Teste de regressão: `tests/e2e/m1.spec.ts`.
- (b) Contraste dos tokens, calculado de forma independente a partir de `tokens.css`: texto, muted, green, green-hi, purple-hi, warn e danger ≥ 4,5:1 sobre bg-0…bg-4; `--line-strong` e `--green-lo` ≥ 3:1 como borda de controle; on-green/green e on-purple/purple-cta ≥ 4,5:1; `--line` < 3:1 (decorativa). Tudo passa. O único achado do Lighthouse são as amostras `--green-lo` e `--purple` do próprio styleguide (demonstração de pares reprovados, esperado).
- (c) `html.liquid-ok`: true só no Chromium, false em Firefox e WebKit.
- Teclado (`/styleguide`, 3 navegadores): skip link é o primeiro foco (no WebKit validado por `.focus()`, pois o Tab do Safari não para em links); todo focável tem indicador visível (o range mostra o aro no thumb); sem armadilha.
- Reduced-motion emulado: nenhuma animação CSS rodando (aro do vidro parado) nos 3 navegadores.

## Falhas por dono
- **design** (`src/pages/styleguide.astro`): em 390 px a tabela "FIG. 00.10 — Pares obrigatórios" (e sua legenda) estoura a largura: `scrollWidth` 489 > 390. Falta envolvê-la em `.sg-scroll` como a matriz de contraste. Teste: `sem rolagem horizontal em 390px`.
- **design/motion** (`/` e layout): falta `<meta name="description">` (Lighthouse SEO 90 na home). A home ainda é o placeholder "Em construção"; os screenshots dela refletem isso.
- `/styleguide` sai com SEO 63 por `noindex`: esperado, sem ação.

Screenshots: `docs/qa/m1/{home,styleguide}-{390,768,1440}.png`.

## Reverificação após D6 (blueprints)
Build refeito e screenshots regenerados com o estado final. `/styleguide`: HTML 13,1 KB, CSS 9,9 KB, JS 0,9 KB gzip; Lighthouse Perf 100, A11y 97, LCP 773 ms, CLS 0.
- 8 `.bp--desenhar` presentes e visíveis no styleguide.
- Com `prefers-reduced-motion: reduce`: `stroke-dasharray: none`, `stroke-dashoffset: 0`, `animation-name: none` nos 8 (desenho completo e estático), nos 3 navegadores.
- Nenhum dos 8 SVGs de `public/art/` contém NVIDIA/GeForce/RTX.
- e2e: 32 verdes, 3 falhas (a rolagem horizontal em 390 px, ainda aberta com o design).
- Nota do design: Firefox/WebKit headless no Windows não renderizam `backdrop-filter`; a asserção do liquid glass é por classe (`html.liquid-ok`). No WebKit o Tab só para em campos de formulário.

## Após correção do design (overflow em 390 px)
Build refeito, screenshots regenerados. e2e: 35 verdes, 4 pulados, 0 falhas nos 3 navegadores (rolagem horizontal, teclado com as novas `.sg-scroll` focáveis, reduced-motion, liquid-ok, blueprints). Nenhuma falha aberta no M1.
