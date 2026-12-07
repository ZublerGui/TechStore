# Assets 3D, sequência e posters — créditos e licenças

Dono: `motion`. Atualizado em 06/12/2026 (Fase 3).

## Resumo

**Todos os assets visuais da home são originais**, gerados por código deste repositório. Não há modelo, textura, HDRI, foto ou fonte de terceiros nos assets do motion.

| Asset | Origem | Licença |
|---|---|---|
| `public/models/gpu.glb` | GPU genérica **procedural** (`src/three/gpu-model.ts`): caixas, extrusões, tubos e aletas com `InstancedMesh`. Sem logos, sem marca, sem a forma de um produto real. | Original do projeto |
| `public/posters/*.avif|webp` | Renderizados do mesmo modelo procedural (`src/three/tools/pagina-render.ts`). | Original do projeto |
| `public/sequences/montagem/**` | Gabinete procedural (`src/three/montagem-cena.ts`) montado com a mesma GPU, renderizado quadro a quadro. | Original do projeto |
| Ambiente/iluminação | `RoomEnvironment` do three.js (gerado em runtime, nenhum arquivo baixado) + luzes direcionais. | three.js, MIT |
| Blueprints do capítulo 03 | `public/art/*.svg` (D6, dono `design`). | Original do projeto |

**Cores:** os materiais do GLB só têm **nomes** (`grafite-1`, `pcb`, `luz-verde`, `luz-roxa`…). A cor vem dos tokens de `src/styles/tokens.css` em runtime (`src/three/paleta.ts`), e também na renderização offline, que carrega o mesmo `tokens.css`.

**Roxo (uma coisa por viewport):** o material `luz-roxa` (aros dos hubs) é roxo nos posters offline, onde não há glow. Na stage do cap. 01, o roxo da tela é o glow do clímax (`.story-brilho`); por isso os aros acendem em `--green-hi` (`stage.ts`, revisão final do design em 06/12/2026).

**Ferramentas** (devDependencies, nunca entram no bundle do site): `gltfpack` 1.3 (MIT), `sharp` 0.35 (Apache-2.0), `playwright` (Apache-2.0), `three` 0.187 (MIT).

## Como regenerar

```sh
npm run build:assets            # GLB + posters + 90 quadros (SwiftShader, mais lento)
npm run build:assets -- --gpu   # usa a GPU local pelo ANGLE/D3D11 (≈ 1,5 min)
npm run build:assets -- --so=glb,posters --quadros=90 --ss=2
```

Pipeline:
1. `criarGPU()` roda no Chromium do Playwright. O TS é servido com os tipos removidos (`node:module` `stripTypeScriptTypes`).
2. `GLTFExporter` gera o GLB bruto.
3. `gltfpack -cc -kn -km` comprime o GLB:
   - `-cc` aplica compressão meshopt; o loader usa `setMeshoptDecoder(MeshoptDecoder)`.
   - `-kn` preserva os nomes das partes.
   - `-km` preserva os nomes dos materiais.
   - `-tc` (KTX2) **não se aplica**, porque o modelo não tem texturas.
4. O GLB final é recarregado no navegador para conferir: as 10 partes nomeadas, o número de triângulos e o instancing das aletas.
5. Posters e quadros são renderizados com supersampling 2× e reduzidos com o `sharp` (lanczos3), em AVIF e WebP.
6. `src/three/ativos.gerado.json` registra o número de quadros, as dimensões e os pesos. Os componentes da home leem esse arquivo.

## Números atuais (06/12/2026)

| Item | Valor | Meta |
|---|---|---|
| `gpu.glb` | 123 KB (bruto 1,16 MB) · 18.988 triângulos · 10 partes nomeadas · 1 InstancedMesh (56 aletas) | ≤ 2–3 MB, ≤ 50–100 mil triângulos |
| Sequência desktop (1280×720, 90 quadros) | AVIF 1,69 MB · WebP 1,92 MB | ≤ 10 MB (só **um** formato é baixado) |
| Sequência mobile/telas menores (640×360) | AVIF 0,50 MB · WebP 0,54 MB | ≤ 5 MB |
| Poster LCP `gpu-hero` | 640: 10,2 KB AVIF · 1200: 19,6 KB AVIF | — |
| Poster `gpu-explodida` | 640: 13,6 KB · 1200: 27,2 KB (AVIF) | — |
| Poster `montagem-final` | 640: 5,6 KB · 1280: 15,5 KB (AVIF) | — |
| JS inicial da home (antes do 3D) | 6,7 KB gzip | ≤ 150 KB |
| `completo` (GSAP + ScrollTrigger + SplitText + story) | 48,8 KB gzip, só no modo completo | — |
| `stage` (three.js WebGL2 + cena), `import()` depois do LCP | 160,6 KB gzip | aviso ao lead acima de 250 KB |
| `fps` (medidor, só com `?fps`) | 0,8 KB gzip | — |

