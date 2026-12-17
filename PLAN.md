# PLAN.md — plano aprovado (05/12/2026)

Briefing: `docs/briefing.md`. Regras de trabalho: `CLAUDE.md`. **Onde este plano diverge do briefing, vale o plano** (as divergências estão marcadas com ⚠).

## 1. Direção estética — "datasheet industrial noturno"
Uma ficha técnica impressa em papel preto, iluminada por baixo como uma PCB. A página é um documento técnico:
- **Capítulos numerados** (`00`…`05`) com número gigante em Anybody wdth 140; títulos condensados (wdth 60–75).
- **Legendas mono** no formato `FIG. 03 — DISSIPADOR / ALETAS ×48`, réguas e marcas de corte nas bordas dos blocos.
- **Specs** em tabelas com hairlines e numerais tabulares.
- **Assinatura:** linhas de blueprint que se desenham com o scroll (`stroke-dashoffset`, como plotter) + grain estático.
- **Cor:** verde como luz (tintas `color-mix`, linhas, numeração); roxo uma única vez por viewport.
- **Grid:** 14 colunas fluidas; conteúdo alterna entre 2–11 e 4–14; blueprints e números sangram para fora; legendas numa coluna estreita de margem.

### Par de fontes (justificativa)
- **Anybody** (OFL, variável: wght 100–900, **wdth 50–150**) — display **e** texto. Um único arquivo dá títulos condensados de chapa técnica e números de capítulo expandidos; o eixo `wdth` permite microinterações de largura. Não é Inter/Space Grotesk, então não lê como template.
- **Martian Mono** (OFL, variável: wght 100–800, wdth 75–112,5) — preços, specs, legendas, badges. Mono → numerais naturalmente tabulares; ainda assim usar `tabular-nums`.
- Self-hosted pelo Fonts API (já configurado em `astro.config.ts`; ~38 KB + ~57 KB woff2 latin). Preload só da display.
- Risco: legibilidade da Anybody em parágrafo longo. Se a QA reprovar, texto corrido curto passa a Martian Mono wdth 87. Sem terceira família.

### Imagens de produto
Sem licença para fotos de lojas/fabricantes. Cada produto usa o **blueprint SVG original da sua categoria** com o modelo em mono. `imagens[]` aponta para `public/art/`.

## 2. Decisões de stack
- Sem framework de UI (ilhas em custom elements TS). Sem Tailwind. **Sem Lenis.**
- Collections: `src/content.config.ts` com `file()` (confirmado no Astro 7.4.14), um JSON por categoria em `src/content/produtos/<categoria>.json`.
- `validate:catalog` = `node scripts/validate-catalog.ts` (Node 26 roda TS nativo; `astro/zod`).
- Testes unitários: `node --test` (`npm run test:unit`), sem dependência.
- **CSP ligado** → proibido `style=""` no HTML (ver CLAUDE.md). A QA testa GSAP/Three com CSP; se quebrar, o lead desliga e registra aqui.
- ⚠ **Styleguide em `/styleguide`** (`src/pages/styleguide.astro`, `noindex`), não `/_styleguide`: o Astro não gera rotas para arquivos com `_`.
- ⚠ **Capítulos 00, 03, 04 e 05 da home** ficam com `motion` (dentro de M5); o capítulo 05 reaproveita o componente de comparação de preços de `loja` (`src/components/shop/PriceCompare.astro`).
- Preço lido numa página de **busca** (2 placas-mãe KaBuM, fontes Terabyte) entra com a URL da busca e `observacao: 'URL de produto não capturada'`; prioridade no C3.
- GPU 3D: **modelo procedural** por padrão (nenhum asset comercial limpo verificado). Frames do capítulo 02 e poster AVIF renderizados desse mesmo modelo.

## 3. Pastas e donos
Ver tabela em `CLAUDE.md` (fonte única).

## 4. Tarefas
Formato: **ID — tarefa** · depende de · critério de aceite.

