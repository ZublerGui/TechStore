# QA Fase 3 — verificação final

Build limpo em `dist/` (92 páginas), preview na porta 4322, `node_modules` atual. Nenhuma falha aberta.

## Ciclo (seção 12)
| Etapa | Resultado |
|---|---|
| `npm run check` | 0 erros, 0 avisos, 0 hints |
| `npm run validate:catalog` | OK, 78 produtos nas 8 categorias |
| `npm run test:unit` | 71/71 |
| `npm run build` | 92 páginas |
| `npm run test:e2e` | 502 verdes, 40 pulados, 0 falhas, 0 instáveis (Chromium, Firefox, WebKit e o projeto `chromium-gpu`) |

Config: 3 workers, timeout de 45 s e 1 retry local. Sob carga (4 projetos em paralelo) o Firefox ficou lento em rodadas anteriores; com 3 workers a rodada final não teve nenhum teste instável.

### Os 40 pulados (nenhum esconde falha)
- 30: `shots.spec.ts` (10 por navegador). Só rodam com `QA_SHOTS=<marco>` e só no Chromium.
- 2 + 2: CLS a 390 px com rede lenta e CPU 4x (`dados.spec.ts`, `m1.spec.ts`), pulados no Firefox e WebKit (CDP).
- 2: FPS (`q5.spec.ts`); 2: perda de contexto WebGL; ambos só no Chromium.
- 2: foco do drawer e filtros por teclado no WebKit (o Tab do Safari não percorre links e botões sem a preferência de teclado).

## Pedidos da Fase 3
1. **Janelas de desktop** 1024×700, 1280×720, 1366×768 e 1600×900: modo completo e palco sticky ativo por detecção natural; com WebGL de GPU real, a explosão entra em `is-3d` com 2 palcos. Resize 1920×1080 → 1280×720 → 1920×1080 → 1366×768 → 1280×720 mantém modo, palcos e sem overflow.
2. **Regra de modo** (≤ 599 px = lite; ≤ 768 px com toque = lite; ≥ 600 px com mouse = completo): 390, 500 e 599 com mouse → lite; 600, 650, 768 e 1024 com mouse → completo; 768 com toque (tablet emulado) → lite; resize 1280 → 650 → 500 → 1280 troca de modo sem recarregar (marca em memória preservada).
3. **Pin sticky de verdade:** `section[data-pin="sticky"]` com filho `position: sticky`; o palco fica a ≤ 2 px do topo em 15 %, 50 % e 85 % do percurso e a seção sai da tela depois do fim. Lite: 0 palcos.
4. **Saltos de scroll** (roda em passos de 120 px pela home inteira, 1366×768): maior Δ de `scrollY` entre frames 120 px (igual ao passo, sem Δ negativo); CLS durante o scroll **0,0000** no Chromium, Chromium com GPU, Firefox e WebKit (era 1,669 no Chromium, do `.explosao__palco`, antes do sticky); altura do documento constante.
5. **Botões de vidro:** contraste do texto ≥ 4,5:1 (design mediu ≥ 11:1), foco visível (desabilitados dispensados), `backdrop-filter` em repouso `none` e sem `blur(` no foco; refração `url(#liquid-ctl)` só no controle sob hover, só no Chromium desktop; 390 px sem `backdrop-filter` nos controles; aro parado em repouso (`::before` e `::after`); header sem borda em repouso; demais controles com borda de 1 px opaca ≥ 3:1. Em 390 e 768 px no máximo 3 `backdrop-filter` por viewport.
6. **Legenda FIG. 01:** margem ≥ 16 px de cada lado de 600 a 1440 px no modo completo.
7. **Carrinho:** botões − e + com 44×44 px a 390 px, em mono, com nome acessível.

## Orçamento (gzip)
| Rota | JS | CSS | HTML | Limite JS |
|---|---|---|---|---|
| `/` | 6,8 KB (antes do 3D) | 14,6 KB | 11,4 KB | 150 KB |
| `/processadores` | 6,7 KB | 13,6 KB | 9,9 KB | 100 KB |
| `/produto/amd-ryzen-5-5500` | 5,2 KB | 11,8 KB | 7,8 KB | 100 KB |
| `/carrinho` | 8,1 KB | 9,8 KB | 4,3 KB | 100 KB |
| `/busca` | 6,6 KB | 11,6 KB | 4,9 KB | 100 KB |

Sequência de imagens 4,65 MB (limite 12 MB), `gpu.glb` 124 KB.

## Lighthouse mobile
| Rota | Perf | A11y | BP | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| `/` | 100 | 100 | 100 | 100 | 1,35 s | 0 | 69 ms |
| `/placas-de-video` | 100 | 100 | 100 | 100 | 1,43 s | 0 | 32 ms |
| `/produto/amd-ryzen-5-5500` | 100 | 100 | 100 | 100 | 1,36 s | 0 | 0 |
| `/carrinho` | 100 | 100 | 100 | 63 | 1,88 s | 0 | 0 |
| `/busca?q=ryzen` | 100 | 100 | 100 | 63 | 1,58 s | 0 | 0 |

SEO 63 em carrinho e busca é o `noindex` (esperado).

## FPS em GPU real
NVIDIA RTX 4050 Laptop (ANGLE/D3D11), 1440×900, build, `node tests/perf/fps-gpu.mjs`, janelas `fase === 'scroll'`: página mediana 60 fps e pior p5 59,5; stage 30,3 fps (teto de 30 respeitado); DPR 1; 2 tarefas longas no total. Janela de carga à parte: 27 fps (a 1ª) e 59 fps (a seguinte). O motion mediu 131–144 fps em tela de 144 Hz (headed).

## Teclado e reduced-motion
Home e páginas de loja: skip link primeiro, foco visível, nomes acessíveis, drawer devolve o foco, sem animação CSS rodando com `prefers-reduced-motion: reduce`; reduced-motion na home = modo lite (estado final, sem palco sticky e sem three).

## Falhas por dono
Nenhuma aberta. Corrigido na Fase 3: CLS de 1,669 do palco da explosão no Chromium (motion, trocando o pin do GSAP por `position: sticky`); testes dos botões de vidro (do teste: leitura do `backdrop-filter` depois do foco e desabilitados, corrigido por mim).

## Screenshots (JPEG, 4,5 MB, 47 arquivos)
`docs/qa/fase3/`, em 390, 768 e 1440 (home também em 650): `home-topo`, `home-01-explosao`, `home-02-montagem`, `home-03-camadas`, `home-05-menor-preco`, `placas-de-video`, `produto-precos`, `carrinho` (3 itens), `busca-ryzen`, e os estados `listagem-vazia`, `produto-esgotado`, `carrinho-vazio`, `busca-sem-resultado`, `404`. A home em 650 e 768 com mouse mostra o modo completo (3D ativo). Regerar: `QA_SHOTS=fase3 npx playwright test shots --project=chromium`.