Partes nomeadas: `backplate`, `pcb`, `chips`, `heatsink` (com `heatsink_fins` instanciado), `heatpipes`, `shroud`, `fan_1`, `fan_2`, `fan_3`, `bracket`.

## Modos e fallbacks (M6)

Quem decide o modo é `src/scripts/motion/story.ts` → `device.ts`, antes de baixar qualquer coisa. O resultado fica em `html[data-motion="completo|lite"]`, e o motivo em `html[data-motion-motivos]` (por exemplo `estreito,reduce`).

| Situação | O que acontece | Estado final mostrado |
|---|---|---|
| Tela estreita (`MQ_ESTREITO`: ≤ 768 px **em aparelho de toque** ou ≤ 599 px em qualquer aparelho; Fase 3), `hardwareConcurrency <= 4`, `deviceMemory <= 4` ou `prefers-reduced-motion: reduce` | **lite**: não baixa GSAP, three nem a sequência. Os capítulos aparecem com fades CSS (`[data-revelar]`, scroll-driven dentro de `@supports`; nada com reduce). | Posters AVIF/WebP: `gpu-hero`, `gpu-explodida` (com a lista das 8 peças), `montagem-final` (com as 7 etapas). Sem pin. |
| Sem WebGL2, ou só renderização por software (`failIfMajorPerformanceCaveat`) | GSAP carrega, mas o cap. 01 não faz pin e não baixa o three. O cap. 02 (sequência em canvas 2D) continua. | Poster `gpu-explodida`, sem pin. |
| Falha do 3D em runtime (erro de import/GLB/shader ou `webglcontextlost`) | A stage se desmonta, o pin do cap. 01 é desfeito (`kill(true)` + `refresh`) e volta o poster. Aviso `[motion] 3D indisponível` no console. | Poster `gpu-explodida`. |
| `reduce` ligado, ou a janela fica estreita, com a página aberta | O `gsap.matchMedia` reverte os pins/scrubs e chama o modo estático: a stage para (`definirHabilitado(false)`), sem pin. | Posters. |
| A janela deixa de ser estreita (ou `reduce` desliga) com a página aberta | `story.ts` escuta as media queries: se o completo ainda não foi baixado, baixa agora; daí em diante o `gsap.matchMedia` recria pins, scrub e stage. Sem recarregar. | Animação completa. |
| Aba em segundo plano / capítulo fora da tela | `setAnimationLoop(null)` (IntersectionObserver + `visibilitychange`). | — |

Para testar: `?motion=completo` força o modo completo (mesmo em 390 px ou com reduce, só para QA), `?motion=lite` força o lite. Sem WebGL: Chromium com `--disable-webgl --disable-3d-apis`. Perda de contexto: `document.querySelector('[data-story-canvas]').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()`.

Verificado em 06/12/2026 (Chromium, 1440×900, build de produção):

| Caso | `is-3d` | pin | poster visível | three baixado |
|---|---|---|---|---|
| sem WebGL | não | não | sim | não |
| completo (GPU) | sim | sim | não | sim |
| contexto perdido em runtime | não | não | sim | sim (já estava) |
| reduced-motion | não (lite) | não | sim | não |
| 390 px | não (lite) | não | sim | não |

## Medição de FPS (para a QA)