### design (agente design-system)
- **D1 — tokens.css completo + `/styleguide`** · — · nenhum hex fora de `tokens.css` (grep `#[0-9a-f]{3,8}` em `src/` exceto tokens); styleguide mostra todos os tokens com razão de contraste.
- **D2 — tipografia** (`<Font />`, escala `clamp()`, classes `.num` tabulares, eixos wdth) · D1 · preload só da display; CLS de fonte ≈ 0.
- **D3 — `BaseLayout`, header com nav de vidro sticky, footer, skip link** · D1, D2 · skip link é a 1ª parada do Tab; landmarks `header/nav/main/footer`; nav com as 8 categorias na ordem; `lang="pt-BR"`.
- **D4 — `Glass.astro`** (panel/card/nav/badge), camadas 1–6, liquid só com `html.liquid-ok` · D1 · styleguide mostra as camadas; aro para com reduced-motion.
- **D5 — `Button`, `Badge`, `Price`, `Input`, `Select`, `Checkbox`, `Range`, `Skeleton`** · D1, D2, C5 (`formatBRL`/`formatData`) · foco visível, disabled, alvo ≥ 24 px, AA.
- **D6 — 8 blueprints SVG** (GPU, CPU, RAM, M.2, fan, fonte, placa-mãe, gabinete) · D1 · originais, `currentColor`, `pathLength="1"`, servem de ícone, fundo e imagem de produto.

### catalogo (agente catalog-data)
- **C1 — schema Zod + collection + `validate:catalog`** · — · falha nos 4 casos da seção 8 (provado com fixtures inválidas em `scripts/fixtures/`).
- **C2 — SEED → JSON** · C1 · validate passa; contagem por categoria igual ao seed; `null`/`origem`/`verificadoEm` exatamente como no seed.
- **C3 — reverificação pelo navegador** (Pichau via meupc, Terabyte `?p=`, lacunas) · C2 + Playwright MCP · toda mudança com URL+data+origem; relatório em `docs/precos/2026-12.md`; nenhum bloqueio contornado.
- **C4 — specs oficiais** (TDP, TGP, comprimento, fonte recomendada) · C2 · todo valor não nulo com URL em `fontesSpecs`.
- **C5 — `porCategoria`, `facetas`, `filtrar`, `buscar`, `menorPreco`, `formatBRL`, `formatData`, `idadeDoPreco`** · C1 · testes unitários (acentos, `null`, empate, > 7 dias).
- **C6 — compatibilidade + `/sobre-os-precos`** · C5, D3 · testes cobrem compatível / incompatível / "não foi possível checar".

### loja (agente ecommerce-ui)
- **L1 — listagem por categoria + ordenação** · D3, D5, C5 · 8 rotas estáticas; card com menor preço, loja, data.
- **L2 — ilha de filtros na URL** · L1 · URL compartilhável reproduz estado; contagens; limpar; teclado.
- **L3 — produto + tabela KaBuM × Terabyte × Pichau + compatibilidade** · C6, D4, D5 · badge roxo no menor; "preço consultado em DD/MM/AAAA"; `rel="noopener"`.
- **L4 — carrinho** (`localStorage`, drawer + página, totais por loja, menor total, checklist, `aria-live`) · L3 · sobrevive a reload; botão leva às lojas; sem checkout.
- **L5 — busca com índice JSON do build** · C5 · ignora acento/caixa; ≤ 100 KB JS gzip por rota.
- **L6 — estados (vazio, esgotado, desatualizado, 404) + responsivo** · L1–L5 · screenshots 390/768/1440 aprovados pela QA.

### motion (agente motion-3d)
- **M1 — infra de motion** · D1 · Three fora do bundle inicial (verificado em `dist/`).
- **M2 — GPU procedural com partes nomeadas → gltfpack** · M1 · ≤ 3 MB, ≤ 100 mil triângulos, nomes preservados; `docs/assets.md`.
- **M3 — capítulo 01 Explosão** · M1, M2 · um canvas; pausa fora da tela; DPR limitado; etiquetas DOM.
- **M4 — capítulo 02 Montagem** · M2 · ≤ 10 MB desktop / ≤ 5 MB mobile; preloader com progresso.
- **M5 — capítulos 00, 03, 04, 05 + vidro em shader 30 fps** · D4, D6, C5, L3 · LCP = poster AVIF; parallax funciona sem JS.
- **M6 — fallbacks + medição de FPS** · M3–M5 · reduced-motion = estado final sem pin.

### qa (agente qa-perf-a11y)
- **Q1 — Playwright (Chromium/Firefox/WebKit) + `test:e2e`** · — · smoke verde nos 3.
- **Q2 — orçamento (JS gzip por rota, assets) + Lighthouse mobile** · Q1 · relatório em `docs/qa/`.
- **Q3 — auditoria a11y** · D5, L3 · cada falha vira tarefa do dono.
- **Q4 — e2e home → categoria → filtro → produto → carrinho + busca** · L4, L5 · verde nos 3 navegadores.
- **Q5 — liquid-glass só no Chromium; fallbacks Firefox/WebKit; 3D no mobile** · D4, M6 · asserções por navegador.
- **Q6 — screenshots 390/768/1440 por marco + resumo com números** · marcos · `docs/qa/<marco>/`.

## 5. Marcos (commits só do lead)
| Marco | Conteúdo | Commit |
|---|---|---|
| M1 | D1–D5, C1, C2, C5, Q1 | `feat: design system + catálogo` |
| M2 | L1–L5, M1–M5, C3, C4, C6, D6, Q2–Q4 | `feat: páginas e scroll story` |
| M3 | L6, M6, Q5, Q6 + correções da QA | `fix: qa` |

Ciclo de verificação de cada marco: seção 12 do briefing.

## 6. Riscos
1. **Cobertura de preços** baixa em Pichau/Terabyte → muitos "preço não encontrado" (comportamento correto). Fontes (cache 14/10) já aparecem como desatualizadas.
2. **Fatos do briefing não confirmáveis** (datas de Baseline, detalhes do Astro 7) → tudo atrás de `@supports` + fallback.
3. **Hook `TaskCompleted`**: formato conferido na documentação na Fase 1; validar com `/doctor` após reinício.
4. **CSP** pode conflitar com SplitText/Three/WebGPU → QA testa; plano B: desligar e registrar.
5. **Lighthouse mobile ≥ 90 na home** → poster como LCP, sem 3D no mobile, GSAP só após interação/idle se preciso.
6. **Custo de tokens** de 5 teammates → commits por marco permitem pausar.
7. **Sites de fabricantes** podem bloquear leitura → spec fica `null`, compatibilidade mostra "não foi possível checar".
8. **Hook global**: `astro check` falhando por arquivo de outro teammate bloqueia a conclusão de tarefa alheia → regra no CLAUDE.md: avisar o dono, não editar.