1. Abra `/?fps` (dá para combinar com `?fps&motion=completo`). Aparece um medidor fixo (`output.medidor-fps`, `aria-hidden`) com a média, o p5 e os quadros > 50 ms de cada janela de 1 s, medidos por `requestAnimationFrame`.
2. Todas as amostras vão para `window.__motionFPS` (no máx. 120), no formato `{ fonte, fps, dpr?, t, ... }`, e para o console enquanto `html[data-fps]` existir:
   - `fonte: 'pagina'` é o rAF da página inteira. Cada janela traz `fase`: `'carga'` até o 1º scroll (inclui o 1º paint da página e a inicialização do 3D), `'scroll'` se houve scroll nela e `'parado'` depois. **Para fluidez do scroll, filtre `fase === 'scroll'`**; a janela de carga mede outra coisa (ver abaixo).
   - `fonte: 'stage'` vem da própria stage WebGL, uma amostra a cada ~2 s com o canvas ativo. Mede o vidro do cap. 00 (meta: **≤ 30 fps**, travado por `QUADRO_MS`) e a GPU durante o scroll do cap. 01. Pausas maiores que 250 ms não contam.
3. DPR adaptativo: se o p90 do intervalo entre quadros da stage passar de 42 ms (< 24 fps), o DPR cai × 0,8 (no máximo 3 vezes, mínimo 0,75) e o vidro reduz as amostras de dispersão (8 → 5 → 3). O `dpr` de cada amostra `stage` mostra isso.
4. Teto de DPR: 1,5 no mobile, 2 no desktop (`dprLimitado`).

Como ler no Playwright:
```js
await page.goto('/?fps&motion=completo');
// …rolar…
const amostras = await page.evaluate(() => window.__motionFPS);
```

**Medições de 06/12/2026** (build de produção, 1440×900, rolagem de 120 px a cada 50 ms pelos caps. 00–02):

| Ambiente | Vidro (`stage`, parado) | Página durante o scroll (`pagina`) | Tarefas longas no scroll |
|---|---|---|---|
| GPU real (Chromium, ANGLE/D3D11) | 29,3–30,6 fps (meta ≤ 30 ✔) | média 55–58 fps, p50 ≈ 58, p5 ≈ 30 | **0** (só durante o carregamento, antes do 1º scroll) |
| SwiftShader (WebGL por software, como a QA headless) | 30 fps parado; ~18 fps com a GPU rolando | média 24–33 fps, janelas de 9–18 fps no cap. 01 | quadros longos de raster/WebGL por software, sem tarefa JS longa do motion |

No SwiftShader, o gargalo é a rasterização WebGL na CPU. Num aparelho sem GPU de verdade, o modo completo não é escolhido: `temWebGL2()` usa `failIfMajorPerformanceCaveat`, e aí fica o poster. Os números do SwiftShader só aparecem porque a QA força `?motion=completo`.

### O que foi feito no M6 para o scroll

- **Shaders compilados antes do 1º quadro** (`renderer.compileAsync`), seguidos de um render de aquecimento de cada cena com o canvas ainda invisível. A inicialização é dividida com `scheduler.yield()`/`setTimeout(0)` entre GLB, luzes e compilação. Antes, a entrada no cap. 01 tinha um quadro de 250–1000 ms.
- **Leituras de layout em lote:** no início de cada quadro, a stage lê só 2 `getBoundingClientRect` (palco e âncora do vidro) e, depois, só escreve `transform`/`opacity`. As posições das etiquetas são medidas uma vez por resize (`geometriaSuja`), não por quadro. Isso evita layout forçado.
- **Um render por quadro**, com `setAnimationLoop`: o scroll só marca `pendente`. O vidro limita a 30 fps; a GPU só redesenha quando o progresso muda.
- **Etiquetas em movimento sem o aro cônico mascarado nem o grain do Glass** (`mask-composite` em 8 camadas que se movem: ~250 ms de raster na 1ª aparição). Elas usam tinta sólida e hairline `--green-lo`. Os outros Glass da página continuam completos.
- **Sequência:** os quadros são baixados e decodificados fora do caminho do quadro (6 workers, `img.decode()` antes de entrar no array; ordem: 1º, último e um a cada 4, depois o resto). O scrub só faz `drawImage` de imagem já decodificada, e só quando o índice muda. Não há ImageBitmap para os 90 quadros, porque seriam ~330 MB de RAM em 1280×720.
- **SplitText:** só no cap. 00, uma vez, com `autoSplit` (recalcula só em resize/fontes).

### Reanálise Q5 (06/12/2026): "5 tarefas longas e p5 de 4,6 fps na transição"

Rodei `tests/perf/fps-gpu.mjs` (RTX 4050 Laptop, ANGLE/D3D11, build, 1440×900) com atribuição por Long Animation Frames (`long-animation-frame`, com `scripts[]`). Os números conferem com os da QA (`paginaP5min` 4,6, `longos` 3–4), mas **a janela com p5 4,6 é a primeira, em t ≈ 1,1 s: a carga da página, antes do 1º scroll (que começa em t ≈ 3,15 s)**. O `longos` do script soma todas as janelas, inclusive essa.

O que havia nessa janela, antes da correção:

| Quadro | Duração | Origem |
|---|---|---|
| 1º paint da home | ~330 ms, **sem script** (`blockingDuration` 0) | Raster da página. Aparece igual em `?motion=lite`, sem GSAP nem three. Não é do motion. |
| `new WebGLRenderer` → `canvas.getContext('webgl2')` | 360–620 ms | Espera síncrona pelo processo de GPU, ainda ocupado com o 1º paint. Isolado, o mesmo `getContext` custa 3–5 ms. |
| `PMREMGenerator.fromScene(RoomEnvironment)` | 210–450 ms | Link síncrono dos shaders do PMREM (`getUniforms`), também inflado pela disputa com o paint. |

Causa: o atalho "usuário perto do cap. 01" (`quandoPerto(secao, '60%')`) disparava já no carregamento, porque a 1440×900 o cap. 01 começa colado na dobra. Com isso a stage nascia em t ≈ 0,2–0,6 s, antes do LCP e no meio do 1º paint.

Correção (contida, só em `after-lcp.ts` e `explosao.ts`):
- O atalho agora exige LCP visto **e** o cap. 01 15% dentro da tela (`quandoPerto(secao, '-15%')`).
- O caminho normal (`depoisDoLCP`) também espera a página assentar: 20 quadros seguidos com menos de 25 ms, com teto de 3 s.

Depois da correção:
- `getContext` caiu para ~10 ms.
- Sobra uma tarefa de ~215 ms em t ≈ 0,9 s: o link do PMREM. É compilação de shader HLSL no D3D11, sem paralelismo, porque `fromScene` desenha na hora. Fica documentada; tirá-la exigiria assar o ambiente offline (fora do escopo do M6).

Durante o scroll (3 execuções do script da QA, janelas `fase: 'scroll'`):
- 57–60 fps de média, **p5 59,5** em todas as janelas.
- No máximo 1 quadro > 50 ms por janela: 67–70 ms, sem script (`blockingDuration` 0), na saída do pin do cap. 01 (y ≈ 3000) e, às vezes, em y ≈ 2000. É trabalho de raster/compositor (soltar o pin e o 1º `drawImage` da sequência).
- **Nenhuma tarefa JS longa do motion no scroll.**
- Stage (vidro): 30–31 fps.

## Fase 3 (06/12/2026): scroll, fluidez, encaixe e janelas

### 1. Scroll que "disparava"
Medido com a posição de documento do cap. 03 e o `scrollHeight` a cada quadro, rolando a roda em passos fixos:
- **Salto de ~1.100 px no meio do scroll.** Quando a stage 3D chegava, a classe `.is-3d` trocava o layout do cap. 01 (poster → palco de 100svh) e o `ScrollTrigger.refresh()` encolhia a página. Se o usuário já tinha passado do cap. 01, tudo abaixo "pulava".
- **CLS de 1,67 no Chromium** (0,671 ao entrar e 0,999 ao sair do pin), vindo do `.explosao__palco`. É a troca static ↔ fixed do pin do ScrollTrigger.

Correção:
- Os dois "pins" (cap. 01 e cap. 02) agora são **`position: sticky`** no CSS. O capítulo tem 100svh de palco + o percurso (240svh e 200svh), e o ScrollTrigger só faz o scrub, com o gatilho no capítulo inteiro (`start: 'top top'`, `end: 'bottom bottom'`).
- Não há mais pin-spacer, troca static/fixed nem `anticipatePin`, e o scroll fica no compositor.
- O layout do palco (`.is-palco`) é aplicado **antes** de o ScrollTrigger medir; a chegada da stage só troca o poster pelo canvas.
- Marcador para testes: `section[data-pin="sticky"]` (substitui `.pin-spacer`).