## 7. Registro de decisões durante a execução
- 05/12/2026 — Fase 1: Astro 7.4.14, GSAP 3.15.1, Three 0.187.0, Playwright 1.65.2, TypeScript 6.0.3, Node 26.13.1.
- 05/12/2026 — Fase 2: agent team criado com os 5 teammates (`design`, `catalogo`, `qa`, `motion`, `loja`) e os spawn prompts da seção 11 mais uma nota do lead (divergências do plano, nomes do time, foco no marco). M1 em execução: D1–D5, C1→C5→C2, Q1 (+ script de Q2). `motion` e `loja` mandam plano e aguardam a liberação depois do checkpoint do M1. C3/C4/C6, D6 e Q3–Q5 ficam para o M2.
- 05/12/2026 — Planos de `loja` e `motion` aprovados com ajustes (carrinho mostra loja/URL/data em todo preço; etiquetas 3D sem `backdrop-filter`; `three` nem baixado em aparelho fraco). Dependência nova: `sharp@^0.35.6` (devDep, mesma versão transitiva do astro). Scripts novos: `build:assets` (ferramentas do motion em `src/three/tools/`), `qa:budget`, `qa:lh`. Q1 concluída (smoke 6/6 nos 3 navegadores).
- 05/12/2026 — C1/C2/C5 concluídos (78 produtos, contagem = seed; 30 testes). Decisões: Pichau via meupc mantém `url` da Pichau e registra a URL do meupc em `observacao`; altura máx. de cooler e comprimento máx. de GPU do gabinete passam a exigir página oficial no C4 (KaBuM só provisório).
- 05/12/2026 — D1–D5 concluídos. Tokens de estado aceitos: `--warn`, `--danger` (só texto/ícone de estado, sempre com texto, nunca só cor) e `--line-strong` (réguas/bordas ≥ 3:1). CLS de fonte em 390 px medido pelo design em 0,098 → QA confirma no M1; alavanca se estourar: `display: 'optional'` na Anybody ou fallback condensado. Headless Firefox/WebKit no Windows não renderizam `backdrop-filter`: o fallback do vidro nesses dois é validado em navegador real (Q5).
- 05/12/2026 — **Marco M1 fechado** (commit `feat: design system + catálogo`; D6 entrou junto). Verificação da QA: check 0 erros, validate 78, unit 30/30, e2e 35 verdes/4 pulados/0 falhas nos 3 navegadores, Lighthouse mobile home 100/100/100/90 e /styleguide Perf 100 · A11y 97, CLS 0 em 390 px com rede lenta. Pendência para o M2: meta description da home (motion). Aguardando o usuário no checkpoint antes de liberar o M2.
- 05/12/2026 — Usuário aprovou o M1; **M2 liberado**: loja L1→L5, motion M1→M5 (+ meta description da home), catalogo C6→C4→C3, qa Q2–Q4, design como suporte. Regras de execução: um dev server compartilhado (porta 4321); só a QA builda em `dist/`, os demais usam `--outDir` no próprio scratchpad; screenshots do M2 só da primeira tela + seções-chave (o M1 ocupou 17 MB com página inteira).
- 05/12/2026 — ⚠ **3D em WebGL2 + GLSL, não WebGPU** (diverge da seção 3/6 do briefing). Medição do motion (esbuild min + gzip -9, mesmo conjunto renderer + GLTFLoader/Meshopt + bloom): WebGPURenderer + TSL + BloomNode = 279,5 KB gzip (acima do teto de 250 KB do chunk 3D); WebGLRenderer + EffectComposer/UnrealBloomPass/OutputPass = 164,4 KB gzip. Vidro em shader vira ShaderMaterial GLSL (30 fps); sem WebGL2 → poster estático.
- 05/12/2026 — C6 concluído (compat em `src/lib/compat`, 40 testes). **C3 e robots.txt:** o robots.txt da Terabyte (rev. 16/11/2026) proíbe `/busca` e `/*?p=` → só `/produto/` é reverificado; 7800X3D (`?p=`) e as 6 fontes (vindas de busca) ficam como no seed com observação "não reverificado: robots.txt proíbe". Navegação de dados só pelo Playwright MCP (navegador isolado), nunca pelo Chrome pessoal do usuário. **C4:** páginas da AMD não responderam; spec sem página oficial fica null; os 4 valores provisórios de cooler/gabinete da KaBuM são confirmados no fabricante ou zerados, e `validate:catalog --estrito` vira padrão no fim do C4.
- 05/12/2026 — Playwright MCP do `.mcp.json` não está carregado para os teammates. C3/C4 seguem com a biblioteca `@playwright/test` num script do catalogo (Chromium isolado, sem perfil, UA padrão, sem stealth, uma página por vez, robots.txt antes de cada domínio; bloqueio/CAPTCHA → para e registra).
- 05/12/2026 — C3 parcial: **Terabyte respondeu 403 com página de desafio** ao Chromium isolado → nada reverificado lá (sem contornar); preços dela seguem do seed com selo de desatualizado. KaBuM: 10 produtos relidos (preço do JSON-LD = à vista no PIX). Pichau via meupc.net: 39 lidos; `url` = página da Pichau quando o seed tinha, senão a do meupc. Valor incoerente com o produto (provável match errado) não entra. 49 mudanças em `docs/precos/2026-12.md`. Carrinho: total de loja sem preço é `null` no tipo, nunca 0.
- 05/12/2026 — C4 fechado com cobertura mínima: só Peerless Assassin 120 (altura 157 mm) e NZXT H5 Flow (GPU ≤ 410 mm, cooler ≤ 170 mm) confirmados em página oficial. AMD e Montech: ECONNRESET; MSI, Gigabyte e Corsair: 403 no robots.txt; Zotac: desafio; ASUS: URL não encontrada sem busca; Intel: ficha sem "Base Power". Todos os `tdpW`, `tgpW`, `comprimentoMm` e `fonteRecomendadaW` = null → compat de fonte e GPU×gabinete mostra "não foi possível checar". `validate:catalog` agora é estrito por padrão (`--permissivo` só avisa). Decisão sobre como completar as specs vai ao usuário no checkpoint do M2.
- 05/12/2026 — **Risco 4 confirmado e resolvido:** o CSP bloqueava a compilação WebAssembly do decoder meshopt (GLB do gltfpack) e o 3D caía no poster. `astro.config.ts` passou a `scriptDirective.resources: ["'self'", "'wasm-unsafe-eval'"]`. Libera só WASM, não `eval`/`new Function`; o CSP continua ligado.
- 06/12/2026 — M1–M5 do motion entregues: JS da home antes do 3D 5,5 KB (mobile) / ~54 KB (desktop); chunk do three 161 KB gzip pós-LCP; gpu.glb 123 KB, 18.988 triângulos; sequência AVIF 1,69 MB (desktop) / 0,50 MB (mobile). ⚠ O "bloom roxo" do clímax **não é UnrealBloomPass**: é o anel emissivo das ventoinhas + brilho radial no DOM atrás do canvas (só opacity), porque o bloom perde o alfa do canvas transparente e assim economiza ~10 KB. Dois canvas na home: um WebGL (único 3D) e um 2D da sequência de imagens. Ordem das `@layer` pode inverter no build quando o CSS da página sai antes do global → correção global com o design.
- 06/12/2026 — **Marco M2 fechado** (commit `feat: páginas e scroll story`). Verificação da QA: check 0/0/0, validate 78, unit 60/60, build 92 páginas, e2e 267 verdes / 6 pulados / 0 falhas nos 3 navegadores; JS gzip home 6,2 KB antes do 3D, loja 4,7–7,5 KB; Lighthouse mobile 100 em home/categoria/produto/busca, carrinho Perf 99; CLS máx. 0,015. Screenshots em `docs/qa/m2/` (27 JPEG, 2,8 MB). Os PNGs de `docs/qa/m1/` regravados pela QA no M2 ficaram fora do commit; a decisão fica com o usuário. Pendências do M3: L6, M6, Q5, specs oficiais (decisão do usuário), texto do cap. 01 encostando na GPU em 1440.
- 06/12/2026 — Usuário liberou o **M3** sem escolher sobre as specs nem sobre `docs/qa/m1/`. Padrões adotados pelo lead até ele decidir: specs faltantes ficam null (opção "a", dentro das regras); PNGs regravados de `docs/qa/m1/` seguem fora dos commits. Em execução: loja L6, motion M6 (+ respiro no cap. 01 e limpeza das @layer duplicadas), qa Q5/Q6 e ciclo final, design na revisão final, catalogo parado. README.md em pt-BR (DoD) fica com o lead.
- 06/12/2026 — L6 concluído. Achado do lead: o selo "pode estar desatualizado" era calculado só no build → num site estático ele congelaria. Correção em andamento: o selo é emitido com `data-verificado-em` e recalculado no cliente (helper do design, aplicado pela loja). README.md final escrito pelo lead.
- 06/12/2026 — Busca passa a mostrar o selo de desatualizado calculado no cliente. CLS do produto em 390 (swap da Martian Mono): a loja reservou 2 linhas na meta do preço (0,021 → 0,003). O preload da mono foi medido pelo design e piorou LCP e CLS (produto 1180 → 1312 ms), então foi revertido; o paliativo de 2 linhas fica.
- 06/12/2026 — **M3 fechado.** Home aprovada pelo design depois de 2 correções do motion (contraste da eyebrow sobre o número do capítulo, um só roxo na explosão). Motion: o 3D iniciava antes do LCP a 1440 (atalho de proximidade); agora espera LCP + quadros calmos; scroll com p5 59,5 fps em GPU real. Design: fallback "TS Mono Reserva" com métricas ajustadas; `/styleguide` sem estouro em 320. QA: check 0/0/0, validate OK, unit 67/67, e2e 407 verdes / 37 pulados / 0 falhas, Lighthouse mobile Perf 99–100, CLS ≤ 0,02. Pendente não bloqueante: WebKit pede o woff2 da Anybody 2×. `docs/qa/m1/` segue fora do commit até decisão do usuário.
- 06/12/2026 — **Fase 3 liberada** pelo usuário, com 5 pedidos: (1) scroll que "dispara" depois da animação da placa; (2) animações mais fluidas; (3) peças internas no lugar (ventoinhas mal encaixadas na carcaça); (4) bug: com a janela fora da tela cheia a home fica no estado final (≤ 768 px continua lite por regra; acima disso tem que animar, inclusive após resize); (5) mais botões de vidro sem blur CSS (variante `glass` em camadas, padrão dos secundários; CTA primário segue verde sólido). Donos: motion (1–4), design (5), QA (testes de janela, saltos de scroll e contraste dos botões; ciclo final em docs/qa/fase3/). Depois: /code-review e checklist da Definição de Pronto pelo lead.
- 06/12/2026 — **Decisão do usuário:** desktop com mouse anima mesmo com a janela estreita. "Tela estreita" (lite) = `(max-width: 768px)` com ponteiro grosso ou sem hover, ou `(max-width: 599px)` em qualquer aparelho; CLAUDE.md atualizado pelo lead. Botões de vidro do design (`variant="glass"`, `ghost` virou alias; `.vidro-ctl` nos controles da loja) sem backdrop-filter em repouso; refração só no Chromium, no controle sob hover/foco.
- 07/12/2026 — **Ciclo da Fase 3 verde** (QA, build limpo): check 0/0/0, validate OK, unit 71/71, e2e 502 verdes / 40 pulados / 0 falhas (inclui projeto `chromium-gpu`), CLS no scroll 0 (era 1,669), Lighthouse mobile Perf 100 / A11y 100 / BP 100, LCP 1,35–1,88 s. Pins agora `position: sticky` (GSAP só faz scrub); etiquetas da explosão reordenadas para não cruzar linhas (decisão do lead: em todas as larguras); modelo 3D reencaixado (GLB 123 KB). Screenshots em `docs/qa/fase3/`.
- 07/12/2026 — /code-review (high, 41a75c4..HEAD): 7 achados, todos corrigidos (design: estado desabilitado do vidro, máscara; motion: etiquetas visíveis durante a carga + teto de 15 s, critério único de estreito, callback da montagem, debounce do resize, remedição pelo header). Regressão da QA: check 0/0/0, unit 72/72, e2e 521 verdes / 48 pulados / 0 falhas, Lighthouse home e produto 100/100/100/100.