Resultado no build, de 1024×700 a 1536×740:
- CLS durante o scroll: **0,0000** (antes 1,67).
- Nenhuma mudança de layout depois do 1º scroll (antes: −1.108 px).
- Maior Δ de scrollY por quadro = passo da roda (100 px), sem Δ negativo.
- Firefox e WebKit: palcos sticky com `top = 0` durante o percurso e nenhuma mudança de layout no scroll.

### 2. Fluidez
- `scrub: 1` nos dois capítulos (antes a montagem usava `scrub: true`, sem suavização). O índice da sequência anda suavizado e não pula quadros num giro rápido; o progresso da explosão também é interpolado por quadro.
- O vidro do cap. 00 virou 2 passos. O shader (caro) roda **≤ 30 fps em cadência fixa** num alvo próprio (`WebGLRenderTarget`); a composição na posição da âncora acontece a cada quadro de tela. Antes, o vidro só se movia a 30 fps e "tremia" em relação ao poster durante o scroll.
- A GPU redesenha a cada scroll/scrub, na taxa da tela.
- Amostras `stage` de `window.__motionFPS` trazem `cena: 'vidro' | 'gpu'`. O vidro dá 30,0 fps parado, tanto a 60 Hz quanto a 144 Hz. A GPU acompanha o scroll.

### 3. Encaixe das peças (modelo regenerado)
- As ventoinhas ficavam 0,5 cm para fora do shroud. Agora ficam **dentro das aberturas**: pás em z 1,42…2,06 e hub em z 1,33…2,03, contra a face do shroud em 2,13. O passo das pás caiu de 0,42 para 0,32 rad para caberem na espessura. A folga radial é 0,11 (pás até r 4,24; furo de 4,35).
- A base do dissipador **apoia no die** (antes atravessava os chips em 0,15). As aletas vão da base até logo abaixo do shroud (−1,00…1,00), sem tocar nos chips nem nas ventoinhas.
- O PCB vai até a face interna do suporte de I/O. As portas estão soldadas no PCB e atravessam o suporte. O suporte cobre a espessura da placa (−2,4…2,1). O conector de energia não encosta nas aletas.
- Na explosão, cada peça sai e volta **pelo próprio eixo de montagem** (`eixo` no `COREO`): ventoinhas, shroud, dissipador e heatpipes em +Z; chips, PCB e backplate em −Z; suporte em −X. Antes, o vetor centro→peça dava deriva lateral. Em p = 0, cada peça fica exatamente na posição montada.
- `npm run build:assets -- --gpu`:
  - GLB: 123,4 KB, 18.988 triângulos, 10 partes.
  - Sequência: d 1,69 MB AVIF, m 0,50 MB AVIF.
  - Posters: 6–28 KB AVIF.
  - Tudo dentro do orçamento.

### 4. Janela fora da tela cheia / regra de "estreito"
- A QA e eu não reproduzimos falha entre 1024 e 1600 px, nem com resize, no Chromium headless e headed (janela real com escala de 125%). O caso real era uma janela com escala do Windows que ficava com ≤ 768 px CSS e caía no lite pela regra antiga.
- **Nova regra (decisão do usuário):** lite só com ≤ 768 px em aparelho de toque, ou ≤ 599 px em qualquer aparelho. PC com mouse em 600–768 px anima. Implementada em `device.ts` (`MQ_ESTREITO`, `ehEstreito`, com teste) e em `gsap.ts` (mesma media query no `matchMedia`).
- A troca funciona **nos dois sentidos, sem recarregar**. Verificado: 560 → 1280 → 700 → 560 → 1366 com mouse, e 1024 ↔ 700 com toque.
- Janela estreita com mouse (600–799 px):
  - A GPU fica na faixa entre o título e as etiquetas, e a câmera recua para ela caber.
  - As etiquetas ficam em 2 colunas compactas embaixo, só com o nome; a descrição continua para leitor de tela.
  - O DPR segue o tipo de aparelho (≤ 2 com mouse, ≤ 1,5 no toque).
- Janelas baixas (ex.: 1024×700): a GPU e as 4 linhas de etiquetas se distribuem na **faixa livre medida** abaixo do título (`--banda-topo`/`--banda-alt`), e a câmera recua até a GPU caber. Antes, a GPU cobria o texto de apoio.
- O topo dos palcos desconta a **altura real do cabeçalho** (`--cabecalho-h`, por ResizeObserver), que vira 2 linhas em janelas estreitas.
- **Linhas-guia sem cruzamento** (pedido do lead, todas as larguras):
  - Na criação da stage e no resize, `distribuirEtiquetas` (`explode.ts`, com teste) escolhe a coluna e a linha de cada etiqueta para que as linhas-guia não se cruzem na pose de leitura (explosão completa).
  - Ela testa as 70 divisões em colunas × 4! × 4! ordens e, no empate, fica com a mais próxima de 01–04 | 05–08. Custa ~30 ms, fora do scroll.
  - A ordem do DOM e do leitor de tela continua 01–08; só a posição visual muda (`data-lado` + `--slot`).
  - Medido no build (600–1440 px): 0 cruzamentos com a explosão completa. Antes eram 1–2 em 600–799 px e 4 em 1440. No meio do movimento sobra no máximo 1 cruzamento transitório, com as peças ainda se separando.
- A legenda FIG. 01 do palco tem margem dos dois lados (`inset-inline: var(--page-pad)`); em 600 px, a 2ª linha fica a 27 px da borda.

## Achados do /code-review (06/12/2026)

1. **Etiquetas durante a carga.** A regra `opacity: 0` das etiquetas agora vale só com `.is-3d`, ou seja, com a stage pronta. Enquanto a stage carrega, as etiquetas ficam visíveis em duas colunas ao lado do poster; são a alternativa em texto ao 3D.
   - Ponto e linha-guia também só aparecem com `.is-3d`.
   - O poster fica entre as colunas, nas duas larguras.
   - A faixa abaixo do título (`--banda-topo`/`--banda-alt`) é medida por `src/scripts/motion/banda.ts`, sem three. O `explosao.ts` aplica a faixa quando o pin entra, a cada refresh do ScrollTrigger e quando o cabeçalho muda.
   - A criação tem teto `LIMITE_CRIACAO_MS` = 15 s. Se passar disso, `falhou` desfaz o pin e volta ao poster; se a stage chegar depois, é descartada.
   - Se o contexto WebGL cair entre os awaits da criação (`loadAsync`, `compileAsync`), a stage descarta o renderer e rejeita, e o capítulo volta ao poster.
   - Verificado com GLB atrasado 20 s: etiquetas visíveis (opacity 1) aos 4 s e poster sem pin aos 15 s. Com perda de contexto durante a criação: poster sem pin e etiquetas visíveis.
2. **Um só critério de "estreito" no palco:** `MQ_PALCO_ESTREITO = '(max-width: 49.99em)'`, em `banda.ts`.
   - A stage (enquadramento, faixa e vagas das etiquetas), o `explosao.ts` e o CSS de `Cap01Explosao.astro` usam essa mesma media query.
   - Antes eram `innerWidth < 800` e `clientWidth < 800`, que divergiam por causa da barra de rolagem.
   - O teste `explode.test.ts` garante que o CSS e os scripts usam a mesma string e que não sobra corte em px.
3. **Montagem após recriação pelo `gsap.matchMedia`.** O callback de quadro carregado agora é uma variável do módulo (`aoQuadroAtual`). Cada contexto substitui o callback e o cleanup o zera.
4. **Resize.** A busca das vagas das etiquetas (cerca de 30 ms) roda 150 ms depois do último resize. No meio tempo valem as vagas anteriores. No arraste de 1440 para 1000 px em 22 passos, não houve nenhum quadro com bloqueio (long-animation-frame).
5. **Cabeçalho muda de altura sem resize.** O ResizeObserver do `--cabecalho-h` chama `remedirStage()`: com a stage, `stage.remedir()`; sem ela, reaplica a faixa.

## Assets de terceiros considerados e descartados

Nenhum foi usado. Pela regra do PLAN.md (GPU procedural por padrão), não foi feita busca no Sketchfab. Se no futuro entrar um HDRI do **Poly Haven** (CC0), ele deve ser registrado aqui com a URL e a data.