# 8. Definição de Pronto (Fase 3, 07/12/2026)
- [x] As 8 categorias e só elas; pt-BR, R$ via Intl e datas DD/MM/AAAA.
- [x] Todo preço exibido tem loja, URL e "preço consultado em DD/MM/AAAA"; `null` → "preço não encontrado"; `validate:catalog` passa (78 produtos). Observação: 125 de 234 preços estão `null` (não encontrados ou bloqueados, ex.: Terabyte), nunca inventados.
- [x] Menor preço no PIX entre KaBuM, Terabyte e Pichau; selo "pode estar desatualizado" acima de 7 dias, recalculado no navegador (teste com relógio simulado).
- [x] Compatibilidade (socket, DDR, fonte, comprimento da GPU, altura do cooler) com testes passando; dado `null` → "não foi possível checar". Specs de energia e dimensão sem fonte oficial seguem `null`.
- [x] Carrinho sem backend (localStorage) com totais por loja; total `null` nunca vira R$ 0,00.
- [x] Paleta 60/30/10 só com tokens; texto ≥ AA; nenhum logo NVIDIA ou das lojas.
- [x] Vidro em camadas; liquid glass só no Chromium (`html.liquid-ok`); fallbacks do Firefox e do WebKit testados (estilo computado; o blur pintado no headless do Windows não é verificável).
- [x] Scroll story com GSAP + CSS scroll-driven; reduced-motion, celular/tablet e aparelho fraco usam o fallback estático; um único canvas 3D, que pausa fora da tela.
- [x] LCP 1,28–1,96 s, CLS ≤ 0,02, Lighthouse mobile 99–100; orçamentos de JS e assets respeitados e reportados (`docs/qa/budget.md`). INP não medido em campo (TBT 0 no laboratório).
- [x] Screenshots 390/768/1440 em `docs/qa/` (m1, m2, m3, fase3); créditos em `docs/assets.md`.
- [x] README.md em pt-BR (rodar, atualizar preços, publicar).
- [x] Commits dos marcos M1 (fce470e), M2 (41a75c4), M3 (5f58bba) e Fase 3.
- 17/12/2026 — **Preço próprio por desempenho** (pedido do dono): sai a comparação KaBuM × Terabyte × Pichau. Cada produto tem índice de desempenho e o preço vem da fórmula da categoria (`src/lib/catalog/precificacao.ts`, `docs/precos/metodo.md`), com trava de ordem (mais fraco nunca custa mais) e teste automático. Catálogo gerado por `scripts/gerar-catalogo.ts`: 86 processadores, 36 GPUs por modelo de chip, coolers enxutos (4 ar + 3 AIO). Itens de C3/L3 sobre lojas ficam como histórico.
