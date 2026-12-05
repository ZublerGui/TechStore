# 1. Papel, missão e regras inegociáveis

Você é o **lead** de um estúdio de front-end. Vai construir **do zero**, nesta pasta vazia, um site de vendas de peças de computador com cara de projeto feito à mão por profissionais. Pense em site de premiação, não em template. O tema é **escuro, inspirado em RTX**. Você coordena um **agent team** e não implementa sozinho o que é trabalho dos teammates.

Regras inegociáveis (valem para você e para todos os teammates):
- **Catálogo restrito** a 8 categorias, nesta ordem de navegação: **processadores, placas-mãe, memória RAM, placas de vídeo, armazenamento, fontes, coolers, gabinetes**. Não entram notebooks, monitores nem periféricos.
- Todo texto em **português do Brasil**. Preços em **R$**, sempre via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`. Datas no formato **DD/MM/AAAA**.
- **Preços nunca são inventados.** Cada preço exibido tem loja (KaBuM, Terabyte ou Pichau), URL de origem e data de verificação. Se não foi verificado, o valor é `null` e a interface mostra "preço não encontrado".
- **Use "inspirado em RTX" e nunca a marca**: nada de logos ou wordmarks da NVIDIA, GeForce ou RTX, nem de "RTX" no nome ou no logo da loja. Crie uma marca original. Nomes de produtos como "RTX 5070" aparecem só como dado do produto. **Não imite a identidade das lojas**: nada de logos, cores ou layout da KaBuM, Terabyte ou Pichau. Cite apenas o nome em texto, com link para a página do produto.
- Paleta **60/30/10**: 60% preto/grafite, 30% verde, 10% roxo (seção 4). O vidro é **customizado** e não pode parecer um `backdrop-filter: blur()` cru (seção 5).
- Desempenho e acessibilidade são critérios de aceite, não "extras" (seções 7 e 12).
- Não pule checkpoints. Quando eu disser "PARE", espere a minha resposta.

# 2. Como você vai trabalhar: fases e checkpoints

**Fase 0, Plano (você está em plan mode).** Leia este prompt inteiro e invoque o skill do plugin **frontend-design** para decidir a direção estética antes de qualquer código. Escreva no plano:
1. a direção estética escolhida (seção 4);
2. a árvore de pastas com o **dono de cada pasta**;
3. a lista de tarefas por teammate, com dependências e critério de aceite;
4. os riscos.

**PARE e me mostre o plano.** Só saia do plan mode depois que eu aprovar.

**Fase 1, Fundação (só você, sem time).**
- `git init`.
- Crie o projeto Astro 7 com o template mínimo e TypeScript estrito, em modo não interativo. Consulte `npm create astro@latest -- --help` e confirme a versão com `npx astro --version`.
- Instale as dependências base (seção 3).
- Salve este prompt inteiro, sem alterações, em `docs/briefing.md`. Os teammates não veem esta conversa, então as referências a "seção N" apontam para esse arquivo.
- Crie: `PLAN.md` (o plano aprovado, com tarefas e donos), `CLAUDE.md`, os arquivos de `.claude/agents/`, os de `.claude/skills/`, `.claude/settings.json` (seção 10), `src/lib/catalog/types.ts` com o contrato da seção 8 e `src/styles/tokens.css` com os tokens da seção 4.
- Ao editar `.claude/settings.json`, **mescle** o conteúdo e **preserve** a chave `env` que já existe.
- Faça um commit: `chore: fundação do projeto`.

**PARE** e me peça para fechar e reabrir o `claude` na pasta. É uma precaução para que agentes, skills e hooks recém-criados sejam carregados. Ao reabrir, eu vou colar "Continue da Fase 2 conforme PLAN.md".

**Fase 2, Time.** Crie o agent team da seção 11. Se aparecerem subagentes em vez de teammates, peça explicitamente um *agent team*. Acompanhe e redirecione o time. Não implemente tarefas dos teammates. Se você começar a fazer isso, pare e espere. Se achar que terminou cedo, revise o `PLAN.md` e continue.

Marcos e commits (feitos **só por você**; teammates **não** usam git, para não brigar pelo index):
- **M1:** tokens, componentes UI, schema e seed do catálogo. Commit `feat: design system + catálogo`.
- **M2:** páginas de loja e capítulos do scroll. Commit `feat: páginas e scroll story`.
- **M3:** integração e correções do QA. Commit `fix: qa`.

**PARE** depois de cada marco e me mostre os screenshots do QA.

**Fase 3, Verificação final.** Rode o ciclo da seção 12, use os skills nativos `/verify` e `/code-review` e entregue o checklist da Definição de Pronto preenchido.

**Fallback sem agent teams.** Se o recurso não estiver disponível, use os mesmos arquivos de `.claude/agents/` como **subagentes em paralelo, em background**, cada um com `isolation: worktree` no frontmatter. A worktree sai do branch padrão, então exige pelo menos um commit. Ao final, faça o merge dos branches você mesmo, na ordem catalogo → design → loja → motion → qa.

# 3. Stack (dezembro de 2026)

| Camada | Escolha | Por quê / observação |
|---|---|---|
| Framework | **Astro 7** (Rust compiler, Vite 8 + Rolldown) com **ilhas** | O catálogo é estático e ganha SEO com zero JS por padrão. Só carrinho, filtros, busca e o canvas 3D são ilhas. Use o **Fonts API** (`<Font />`), teste `security: { csp: true }` e use `astro dev --background` para não travar o terminal. |
| Linguagem | **TypeScript** estrito | Schemas com **Zod via `astro/zod`**. Content Collections para o catálogo. Se a API das collections mudou no Astro 7, use um módulo TS validado por script Zod. |
| Ilhas | TypeScript puro (custom elements / `<script>` do Astro) | Só adote **um** framework de UI (React *ou* Svelte) se uma ilha realmente precisar, e justifique no `PLAN.md`. |
| CSS | **CSS moderno escrito à mão** em `@layer reset, tokens, base, layout, components, utilities`, com nesting nativo, `@property`, cores em **OKLCH com fallback hex** e container queries | `@property` é Baseline desde 07/2024. O suporte a cascade layers, OKLCH e container queries **não foi verificado nesta pesquisa**: confira em caniuse antes de depender deles. Alternativa aceitável: Tailwind v4.3 com `@theme` próprio, mas o visual "feito à mão" vem dos tokens, não da ferramenta. |
| Animação | **GSAP 3.15+** com **ScrollTrigger** e **SplitText** (100% gratuitos, uso comercial incluso) | Use para pin, scrub, canvas e 3D. Confirme a versão com `npm view gsap version`. |
| Scroll nativo | **CSS scroll-driven animations** (`animation-timeline: scroll()/view()`) | Baseline desde 27/10/2026 (Chrome/Edge 115, Safari 26, Firefox 159). Envolva sempre em `@supports (animation-timeline: view())` e tenha fallback estático. |
| 3D | **Three.js**: `WebGPURenderer` com **fallback WebGL2**, `GLTFLoader` + `MeshoptDecoder` | **Um único** canvas 3D na home. WebGPU ainda falha em Linux e em parte do Firefox. |
| Assets 3D | **gltfpack** (`-cc -tc -kn`), KTX2, HDRI 1k da Poly Haven | Ver seção 6. |
| Smooth scroll | **Lenis: opcional, não pesquisado** | Só adote se não brigar com o scroll nativo nem com a acessibilidade. A integração (`lenis.on('scroll', ScrollTrigger.update)` + `gsap.ticker`) precisa ser validada na doc. Se houver dúvida, não use. |
| Testes | Playwright (e2e + screenshots) + **Playwright MCP** | Viewports de 390, 768 e 1440 px. |

# 4. Direção visual: "datasheet industrial noturno"

**Direção:** uma ficha técnica de hardware que ganhou vida. Hairlines, numeração de seções, tabelas de specs com numerais tabulares, desenhos técnicos (blueprint) das peças e luz verde de PCB no escuro. É mais estúdio de produto do que "loja gamer RGB".

**Regras anti-template** (coloque no `CLAUDE.md`):
- **Tipografia:** uma fonte display com personalidade técnica e uma mono para specs e preços, ambas variáveis e com licença aberta (OFL). Proibido usar Inter, Roboto, Arial ou system-ui como display. Use escala fluida com `clamp()` e `font-variant-numeric: tabular-nums` em preços e specs. Justifique o par de fontes no `PLAN.md`.
- **Grid:** layout editorial **assimétrico**, com colunas que quebram a simetria de 12, números de capítulo gigantes, legendas pequenas em mono e elementos que "sangram" para fora do container.
- **Estruturas proibidas:** hero com 3 cards de features, carrossel de depoimentos, **gradiente roxo→azul** e blobs decorativos genéricos.
- **Microinterações:** hover com deslocamento de 1–2 px e brilho na borda; foco visível bonito, nunca removido; botões com "luz de reflexo" que segue o cursor via custom property; transição de preço ao trocar de loja.
- **Profundidade:** vem de camadas, textura (grain) e luz, não de sombras genéricas.

**Paleta e tokens.** Os contrastes abaixo foram calculados com a fórmula WCAG 2.x.

| Token | Hex | OKLCH | Uso |
|---|---|---|---|
| `--bg-0` | #050607 | oklch(12.1% 0.004 245.5) | Fundo da página (base dos 60%) |
| `--bg-1` | #0A0C0E | oklch(15.3% 0.005 248.2) | Seções |
| `--bg-2` | #111417 | oklch(18.9% 0.008 248.2) | Cards |
| `--bg-3` | #181C20 | oklch(22.4% 0.010 248.3) | Elevado |
| `--bg-4` | #22272C | oklch(27.0% 0.012 248.3) | Hover e inputs |
| `--line` | #2E343A | oklch(32.2% 0.014 248.2) | Hairlines **decorativas** (só 1,2–1,7:1) |
| `--text` | #E8ECEF | oklch(94.1% 0.006 239.8) | Texto (17,68:1 no preto) |
| `--text-muted` | #9AA3AB | oklch(71.1% 0.016 244.8) | Texto secundário (5,88:1 em `--bg-4`) |
| `--green` | #76B900 | oklch(71.3% 0.194 130.8) | Verde principal (8,71:1 no preto) |
| `--green-hi` | #8FD400 | oklch(79.3% 0.211 129.4) | Hover, glow e foco |
| `--green-lo` | #5A8F00 | oklch(59.0% 0.161 130.8) | Pressionado (texto grande apenas sobre `--bg-4`) |
| `--green-deep` | #1F3300 | oklch(29.3% 0.078 129.5) | Superfícies tingidas de verde |
| `--purple` | #8B5CF6 | oklch(60.6% 0.219 292.7) | **Só preenchimento e glow**: falha como texto (4,36:1 em `--bg-2`) |
| `--purple-hi` | #A78BFA | oklch(70.9% 0.159 293.5) | **Texto roxo** (6,79:1 em `--bg-2`) |
| `--purple-cta` | #7C3AED | oklch(54.1% 0.247 293.0) | Botão roxo com **texto branco** (5,70:1) |
| `--purple-cta-deep` | #6D28D9 | oklch(49.1% 0.241 292.6) | Botão roxo pressionado (branco 7,10:1) |
| `--purple-deep` | #2E1065 | oklch(28.3% 0.135 291.1) | Base de glow |

Regras de contraste e de uso:
- Botão verde usa **texto preto** (8,71:1). **Nunca texto branco no verde** (2,41:1, reprova).
- Branco sobre `#8B5CF6` dá 4,23:1 e reprova; use `#7C3AED`.
- Bordas de inputs e controles precisam de **≥ 3:1**: use `--text-muted` ou `--green-lo`, nunca `--line`.
- O anel de foco é `--purple-hi` ou `--green-hi`.

**Como ler o 60/30/10:**
- Os **60%** são os grafites `--bg-*`, com leve matiz frio.
- Os **30% de verde** **não** são blocos verdes chapados. São superfícies tingidas (`--green-deep`, `color-mix(in oklch, #76B900 8%, #050607)`), hairlines, ícones, numeração, gráficos de specs e linhas dos blueprints. O `#76B900` saturado fica só em palavras-chave de títulos, CTAs primários, estados ativos e bordas de vidro.
- Os **10% de roxo** marcam **uma coisa por viewport**: CTA especial, badge de "menor preço", hotspot do brilho da borda ou bloom atrás da GPU no clímax.
- Gradientes verde→roxo só em bordas, com `linear-gradient(in oklch, …)`.
- Opcional: desloque o verde para `oklch(72% 0.19 135)` para deixar claro que é "inspirado", não oficial. Se fizer isso, recalcule os contrastes.

# 5. Receita de vidro premium (não é "blur de Windows")

O vidro é uma composição de camadas. O blur é só um ingrediente:
1. **Amostragem estendida.** O blur fica num filho `position:absolute; inset:0; height:200%; pointer-events:none`, com `-webkit-backdrop-filter` e `backdrop-filter: blur(16px) saturate(180%)`, recortado por `mask-image: linear-gradient(to bottom, black 50%, transparent 50%)`. Assim o vidro "pega" a luz das redondezas. Sem o `saturate`, as cores viram "plástico sujo". `overflow:hidden` só recorta isso no Chrome 142+, então use máscara. Para cantos arredondados, use uma máscara SVG inline (`mask-image: url(#id)`).
2. **Tinta escura, não branca:** algo como `background: oklch(18% 0.01 248 / .55)`.
3. **Borda de espessura.** Um segundo elemento logo abaixo do painel, com `backdrop-filter: blur(8px) brightness(1.2)`, `background: hsl(0 0% 100% / .1)` e máscara `linear-gradient(to bottom, black var(--thickness), transparent var(--thickness))`, com `--thickness: 4px`.
4. **Aro especular.** Use um `conic-gradient` na borda (1 px), animado por `@property`. Ele é verde, com hotspot roxo, e só anima em hover/foco ou no card em destaque:
   ```css
   @property --rim { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
   .glass::before { content:''; position:absolute; inset:0; border-radius:inherit; padding:1px;
     background: conic-gradient(from var(--rim), transparent 0 62%, var(--green) 74%, var(--purple) 80%, var(--green) 86%, transparent);
     mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; }
   .glass:is(:hover, :focus-within)::before { animation: rim 6s linear infinite; }
   @keyframes rim { to { --rim: 360deg; } }
   @media (prefers-reduced-motion: reduce) { .glass::before { animation: none; } }
   ```
5. **Grain:** ruído estático de baixa opacidade (`feTurbulence` renderizado **uma vez** para PNG ou data URI, sem animação). Ele mata o banding e o visual "Acrylic".
6. **Refração no próprio conteúdo** (funciona em qualquer navegador). Use `feTurbulence type="fractalNoise" numOctaves="3"` → `feDisplacementMap in="SourceGraphic" xChannelSelector="R" yChannelSelector="G"`, com região do filtro estendida (`x=-10% width=120%`) e um ID único por instância. Aplique em títulos ou badges, não em texto corrido.
7. **"Liquid glass" real, só no Chromium.** `backdrop-filter: url(#filtro)` com `feTurbulence` (baseFrequency 0.012), `feDisplacementMap`, `feGaussianBlur` e overscan `inset:-20px`. Safari e Firefox **não renderizam nada**, e o `@supports` do Safari dá falso positivo. Por isso a detecção é `CSS.supports('backdrop-filter','url(#x)')` **mais** uma checagem de Chromium (`navigator.userAgentData?.brands`), que adiciona `html.liquid-ok`. Os outros navegadores ficam com as camadas 1–5.
8. **Vidro em shader:** **um único** elemento hero. Use a técnica da Codrops: Three.js com WebGPU/TSL, SDF de caixa arredondada, dispersão por taps de IOR e rim com fresnel; o número de taps é o controle de qualidade no mobile. A alternativa é `MeshPhysicalMaterial` com `transmission: 1`, `thickness: 0.5–1`, `roughness: 0.05–0.15` e HDRI. O shader roda a no máximo **30 fps** e pausa fora da tela.

**Limites:**
- No máximo **2–3 painéis com backdrop-filter por viewport** no mobile.
- **Nunca** use `backdrop-filter` em elemento que se move a cada frame.
- `backdrop-filter` cria um containing block, o que muda o comportamento de filhos `position: fixed`.
- No Firefox, `sticky` com ancestral que tem overflow e border-radius quebra o blur. `overscroll-behavior: none` ajuda contra flicker.
- Sobre arte estática, prefira uma cópia **pré-borrada** do fundo dentro do painel, sem filtro ao vivo. A técnica é conhecida, mas não tem fonte primária: meça antes de adotar.

# 6. Scroll story com fundo de peças de PC (home)

Configure tudo num só lugar com `gsap.matchMedia()`, usando as condições `{ isDesktop: '(min-width: 800px)', isMobile: '(max-width: 799px)', reduceMotion: '(prefers-reduced-motion: reduce)' }`. Com `reduceMotion`, os elementos vão direto ao estado final, sem pin e sem scrub.

| Capítulo | O que acontece | Tecnologia |
|---|---|---|
| 00 Abertura | Título com SplitText. O **poster AVIF da GPU é o elemento de LCP**. O elemento de vidro em shader entra depois do LCP. | GSAP + imagem estática; 3D lazy |
| 01 Explosão | GPU genérica fixada (`pin: true, scrub: 1`). Shroud, fans, aletas do dissipador, PCB, backplate e bracket se afastam ao longo de vetores de explosão (centro da peça − centro do modelo, normalizado), com leve rotação e câmera em dolly. Etiquetas DOM em cards de vidro posicionadas com `Vector3.project()` e `style.transform`. Bloom roxo no clímax. | Three.js glTF com partes **nomeadas** |
| 02 Montagem | Gabinete sendo montado quadro a quadro: 60–120 frames AVIF/WebP com ~1280 px no desktop e metade da resolução no mobile, num canvas. Use o helper `imageSequence` do GSAP (`scrollTrigger: { start: 0, end: 'max', scrub: true }`). O helper só tem onload no 1º frame, então crie **um preloader próprio** com progresso. | Canvas + ScrollTrigger |
| 03 Camadas | **Fundo de peças**: blueprints SVG (RAM, M.2, CPU, fan, fonte, placa-mãe) em 3 camadas de parallax. As linhas se desenham com `stroke-dashoffset`. Mais uma barra de progresso de leitura. | CSS `animation-timeline: view()`/`scroll()` dentro de `@supports`, sem JS |
| 04 Categorias | As 8 categorias como "capítulos de datasheet", cada uma com faixa de preço real (menor e maior PIX do seed). | CSS + dados |
| 05 Menor preço | Comparação viva KaBuM × Terabyte × Pichau num produto em destaque, com a data da consulta. | Componente de preço |

**Assets e licenças:**
- **Poly Haven** (HDRIs e texturas) é CC0 e pode ser usado livremente.
- **Sketchfab:** confira a licença de cada modelo. CC BY exige crédito com link; **NC proíbe uso comercial**; ND proíbe alteração; assets "editorial" não servem para uso promocional.
- **Nada de modelos com logos de NVIDIA, GeForce, RTX** ou de fabricantes. Retexturize ou modele.
- **Plano B, que é o padrão se não achar um asset limpo:** uma GPU **procedural** em Three.js. Caixas e cilindros, aletas com `InstancedMesh` e partes nomeadas. Os frames do capítulo 02 podem ser renderizados desse mesmo modelo.
- Registre crédito e licença de todo asset em `docs/assets.md`.

**Pipeline 3D:**
- Comprima com `gltfpack -i gpu.gltf -o gpu.glb -cc -tc -kn`. O `-kn` preserva os nomes das partes; sirva o arquivo com gzip.
- No loader, chame `loader.setMeshoptDecoder(MeshoptDecoder)`.
- Metas: modelo com ≤ 2–3 MB comprimido e ≤ 50–100 mil triângulos. Texturas KTX2 com ≤ 1024² (2048² só no hero). Ambiente com HDRI 1k, no lugar de luzes dinâmicas.

**Fallbacks:** sirva um **poster AVIF estático** no lugar do WebGL e troque pins e scrubs por fades simples quando qualquer uma destas condições for verdadeira:
- `(max-width: 768px)`
- `navigator.hardwareConcurrency <= 4`
- `navigator.deviceMemory <= 4`
- `prefers-reduced-motion: reduce`

O canvas recebe `aria-hidden="true"` e precisa de uma alternativa em texto.

# 7. Orçamento de performance

Metas de Core Web Vitals no nível "bom", medidas no p75:
- **LCP ≤ 2,5 s**
- **INP ≤ 200 ms**
- **CLS ≤ 0,1**

Na verificação de laboratório, o alvo é **Lighthouse mobile ≥ 90** em Performance (a meta é deste projeto).

**Orçamentos estimados** (são metas nossas, não números oficiais):
- JS por rota de catálogo ou produto: **≤ 100 KB gzip**.
- Home antes do 3D: **≤ 150 KB gzip**.
- Three.js: chunk **separado**, carregado por `import()` só depois do LCP ou ao entrar no viewport. Ele soma algo na faixa de 150–250 KB gzip.
- Image sequence: **≤ 8–12 MB no desktop**, metade disso no mobile.

**Regras de runtime:**
- Renderize **sob demanda**. Pare o loop com `renderer.setAnimationLoop(null)` quando o canvas sair da tela (IntersectionObserver) e quando chegar `visibilitychange` com `document.hidden`.
- Limite o DPR: `Math.min(devicePixelRatio, 1.5)` no mobile e `2` no desktop. Multiplique por 0,8 se o FPS cair.
- Mantenha draw calls na casa das **poucas centenas** e use instancing.
- Anime só `transform` e `opacity`.
- Aplique `will-change` apenas durante a animação (ligue no `onEnter`, desligue no `onLeave`).

**Imagens e fontes:**
- Imagens em **AVIF + WebP** via `<picture>` ou o componente de imagem do Astro, sempre com `width` e `height`. JPEG XL não funciona no Edge.
- Fontes self-hosted pelo Fonts API do Astro, com `font-display: swap`, fallback com size-adjust e preload só da fonte display.

# 8. Catálogo e preços

**Contrato** (`src/lib/catalog/types.ts`, criado por você na Fase 1):
```ts
export type Loja = 'KaBuM' | 'Terabyte' | 'Pichau';
export type Categoria = 'processadores' | 'placas-mae' | 'memoria-ram' | 'placas-de-video'
  | 'armazenamento' | 'fontes' | 'coolers' | 'gabinetes';
export type Socket = 'AM4' | 'AM5' | 'LGA1700' | 'LGA1851';
export type Disponibilidade = 'disponivel' | 'esgotado' | 'indisponivel' | 'pre-venda' | 'nao-encontrado';

export interface PrecoLoja {
  loja: Loja;
  precoPix: number | null;                 // reais, ex. 2289.99; null = não verificado
  parcelado: { parcelas: number; valorParcela: number } | null;
  url: string | null;                      // página de onde o preço foi lido
  verificadoEm: string | null;             // 'AAAA-MM-DD'
  origem: 'loja-navegador' | 'loja-cache' | 'agregador-meupc' | null;
  disponibilidade: Disponibilidade;
  vendedor?: string;                       // ex. 'TERABYTE via marketplace KaBuM'
  observacao?: string;                     // ex. 'PIX deduzido, reverificar'
}

export type Specs =
  | { categoria: 'processadores'; socket: Socket; nucleos: number; threads: number; boostGHz: number; tdpW: number | null }
  | { categoria: 'placas-mae'; socket: Socket; chipset: string; formato: 'ATX' | 'mATX' | 'ITX'; memoria: 'DDR4' | 'DDR5'; wifi: boolean | null }
  | { categoria: 'memoria-ram'; tipo: 'DDR4' | 'DDR5'; capacidadeGB: number; modulos: number; velocidadeMTs: number; cl: number }
  | { categoria: 'placas-de-video'; chip: string; vramGB: number; tipoMemoria: string; tgpW: number | null; comprimentoMm: number | null; fonteRecomendadaW: number | null }
  | { categoria: 'armazenamento'; capacidadeGB: number; interface: string; leituraMBs: number | null; gravacaoMBs: number | null }
  | { categoria: 'fontes'; potenciaW: number; eficiencia: string; modular: 'full' | 'semi' | 'nao' | null; conector12V2x6: boolean | null }
  | { categoria: 'coolers'; tipo: 'air' | 'aio'; radiadorMm: number | null; alturaMm: number | null }
  | { categoria: 'gabinetes'; formato: string; gpuMaxMm: number | null; coolerMaxMm: number | null; fansInclusos: number | null };

export interface Produto {
  id: string; slug: string; categoria: Categoria; marca: string; modelo: string;
  codigoFabricante?: string; specs: Specs;
  precos: PrecoLoja[];                      // sempre 3 entradas, uma por loja
  imagens: { src: string; alt: string; credito?: string; licenca?: string }[];
  fontesSpecs: string[];                    // URLs das specs
}
```

**Regras de dados** (time Catálogo):
- `menorPreco(produto)` considera só entradas com `disponibilidade === 'disponivel'` e `precoPix !== null`.
- O site mostra "Menor preço no PIX: <loja>", a frase **"preço consultado em DD/MM/AAAA"** e a origem (ex.: "via meupc.net"). Se o preço tiver mais de 7 dias, aparece o selo "pode estar desatualizado".
- Se um preço não foi lido, ele fica `null`. **Nunca estime.**
- `npm run validate:catalog` falha nestes casos:
  - preço sem `url`;
  - preço sem `verificadoEm`;
  - um produto que não tem exatamente as 3 lojas;
  - specs fora do schema.
- **Reverificação e preenchimento de lacunas** (prioridade: **Pichau e Terabyte**).
  - **Quando:** sempre que o catálogo for atualizado, a partir do navegador (Playwright MCP).
  - **Ordem de fontes:** primeiro a página do produto na loja. A Terabyte costuma abrir com URLs `?p=`. A Pichau bloqueia leitura automática; nesse caso, use as páginas `/peca/...` do **meupc.net** e marque `origem: 'agregador-meupc'`.
  - **Preços suspeitos:** a Terabyte às vezes exibe o placeholder "R$ 000,00". Ignore esse valor.
  - **Limites:** respeite robots.txt e os termos das lojas. **Não** contorne bloqueios, CAPTCHA ou proteção anti-bot, e não crie scraper em produção. Os preços são dados curados, versionados no git.
- **Parcelamento:** na KaBuM é 10x sem juros e o PIX fica ~10% abaixo do total. Na Terabyte é 12x e o PIX tem 15% de desconto. Na Pichau, via meupc, é 12x.
- **Volatilidade:** os preços de dez/2026 estão inflados pela alta de RAM e NAND. RAM e SSD estão especialmente caros. Há anomalias reais de promoção, como o 14600KF mais barato que o 14400F e o 245K mais barato que o 245KF: mantenha como observado e reverifique.
- **Specs:** preencha `tdpW`, `tgpW` e `comprimentoMm` só a partir das páginas oficiais da AMD, Intel ou do fabricante, com a URL em `fontesSpecs`. Sem fonte, o valor fica `null`.

## SEED (preços reais; KB = KaBuM, TB = Terabyte, Pi = Pichau)

Datas em 2026. O formato de cada célula é "PIX · parcelado". Toda célula vazia ou "não encontrado" vira `precoPix: null` com `disponibilidade: 'nao-encontrado'`.

Origem dos dados:
- Datas sem outra indicação são **05/12** (KaBuM lida no navegador ou páginas de 05/12).
- "cache dd/mm" é uma cópia armazenada daquela data.
- Os preços de Pichau vieram do meupc.net e foram consultados em 05/12, sem horário da loja.

### Processadores (specs do título no KaBuM; TDP = `null` até confirmar no fabricante)
| Modelo (código) | Socket | N/T | Boost | KaBuM | Terabyte | Pichau |
|---|---|---|---|---|---|---|
| AMD Ryzen 5 5500 (100-100000457BOX) | AM4 | 6/12 | 4,2 GHz | R$ 599,99 · 10x R$ 70,58 · [KB](https://www.kabum.com.br/produto/320799/processador-amd-ryzen-5-5500-3-6ghz-4-2ghz-max-turbo-cache-19mb-6-nucleos-12-threads-am4-sem-video-integrado-100-100000457box) | não encontrado | não encontrado |
| AMD Ryzen 5 7600 (100-100001015BOX) | AM5 | 6/12 | 5,1 GHz | R$ 1.299,99 · 10x R$ 152,94 · [KB](https://www.kabum.com.br/produto/405799/processador-amd-ryzen-5-7600-3-8ghz-5-1ghz-max-turbo-cache-38mb-6-nucleos-12-threads-am5-com-video-integrado-100-100001015box) | não encontrado ([URL](https://www.terabyteshop.com.br/produto/23415/processador-amd-ryzen-5-7600-38ghz-51ghz-turbo-6-cores-12-threads-am5-com-cooler-amd-wraith-stealth-100-100001015box)) | R$ 1.199,99 · 12x R$ 117,65 · via meupc ([Pi](https://www.pichau.com.br/processador-amd-ryzen-5-7600-6-core-12-threads-3-8ghz-5-1ghz-turbo-cache-38mb-am5-100-100001015box)) |
| AMD Ryzen 5 8600G (100-100001237BOX) | AM5 | 6/12 | 5,0 GHz | R$ 1.512,09 · 10x R$ 177,89 · vendedor não confirmado · [KB](https://www.kabum.com.br/produto/520365/processador-amd-ryzen-5-8600g-4-3-ghz-5-0ghz-max-turbo-cache-22mb-6-nucleos-12-threads-am5-com-video-integrado-100-100001237box) | não encontrado | não encontrado |
| AMD Ryzen 5 9600X (100-100001405WOF) | AM5 | 6/12 | 5,4 GHz | R$ 1.499,99 · 10x R$ 176,46 · [KB](https://www.kabum.com.br/produto/609956/processador-amd-ryzen-5-9600x-3-9-ghz-5-4-ghz-max-turbo-cache-38mb-6-nucleos-12-threads-am5-com-video-integrado-100-100001405wof) | não encontrado | não encontrado |
| AMD Ryzen 7 7800X3D (100-100000910WOF) | AM5 | 8/16 | 5,0 GHz | R$ 1.999,99 · 10x R$ 235,29 · [KB](https://www.kabum.com.br/produto/426262/processador-amd-ryzen-7-7800x3d-4-2ghz-5-0ghz-max-turbo-cache-104mb-8-nucleos-16-threads-am5-com-video-integrado-100-100000910wof) | indisponível ([TB](https://www.terabyteshop.com.br/produto/24769/processador-amd-ryzen-7-7800x3d-42ghz-50ghz-turbo-8-cores-16-threads-am5-sem-cooler-100-100000910wof?p=1360309)) | não encontrado |
| AMD Ryzen 7 9800X3D (100-100001084WOF) | AM5 | 8/16 | 5,2 GHz | R$ 2.289,99 · 10x R$ 254,44 · [KB](https://www.kabum.com.br/produto/662405/processador-amd-ryzen-7-9800x3d-4-7ghz-5-2ghz-max-turbo-cache-104mb-8-nucleos-16-threads-am5-com-video-integrado-100-100001084wof) | R$ 2.999,99 · 12x R$ 294,12 · [TB](https://www.terabyteshop.com.br/produto/32518/processador-amd-ryzen-7-9800x3d-47ghz-52ghz-turbo-8-cores-16-threads-am5-sem-cooler-100-1000001084wof) | R$ 2.289,99 · 12x R$ 224,51 · via meupc ([Pi](https://www.pichau.com.br/processador-amd-ryzen-7-9800x3d-8-core-16-threads-4-7ghz-5-2ghz-turbo-cache-104mb-am5-100-100001084wof)) |
| AMD Ryzen 9 9900X (100-100000662WOF) | AM5 | 12/24 | 5,6 GHz | R$ 2.399,99 · 10x R$ 282,35 · [KB](https://www.kabum.com.br/produto/609952/processador-amd-ryzen-9-9900x-4-4-ghz-5-6-ghz-max-turbo-cache-76mb-12-nucleos-24-threads-am5-com-video-integrado-100-100000662wof) | não encontrado | não encontrado |
| AMD Ryzen 9 9950X3D (100-100000719WOF) | AM5 | 16/32 | 5,7 GHz | R$ 4.499,99 · 10x R$ 529,41 · [KB](https://www.kabum.com.br/produto/708039/processador-amd-ryzen-9-9950x3d-4-4-ghz-5-7-ghz-max-turbo-cache-144mb-16-nucleos-32-threads-am5-com-video-integrado-100-100000719wof) | não encontrado | não encontrado |
| Intel Core i5-12400F (BX8071512400F) | LGA1700 | 6/12 | 4,4 GHz | R$ 899,99 · 10x R$ 105,88 · [KB](https://www.kabum.com.br/produto/283718/processador-intel-core-i5-12400f-2-5ghz-4-4ghz-max-turbo-cache-18mb-6-nucleos-12-threads-lga-1700-sem-video-integrado-bx8071512400f) | não encontrado | não encontrado |
| Intel Core i5-14400F (BX8071514400F) | LGA1700 | 10/16 | 4,7 GHz | R$ 1.299,99 · 10x R$ 152,94 · [KB](https://www.kabum.com.br/produto/904658/processador-intel-core-i5-14400f-2-5ghz-4-70-ghz-max-turbo-cache-20mb-10-nucleos-16-threads-lga-1700-sem-video-integrado-bx8071514400f) | R$ 999,99 · 12x R$ 98,04 · **cache 11/10, desatualizado** · [TB](https://www.terabyteshop.com.br/produto/27612/processador-intel-core-i5-14400f-35-ghz-47ghz-turbo-14-geracao-10-cores-16-threads-lga-1700-bx8071514400f) | não encontrado |
| Intel Core i5-14600KF (BX8071514600KF) | LGA1700 | 14/20 | 5,3 GHz | R$ 1.199,99 · 10x R$ 141,17 · [KB](https://www.kabum.com.br/produto/497579/processador-intel-core-i5-14600kf-3-5ghz-5-3-ghz-max-turbo-cache-24mb-14-nucleos-20-threads-lga-1700-sem-video-integrado-bx8071514600kf) | não encontrado | não encontrado |
| Intel Core Ultra 5 225F (BX80768225F) | LGA1851 | 10/10 | 4,9 GHz | R$ 699,99 · 10x R$ 82,35 · [KB](https://www.kabum.com.br/produto/697000/processador-intel-core-ultra-5-225f-3-3ghz-4-9ghz-turbo-cache-20mb-10-nucleos-10-threads-lga-1851-sem-video-integrado-bx80768225f) | não encontrado | não encontrado |
| Intel Core Ultra 5 245K (BX80768245K) | LGA1851 | 14/14 | 5,2 GHz | R$ 799,99 · 10x R$ 94,11 · [KB](https://www.kabum.com.br/produto/645180/processador-intel-core-ultra-5-245k-4-2ghz-5-2ghz-turbo-cache-24mb-14-nucleos-14-threads-lga-1851-com-video-integrado-bx80768245k) | não encontrado | não encontrado |
| Intel Core Ultra 7 265K (BX80768265K) | LGA1851 | 20/20 | 5,5 GHz | R$ 1.999,99 · 10x R$ 235,29 · [KB](https://www.kabum.com.br/produto/645178/processador-intel-core-ultra-7-265k-3-9ghz-5-5ghz-turbo-cache-30mb-20-nucleos-20-threads-lga-1851-com-video-integrado-bx80768265k) | não encontrado | não encontrado |

### Placas-mãe (KaBuM; Terabyte e Pichau = não encontrado em todas)
| Modelo | Socket · chipset · formato · RAM | KaBuM |
|---|---|---|
| MSI PRO A620M-B EVO | AM5 · A620 · mATX · DDR5 | R$ 369,99 · 10x R$ 41,11 · [KB](https://www.kabum.com.br/produto/992998/placa-mae-msi-pro-a620m-b-evo-amd-am5-matx-ddr5-proa620ambevo) |
| ASUS TUF Gaming A620AM-PLUS | AM5 · A620 · mATX · DDR5 | R$ 578,99 · 10x R$ 64,33 · [KB](https://www.kabum.com.br/produto/929601/placa-mae-asus-tuf-gaming-a620am-plus-amd-am5-m-atx-ddr5-90mb1n30-m0eay0) |
| ASUS B650M-AYW Wi-Fi | AM5 · B650 · mATX · DDR5 | R$ 745,99 · 10x R$ 82,88 · [KB](https://www.kabum.com.br/produto/726929/placa-mae-asus-b650m-ayw-wi-fi-am5-matx-ddr5-wi-fi-bluetooth-90mb1ki0-m0eay0) |
| Gigabyte B650M Gaming WiFi Rev 1.0 | AM5 · B650 · mATX · DDR5 | R$ 999,99 · 10x R$ 111,10 · [KB](https://www.kabum.com.br/produto/513870/placa-mae-gigabyte-b650m-gaming-rev-1-0-amd-am5-matx-ddr5-rgb-wifi-preto-b650m-gaming-wifi) |
| MSI B850M Gaming Plus WIFI6E | AM5 · B850 · mATX · DDR5 | R$ 1.299,99 · 10x R$ 144,44 · [KB](https://www.kabum.com.br/produto/941251/placa-mae-msi-b850m-gaming-plus-wifi6e-amd-am5-micro-atx-ddr5-wi-fi-b850mgpwifi6e) |
| ASUS TUF Gaming B850-PLUS WIFI | AM5 · B850 · ATX · DDR5 | R$ 1.799,99 · 10x R$ 199,99 · [KB](https://www.kabum.com.br/produto/725579/placa-mae-asus-tuf-b850-plus-wifi-amd-am5-atx-ddr5-wi-fi-7-preto-tuf-gaming-b850-plus-wifi) |
| Gigabyte X870 AORUS ELITE WIFI7 | AM5 · X870 · ATX · DDR5 | R$ 2.499,99 · 10x R$ 277,77 · [KB](https://www.kabum.com.br/produto/904857/placa-mae-gigabyte-x870-aorus-elite-wifi7-amd-am5-atx-ddr5-rgb-wi-fi-7-bluetooth-preto-9mx87el7-00-g11) |
| MSI X870E Gaming Plus WIFI | AM5 · X870E · ATX · DDR5 | R$ 2.899,99 · 10x R$ 322,22 · [KB](https://www.kabum.com.br/produto/941248/placa-mae-msi-x870e-gaming-plus-wifi-amd-am5-atx-ddr5-wi-fi-x870egpw) |
| Gigabyte B550M Aorus Elite Rev 1.3 | AM4 · B550 · mATX · DDR4 | R$ 692,99 · 10x R$ 76,99 · [KB](https://www.kabum.com.br/produto/114781/placa-mae-gigabyte-b550m-aorus-elite-rev-1-3-amd-am4-micro-atx-ddr4-preto-b550m-aorus-elite) |
| ASUS TUF Gaming B550M-Plus | AM4 · B550 · mATX · DDR4 | R$ 759,99 · 10x R$ 84,44 · [KB](https://www.kabum.com.br/produto/115216/placa-mae-asus-tuf-gaming-b550m-plus-amd-am4-matx-ddr4-preto-90mb14a0-c1bay0) |
| MSI PRO B760M-P (DDR5) | LGA1700 · B760 · mATX · DDR5 | R$ 594,99 · 10x R$ 66,11 · [KB](https://www.kabum.com.br/produto/941242/placa-mae-msi-pro-b760m-p-intel-lga-1700-micro-atx-ddr5-prob760p) |
| ASUS Prime B760M-A D4 | LGA1700 · B760 · mATX · **DDR4** | R$ 799,99 · 10x R$ 88,88 · [KB](https://www.kabum.com.br/produto/404816/placa-mae-asus-prime-b760m-a-intel-lga-1700-d4-matx-ddr4-preto-90mb1d00-m0eay0) |
| ASUS Prime Z790-P Wi-Fi | LGA1700 · Z790 · ATX · DDR5 | R$ 1.753,99 · 10x R$ 175,39 · URL de produto não capturada ([busca KB](https://www.kabum.com.br/busca/placa-mae-z890-b860-z790)) |
| ASUS B860M AYW Gaming WIFI | LGA1851 · B860 · mATX · DDR5 | R$ 1.029,99 · 10x R$ 108,41 · URL de produto não capturada ([busca KB](https://www.kabum.com.br/busca/placa-mae-z890-b860-z790)) |
| ASUS Z890 AYW Gaming WIFI W | LGA1851 · Z890 · ATX · DDR5 | R$ 1.999,99 · 10x R$ 222,22 · [KB](https://www.kabum.com.br/produto/642999/placa-mae-asus-z890-ayw-gaming-wifi-w-intel-atx-ddr5-wi-fi-90mb1i60-m0eay0) |
| ASUS Prime Z890-P WIFI | LGA1851 · Z890 · ATX · DDR5 | R$ 2.199,99 · 10x R$ 244,44 · [KB](https://www.kabum.com.br/produto/643000/placa-mae-asus-prime-z890-p-wifi-intel-atx-ddr5-wi-fi-preto-90mb1i70-m0eay0) |

### Memória RAM (cobertura fraca: é prioridade de coleta)
| Modelo | Specs | KaBuM | Terabyte | Pichau |
|---|---|---|---|---|
| Kingston Fury Beast 16GB DDR4 3200 CL16 (KF432C16BB1/16) | DDR4 · 1x16GB · 3200 · CL16 | R$ 1.499,99 · 10x R$ 149,99 · cache 04/12 · [KB](https://www.kabum.com.br/produto/172366/memoria-ram-kingston-fury-beast-16gb-3200mhz-ddr4-cl16-preto-kf432c16bb1-16) | não encontrado | não encontrado |
| Kingston Fury Beast EXPO 32GB (2x16) DDR5 6000 CL30 (KF560C30BBEK2-32) | DDR5 · 2x16GB · 6000 · CL30 | R$ 6.459,99 · 10x R$ 759,99 · cache 05/12 · [KB](https://www.kabum.com.br/produto/616568/memoria-ram-kingston-fury-beast-expo-32gb-2x16gb-6000mt-s-ddr5-dimm-cl30-preto-kf560c30bbek2-32) | não encontrado | não encontrado ([URL](https://www.pichau.com.br/memoria-kingston-fury-beast-32gb-2x16gb-ddr5-6000mhz-c30-preto-kf560c30bbek2-32)) |
| Kingston Fury Beast 32GB (2x16) DDR5 6000 CL40 (KF560C40BBK2-32) | DDR5 · 2x16GB · 6000 · CL40 | não encontrado | indisponível ([TB](https://www.terabyteshop.com.br/produto/20397/memoria-ddr5-kingston-fury-beast-32gb-2x16gb-6000mhz-black-kf560c40bbk2-32)) | não encontrado |

### Placas de vídeo
| Modelo | Chip · VRAM | KaBuM | Terabyte |
|---|---|---|---|
| Gigabyte RX 9050 Gaming OC 8G | RX 9050 · 8GB GDDR6 | R$ 2.599,99 · 10x R$ 305,88 · [KB](https://www.kabum.com.br/produto/1053619/placa-de-video-gigabyte-rx-9050-gaming-oc-8gb-amd-radeon-8gb-gddr6-128bit-gv-r9050gaming-oc-8gd) | R$ 2.198,99 · 12x R$ 215,59 · [TB 43022](https://www.terabyteshop.com.br/produto/43022) |
| MSI RTX 5050 Shadow 2X OC 8G | RTX 5050 · 8GB GDDR7 | não encontrado | R$ 3.199,99 · 12x R$ 313,72 · [TB 44895](https://www.terabyteshop.com.br/produto/44895) |
| ASUS Dual RTX 5060 OC 8G | RTX 5060 · 8GB GDDR7 | R$ 3.799,99 · 10x R$ 447,05 · [KB](https://www.kabum.com.br/produto/1052410/placa-de-video-rtx-5060-dual-oc-asus-8gb-gddr7-90yv0ps0-m0na00) | R$ 3.549,99 · 12x R$ 348,04 · [TB 36243](https://www.terabyteshop.com.br/produto/36243) |
| MSI RTX 5060 8G Ventus 2X OC | RTX 5060 · 8GB GDDR7 | R$ 3.799,99 · 10x R$ 399,99 · [KB](https://www.kabum.com.br/produto/997884/placa-de-video-msi-geforce-rtx5060-8gb-gdrr7-ventus-oc-edition-2x-128-bits-912-v537-054) | R$ 3.649,99 · 12x R$ 357,84 · [TB 36248](https://www.terabyteshop.com.br/produto/36248) |
| Zotac RTX 5060 Twin Edge OC 8G | RTX 5060 · 8GB GDDR7 | R$ 3.599,99 · 10x R$ 399,99 · [KB](https://www.kabum.com.br/produto/1078268/placa-de-video-zotac-gaming-rtx-5060-twin-edge-oc-nvidia-geforce-8gb-gddr7-128-bits-dual-fan-dlss-4-zt-b50600h-10m) | esgotado · [TB 43745](https://www.terabyteshop.com.br/produto/43745) |
| MSI RTX 5060 Ti 8G Ventus 2X OC Plus | RTX 5060 Ti · 8GB GDDR7 | R$ 4.199,99 · 10x R$ 494,11 · [KB](https://www.kabum.com.br/produto/751906/placa-de-video-msi-rtx-5060-ti-8g-ventus-2x-oc-plus-nvidia-geforce-8gb-gddr7-128-bit-2617-mhz-fp4-e-dlss-4-ray-tracing-g506t-8v2cp) | não encontrado |
| ASUS Prime RTX 5060 Ti O16G | RTX 5060 Ti · 16GB GDDR7 | R$ 6.299,99 · 10x R$ 741,17 · [KB](https://www.kabum.com.br/produto/730379/placa-de-video-asus-prime-rtx-5060-ti-o16g-nvidia-geforce-16gb-gddr7-128-bits-2602mhz-opengl-4-6-ray-tracing-90yv0mh2-m0na00) | R$ 5.989,99 · 12x R$ 587,25 · [TB 35792](https://www.terabyteshop.com.br/produto/35792) |
| Gigabyte RTX 5060 Ti Gaming OC 16G | RTX 5060 Ti · 16GB GDDR7 | não encontrado | R$ 5.973,99 · 12x R$ 585,69 · [TB 35800](https://www.terabyteshop.com.br/produto/35800) |
| Palit RTX 5070 Infinity 3 12G | RTX 5070 · 12GB GDDR7 | R$ 6.999,99 · 10x R$ 795,45 · **pré-venda** · [KB](https://www.kabum.com.br/produto/989623/placa-de-video-palit-rtx-5070-infinity-3-nvidia-geforce-12gb-gddr7-192bit-3-dp-e-hdmi-ne75070019k9-gb2050s) | R$ 6.799,99 · 12x R$ 666,67 · [TB 35242](https://www.terabyteshop.com.br/produto/35242) |
| ASUS Dual RTX 5070 O12G | RTX 5070 · 12GB GDDR7 | R$ 6.999,99 · 10x R$ 777,77 · [KB](https://www.kabum.com.br/produto/1076357/placa-de-video-asus-dual-nvidia-geforce-rtx-5070-12gb-gddr7-dual-rtx5070-o12g) | não encontrado |
| Gigabyte RTX 5070 Gaming OC 12G | RTX 5070 · 12GB GDDR7 | não encontrado | R$ 6.999,99 · 12x R$ 686,27 · [TB 34884](https://www.terabyteshop.com.br/produto/34884) |
| MSI RTX 5070 Ti 16G Ventus 3X OC | RTX 5070 Ti · 16GB GDDR7 · **300 W, 303 mm, fonte rec. 750 W, 1x 16 pinos** | R$ 11.999,00 · 10x R$ 1.199,90 · cache 05/12 · [KB](https://www.kabum.com.br/produto/726011/placa-de-video-rtx-5070-ti-16gb-gddr7-256bits-ventus-3x-oc-msi-912-v531-092) | indisponível · [TB](https://www.terabyteshop.com.br/produto/34716/placa-de-video-msi-nvidia-geforce-rtx-5070-ti-ventus-3x-oc-16gb-gddr7-dlss-ray-tracing-g507t-16v3c) |
| ASUS Prime RTX 5070 Ti OC 16G | RTX 5070 Ti · 16GB GDDR7 | não encontrado | R$ 10.299,99 · 12x R$ 1.009,80 · [TB](https://www.terabyteshop.com.br/produto/34579/placa-de-video-asus-prime-nvidia-geforce-rtx-5070-ti-oc-edition-16gb-gddr7-dlss-ray-tracing-prime-rtx5070ti-o16g) |
| Palit RTX 5080 GamingPro OC V1 16G | RTX 5080 · 16GB GDDR7 | R$ 13.999,99 · 10x R$ 1.555,55 · [KB](https://www.kabum.com.br/produto/1088882/placa-de-video-palit-geforce-rtx-5080-gamingpro-oc-v1-nvidia-geforce-16gb-gddr7-256-bits-ne75080s19t2-gb2031y) | R$ 13.149,99 · 12x R$ 1.289,22 · [TB 41158](https://www.terabyteshop.com.br/produto/41158) |
| Zotac RTX 5080 Solid Core OC 16G | RTX 5080 · 16GB GDDR7 | R$ 13.999,99 · 10x R$ 1.555,55 · [KB](https://www.kabum.com.br/produto/1086061/placa-de-video-zotac-rtx-5080-solid-core-oc-nvidia-geforce-16gb-gddr7-256bits-zt-b50800j2-10a-) | R$ 12.799,99 · 12x R$ 1.254,90 · [TB 43103](https://www.terabyteshop.com.br/produto/43103) |
| MSI RTX 5080 16G Shadow 3X OC | RTX 5080 · 16GB GDDR7 | R$ 14.759,98 · 10x R$ 1.639,99 · [KB](https://www.kabum.com.br/produto/776956/placa-de-video-rtx-5080-shadow-3x-oc-16g-msi-nvidia-geforce-16gb-gddr7-256bits-dlss-ray-tracing-912-v531-031) | R$ 13.459,99 · 12x R$ 1.319,61 · [TB 35003](https://www.terabyteshop.com.br/produto/35003) |
| ASUS TUF Gaming RTX 5090 32G | RTX 5090 · 32GB GDDR7 | R$ 49.999,99 · 10x R$ 5.882,35 · [KB](https://www.kabum.com.br/produto/700805/placa-de-video-asus-rtx5090-tuf-gaming-nvidia-geforce-32gb-gddr7-g-sync-ray-tracing-dlss-4-hdr-90yv0ly1-m0na00) | não encontrado |
| Zotac RTX 5090 Solid OC 32G | RTX 5090 · 32GB GDDR7 | não encontrado | R$ 45.899,99 · 12x R$ 4.500,00 · [TB 42587](https://www.terabyteshop.com.br/produto/42587) |
| Gigabyte RX 9070 Gaming OC 16G | RX 9070 · 16GB GDDR6 | R$ 7.099,99 · 10x R$ 835,29 · [KB](https://www.kabum.com.br/produto/734680/placa-de-video-gigabyte-rx-9070-gaming-oc-amd-radeon-16gb-gddr6-256-bit-opengl-4-6-gv-r9070gaming-oc-16gd) | não encontrado |
| ASUS Prime RX 9070 XT O16G | RX 9070 XT · 16GB GDDR6 | R$ 7.799,99 · 10x R$ 917,64 · [KB](https://www.kabum.com.br/produto/690385/placa-de-video-asus-prime-rx-9070-xt-o16g-amd-radeon-16gb-gddr6-axial-tech-opengl-4-6-90yv0l71-m0na00) | não encontrado |
| Gigabyte RX 9070 XT Gaming OC ICE 16G | RX 9070 XT · 16GB GDDR6 | não encontrado | R$ 6.899,99 · 12x R$ 676,47 · [TB 40805](https://www.terabyteshop.com.br/produto/40805) |
| Gigabyte RX 9060 XT Gaming OC 16G | RX 9060 XT · 16GB GDDR6 · **TBP 160 W, 1x 8 pinos** | esgotado · [KB](https://www.kabum.com.br/produto/877866/placa-de-video-amd-gigabyte-radeon-rx9060-xt-16gb-gaming-oc-gddr6-128bits-9vr906xtgo-00-g10) | não encontrado |

Pichau: nenhum preço de GPU verificado. Há URLs para a Palit 5070 Infinity 3 ([Pi](https://www.pichau.com.br/placa-de-video-palit-geforce-rtx-5070-infinity-3-12gb-gddr7-192-bit-ne75070019k9-gb2050s-nac)) e para a Gigabyte 5070 Gaming OC ([Pi](https://www.pichau.com.br/placa-de-video-gigabyte-geforce-rtx-5070-gaming-oc-12gb-gddr7-192-bit-gv-n5070gaming-oc-12gd)). As URLs de Terabyte que só têm o ID não foram testadas sem o slug; confirme cada uma.

### Gabinetes
| Modelo | Specs | KaBuM | Terabyte |
|---|---|---|---|
| NZXT H5 Flow Preto (CC-H52FB-01) | Mid-Tower · GPU até **410 mm** · 2 fans 120 mm | R$ 599,99 · 10x R$ 66,66 · [KB](https://www.kabum.com.br/produto/692553/gabinete-nzxt-h5-flow-mid-tower-atx-lateral-em-vidro-preto-cc-h52fb-01) | não encontrado |
| Montech AIR 903 Base Preto | Mid-Tower · GPU até **400 mm** · 3 fans 140 mm | PIX `null` (≈ R$ 579,99 deduzido, reverificar) · 10x R$ 64,44 · [KB](https://www.kabum.com.br/produto/905381/gabinete-gamer-montech-air-903-base-mid-tower-painel-frontal-em-mesh-preto-air903basebk) | não encontrado |
| Corsair 3500X RS-R ARGB Preto | Mid-Tower · GPU até **425 mm** · cooler até **170 mm** · 3 fans | PIX `null` (≈ R$ 569,99 deduzido) · 10x R$ 63,33 · cache 04/12 · [KB](https://www.kabum.com.br/produto/989686/gabinete-gamer-corsair-3500x-rsr-argb-mid-tower-lateral-e-frontal-em-vidro-temperado-3-ventoinhas-rsr-argb-preto-cc-9011322-ww) | não encontrado |
| Corsair 2500D Airflow Branco | Mid-Tower mATX | não encontrado | R$ 699,99 · 12x R$ 68,63 · **cache 14/10** · [TB 41726](https://www.terabyteshop.com.br/produto/41726) |

### Fontes (todos os preços são da Terabyte em **cache de 14/10/2026**; a KaBuM tinha RM750e, XPG Core Reactor II 850 e MWE Gold 850 V3 esgotadas)
| Modelo | Potência · eficiência | Terabyte |
|---|---|---|
| MSI MAG A650BNL | 650 W · Bronze | R$ 299,99 · 12x R$ 29,42 (TB 39233) |
| MSI MAG A750BN PCIE5 | 750 W · Bronze | R$ 389,99 · 12x R$ 38,24 (TB 37334) |
| MSI MAG A750GN PCIE5 | 750 W · Gold · ATX 3.1 | R$ 529,99 · 12x R$ 51,96 (TB 42529) |
| Cooler Master MWE Gold 750 V3 | 750 W · Gold · ATX 3.1 | R$ 369,99 · 12x R$ 36,28 (TB 38212) |
| SuperFrame Leadex III 850W | 850 W · Gold | R$ 599,99 · 12x R$ 58,83 (TB 40172) |
| Corsair RM1000e | 1000 W · Cybenetics Gold · full modular | R$ 1.099,99 · 12x R$ 107,85 (TB 37189) |

Fonte dos preços: [busca Terabyte "fonte corsair"](https://www.terabyteshop.com.br/busca?str=fonte+corsair). Para preço de dezembro, **todas precisam ser recoletadas**.

### Armazenamento
| Modelo | Specs | KaBuM | Terabyte |
|---|---|---|---|
| Kingston NV3 1TB (SNV3S/1000G) | NVMe PCIe 4.0 · 6000/4000 MB/s | R$ 1.103,99 · 10x R$ 137,99 · vendedor TERABYTE via marketplace KaBuM · cache 05/12 · [KB](https://www.kabum.com.br/produto/633107/ssd-kingston-1tb-padrao-nv3-m-2-2280-nvme-4-0-gen-4x4-leitura-6000-e-gravacao-4000mbps-ultra-rapido-snv3s-1000g) | não encontrado |
| Kingston NV3 500GB (SNV3S/500G) | NVMe PCIe 4.0 · 5000/3000 MB/s | R$ 802,43 · 10x R$ 94,40 · vendedor Kometa · cache 01/12 · [KB](https://www.kabum.com.br/produto/645681/ssd-500gb-kingston-nv3-m-2-2280-pcie-4-0-nvme-leitura-gravacao-5000-3000-mb-s-snv3s-500g) | não encontrado |
| WD_Black SN850X 1TB c/ heatsink | NVMe Gen4 · 7300/6300 MB/s | não encontrado | indisponível · [TB](https://www.terabyteshop.com.br/produto/23013/ssd-wd-black-sn850x-1tb-m2-nvme-leitura-7300mbs-e-gravacao-6300mbs-wds100t2xhe) |
| Kingston A400 480GB | SATA III 2,5" | não encontrado | R$ 629,90 · 12x R$ 61,75 (TB 19382) |
| Adata SU650 480GB | SATA III | não encontrado | R$ 479,90 · 12x R$ 47,05 (TB 12221) |
| Synex V2 512GB | SATA III | não encontrado | R$ 469,90 · 12x R$ 46,07 (TB 43837) |

### Coolers
| Modelo | Specs | KaBuM | Terabyte |
|---|---|---|---|
| Corsair iCUE LINK TITAN 360 RX LCD | AIO 360 | R$ 1.129,99 · 10x R$ 132,94 · cache 04/12 · [KB](https://www.kabum.com.br/produto/688189/water-cooler-corsair-icue-link-titan-360-rx-lcd-aio-360mm-amd-e-intel-preto-cw-9061023-ww) | não encontrado |
| DeepCool LS720 SE 360 ARGB | AIO 360 | R$ 457,20 · 10x R$ 50,80 · marketplace · **cache 02/11** · [KB](https://www.kabum.com.br/produto/1078433/water-cooler-deepcool-ls720-se-360mm-argb-preto) | não encontrado |
| Thermalright Peerless Assassin 120 | Air torre dupla · **157 mm** | esgotado · [KB](https://www.kabum.com.br/produto/636077/air-cooler-thermalright-peerless-assassin-120-black-amd-intel-120mm-preto) | indisponível · [TB](https://www.terabyteshop.com.br/produto/31511/cooler-para-processador-thermalright-peerless-assassin-120mm-preto) |
| Noctua NH-U12 SE | Air 120 mm | não encontrado | R$ 569,99 · 12x R$ 55,88 (TB 34975) |
| DeepCool AG400 G2 ARGB | Air 120 mm | não encontrado | R$ 139,99 · 8x R$ 20,59 (TB 42937) |
| be quiet! Pure Rock 3 LX | Air 120 mm | não encontrado | R$ 209,99 · 12x R$ 20,59 (TB 38352) |
| Noctua NH-D15 G2 HBC | Air torre dupla 140 mm | não encontrado | R$ 1.259,99 · 12x R$ 123,53 (TB 39862) |

Lacunas conhecidas que o time Catálogo deve tentar preencher:
- Ryzen 5 5600, Core Ultra 9 285K, Intel Arc B580 e RX 9060 XT em estoque.
- Quase toda a Pichau.
- Placas-mãe, RAM, SSD e coolers na Terabyte.
- Fontes com preço de dezembro.
- Os parcelamentos de Pi via meupc que aparecem só em alguns itens.

# 9. Páginas e funcionalidades

**Rotas:**
- `/`: scroll story da seção 6.
- `/[categoria]`: listagem.
- `/produto/[slug]`: página do produto.
- `/carrinho`.
- `/busca`.
- `/sobre-os-precos`: explica a metodologia de coleta, a volatilidade e o fato de não termos vínculo com as lojas.
- `404`.

**Listagem:**
- Grid editorial com o card mostrando menor preço, loja e data.
- Ordenação por menor preço, maior preço e nome.
- **Filtros facetados** que vivem na URL (compartilháveis):

| Categoria | Filtros |
|---|---|
| Processadores | marca, socket, núcleos |
| Placas-mãe | socket, chipset, formato, DDR4/DDR5 |
| Memória RAM | tipo, capacidade, velocidade, CL |
| Placas de vídeo | fabricante do chip, VRAM, fonte recomendada |
| Fontes | potência, eficiência, modular |
| Armazenamento | interface, capacidade |
| Coolers | air/AIO, altura |
| Gabinetes | GPU máxima |

- Todas as categorias têm faixa de preço e "só disponíveis".
- Cada faceta mostra uma contagem. Tem botão "limpar" e os filtros funcionam pelo teclado.

**Produto:**
- Galeria e tabela de specs com numerais tabulares.
- **Tabela comparativa KaBuM × Terabyte × Pichau** com PIX, parcelado, disponibilidade, data e link externo (`rel="noopener"`). A menor é destacada com o badge roxo de "menor preço".
- Avisos de compatibilidade e produtos relacionados.

**Dicas de compatibilidade** (`src/lib/compat`, com testes unitários):
- **CPU ↔ placa-mãe:** os sockets AM4, AM5, LGA1700 e LGA1851 precisam ser iguais.
- **Placa-mãe ↔ RAM:** DDR4 e DDR5 precisam bater. Atenção à B760, que existe nas duas versões.
- **GPU ↔ fonte:** a potência da fonte deve ser ≥ `fonteRecomendadaW`. Ex.: a RTX 5070 Ti Ventus pede 750 W.
- **GPU ↔ gabinete:** `comprimentoMm` ≤ `gpuMaxMm`. Ex.: 303 mm cabe no H5 Flow, que aceita 410 mm.
- **Cooler ↔ gabinete:** a altura do cooler deve ser ≤ `coolerMaxMm`. Ex.: o PA120 tem 157 mm e o 3500X aceita 170 mm.
- Se faltar um dado (`null`), mostre "não foi possível checar", **nunca** "compatível".

**Carrinho (100% no cliente):**
- Salvo em `localStorage`.
- Drawer e página própria.
- Mostra o total por loja e o "menor total possível", com a melhor loja de cada item.
- Checklist de compatibilidade do conjunto.
- `aria-live` anuncia quando um item é adicionado.
- **Não existe checkout real.** O botão leva às páginas das lojas.

**Busca:**
- Índice JSON estático gerado no build e uma ilha leve.
- Ignora acentos e maiúsculas/minúsculas.

**Acessibilidade (WCAG 2.1 AA):**
- Contrastes da seção 4.
- Skip link, foco visível, navegação completa pelo teclado e landmarks.
- `alt` em todas as imagens.
- Alvos de toque ≥ 24 px (meta do projeto).
- Movimento reduzido respeitado.

**Responsivo:** 390, 768 e 1440 px.

# 10. Arquivos da Fase 1

**`CLAUDE.md`** (curto e objetivo). Contém:
- as regras da seção 1;
- a stack da seção 3;
- tokens e regras anti-template da seção 4;
- os limites das seções 5 e 7;
- as regras de dados da seção 8;
- o mapa de pastas com os donos;
- o aviso "teammates não usam git; dependências novas são pedidas ao lead";
- os comandos `npm run dev | check | build | validate:catalog | test:e2e`.

**`.claude/agents/`** (o corpo de cada arquivo resume o papel e aponta para o `CLAUDE.md`):
```markdown
---
name: design-system
description: Dono do design system (tokens 60/30/10, tipografia, grid, layouts, componentes UI, receita de vidro, blueprints SVG). Use proativamente para src/styles, src/components/ui, src/layouts e public/art.
tools: Read, Write, Edit, Glob, Grep, Bash
model: opus
effort: high
color: green
---
Você é o diretor de arte e engenheiro de CSS. Siga CLAUDE.md e os skills design-tokens-rtx e glass-premium. Só edite suas pastas.
```
```markdown
---
name: motion-3d
description: Dono da scroll story, GSAP, CSS scroll-driven, Three.js e assets 3D/sequências. Use para src/components/story, src/scripts/motion, src/three, public/models, public/sequences e src/pages/index.astro.
tools: Read, Write, Edit, Glob, Grep, Bash
model: opus
effort: high
color: purple
---
Você é engenheiro de motion e WebGL. Siga CLAUDE.md e os skills scroll-story e performance-budget. Um único canvas 3D. Sempre com fallback e reduced-motion.
```
```markdown
---
name: catalog-data
description: Dono dos dados de catálogo e preços (schema, seed, reverificação de preços KaBuM/Terabyte/Pichau, specs, compatibilidade). Use para src/content, src/lib/catalog, src/lib/compat, scripts e src/pages/sobre-os-precos.astro.
model: sonnet
color: cyan
---
Você é engenheiro de dados. Nunca invente preço ou spec: sem fonte, o valor é null. Siga o skill catalog-data.
```
```markdown
---
name: ecommerce-ui
description: Dono das páginas de loja (listagem, filtros, produto, carrinho, busca, 404). Use para src/pages/[categoria], src/pages/produto, carrinho, busca, src/components/shop, src/islands e src/lib/cart.
tools: Read, Write, Edit, Glob, Grep, Bash
model: sonnet
color: blue
---
Você é engenheiro de front-end de e-commerce. Use só componentes de src/components/ui e dados de src/lib/catalog. JS mínimo.
```
```markdown
---
name: qa-perf-a11y
description: QA de performance, acessibilidade e regressão visual com Playwright MCP. Use proativamente após cada marco. Não edita src/; abre tarefas para os donos.
model: sonnet
color: yellow
---
Você é o QA. Mede, prova com screenshots e números e reporta ao dono do arquivo. Siga o skill performance-budget.
```
Os agentes `catalog-data` e `qa-perf-a11y` ficam sem `tools` de propósito: assim eles herdam todas as ferramentas, inclusive o Playwright MCP e a web.

**`.claude/skills/<nome>/SKILL.md`** (frontmatter `name` + `description`; corpo com no máximo ~40 linhas):
- `design-tokens-rtx`: a tabela de tokens, as regras de contraste e o significado do 60/30/10. Regra: proibido usar cor fora dos tokens.
- `glass-premium`: as 8 camadas da seção 5, os limites e o snippet do aro.
- `scroll-story`: os capítulos da seção 6, o padrão `gsap.matchMedia()`, o `@supports` do scroll-driven e as regras de licença de assets.
- `performance-budget`: as metas da seção 7. Passos: `npm run build`, somar o JS gzip por rota em `dist/`, rodar o Lighthouse mobile e capturar screenshots com o Playwright MCP em 390/768/1440. Use `allowed-tools: Bash(npm *) Bash(npx *)`.
- `catalog-data`: o contrato da seção 8, o fluxo de reverificação (loja → meupc para a Pichau → Terabyte `?p=`), "nunca inventar" e o formato de data.

**`.claude/settings.json`.** Mescle com a chave `env` que já existe. A estrutura do hook `TaskCompleted` foi inferida do exemplo documentado de `PostToolUse`; se `/doctor` reclamar, ajuste.
```json
{
  "env": { "CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS": "1" },
  "permissions": { "allow": ["Bash(npm *)", "Bash(npx *)", "Bash(node *)"] },
  "hooks": {
    "TaskCompleted": [
      { "hooks": [ { "type": "command", "command": "node .claude/hooks/quality-gate.mjs" } ] }
    ]
  }
}
```
**`.claude/hooks/quality-gate.mjs`** é um script em Node, que funciona no Windows. Ele roda `npm run check` (astro check) e `npm run validate:catalog` com `execSync`. Se falhar, escreve as últimas ~4 000 letras da saída em `stderr` e sai com **`process.exit(2)`**: isso bloqueia a conclusão da tarefa e devolve o erro ao teammate. **Não** rode `build` nesse hook, porque builds simultâneos brigam por `dist/`. O build completo fica para os marcos.

# 11. Fase 2: o agent team

Crie um agent team com **5 teammates**, usando os tipos de agente acima: `design`, `motion`, `catalogo`, `loja` e `qa`. Defina **5–6 tarefas por teammate** na lista compartilhada, com dependências:
- `loja` depende de D1/D5 e de C1/C5;
- `motion` depende de D1;
- `qa` começa por Q1/Q2.

Teammates **não** veem esta conversa. Por isso, use exatamente estes spawn prompts, que já trazem todo o contexto.

**design:**
> "Você é `design` (agente design-system). Leia CLAUDE.md, PLAN.md, as seções 4–5 de `docs/briefing.md` e os skills design-tokens-rtx e glass-premium. Você é dono APENAS de `src/styles/**`, `src/components/ui/**`, `src/layouts/**` e `public/art/**`. Direção: 'datasheet industrial noturno', escuro, inspirado em RTX, sem marcas da NVIDIA. Tarefas:
> - D1: `tokens.css` completo em `@layer`, com hex + OKLCH, mais uma página interna `/_styleguide`.
> - D2: par de fontes OFL via Fonts API do Astro, escala fluida e numerais tabulares.
> - D3: `BaseLayout`, header com nav de vidro sticky (amostragem estendida), footer e skip link.
> - D4: `Glass.astro` (variantes panel, card, nav, badge), com aro `@property`, grain e detecção de liquid-glass só no Chromium.
> - D5: `Button` (primário verde com texto preto; especial #7C3AED com texto branco; ghost), `Badge`, `Price` (BRL + data), `Input`, `Select`, `Checkbox`, `Range` e `Skeleton`, todos com estados de foco e disabled.
> - D6: blueprints SVG originais de GPU, CPU, RAM, M.2, fan, fonte, placa-mãe e gabinete, para o fundo e para os ícones de categoria.
>
> Contraste mínimo de 4,5:1 no texto e 3:1 em controles. Não use git. Peça dependências novas ao lead. Avise `loja` e `motion` quando D1 e D5 estiverem prontos."

**motion:**
> "Você é `motion` (agente motion-3d). Leia CLAUDE.md, PLAN.md, as seções 5–7 de `docs/briefing.md` e os skills scroll-story e performance-budget. Você é dono de `src/components/story/**`, `src/scripts/motion/**`, `src/three/**`, `public/models/**`, `public/sequences/**` e `src/pages/index.astro`. Use os tokens e componentes de `design`; não os edite. Tarefas:
> - M1: infraestrutura de motion (registro do GSAP + ScrollTrigger + SplitText, um `gsap.matchMedia()` central, detecção de aparelho fraco, pausa por IntersectionObserver e `visibilitychange`, carregamento do 3D depois do LCP).
> - M2: modelo de GPU com partes nomeadas. Use um asset CC0 ou CC-BY comercial sem logos, ou um modelo procedural. Passe por `gltfpack -cc -tc -kn`, com ≤ 2–3 MB.
> - M3: capítulo Explosão (WebGPU com fallback WebGL2, pin + scrub, vetores de explosão, etiquetas DOM via `Vector3.project()`, render sob demanda, DPR limitado).
> - M4: capítulo Montagem (60–120 frames AVIF/WebP, versão mobile com metade da resolução, preloader com progresso).
> - M5: fundo de peças em parallax com CSS scroll-driven dentro de `@supports`, título com SplitText e um único vidro em shader limitado a 30 fps.
> - M6: fallbacks (poster AVIF, reduced-motion, mobile) e medição de FPS.
>
> Créditos e licenças vão em `docs/assets.md`. Não use git."

**catalogo:**
> "Você é `catalogo` (agente catalog-data). Leia CLAUDE.md, PLAN.md, as seções 8–9 de `docs/briefing.md` e o skill catalog-data. Você é dono de `src/content/**`, `src/lib/catalog/**`, `src/lib/compat/**`, `scripts/**` e `src/pages/sobre-os-precos.astro`. O contrato está em `src/lib/catalog/types.ts`. Tarefas:
> - C1: schema Zod e collection, mais `npm run validate:catalog`.
> - C2: converter o SEED da seção 8 de `docs/briefing.md` em dados. Mantenha `null` onde está 'não encontrado' e marque `origem` e `verificadoEm` exatamente como no seed.
> - C3: reverificar os preços pelo navegador (Playwright MCP), com prioridade para Pichau e Terabyte, e preencher as lacunas. Sem preço lido, o valor é `null`. Nunca contorne bloqueios ou CAPTCHA. Registre URL e data.
> - C4: preencher TDP, TGP, comprimento e fonte recomendada só a partir das páginas oficiais, com a URL em `fontesSpecs`.
> - C5: funções `porCategoria`, `facetas`, `filtrar`, `buscar`, `menorPreco`, `formatBRL`, `formatData` e `idadeDoPreco`.
> - C6: regras de compatibilidade com testes, mais o texto da página /sobre-os-precos.
>
> Avise `loja` quando C1 e C5 estiverem prontos. Não use git."

**loja:**
> "Você é `loja` (agente ecommerce-ui). Leia CLAUDE.md, PLAN.md e as seções 8–9 de `docs/briefing.md`. Você é dono de `src/pages/[categoria]/**`, `src/pages/produto/**`, `src/pages/carrinho.astro`, `src/pages/busca.astro`, `src/pages/404.astro`, `src/components/shop/**`, `src/islands/**` e `src/lib/cart/**`. Use APENAS os componentes de `src/components/ui` e as funções de `src/lib/catalog` e `src/lib/compat`. Tarefas:
> - L1: listagem por categoria com ordenação.
> - L2: ilha de filtros facetados que guarda o estado na URL, acessível pelo teclado.
> - L3: página de produto com specs e a tabela comparativa das 3 lojas (menor preço, 'preço consultado em DD/MM/AAAA', links externos) e avisos de compatibilidade.
> - L4: carrinho em `localStorage`, com drawer + página, totais por loja, menor total possível, checklist de compatibilidade e `aria-live`.
> - L5: busca com índice JSON estático.
> - L6: estados de vazio, esgotado, preço desatualizado e 404, além do responsivo em 390/768/1440.
>
> Meta de JS ≤ 100 KB gzip por rota. Não use git."

**qa:**
> "Você é `qa` (agente qa-perf-a11y). Leia CLAUDE.md, PLAN.md, as seções 7, 9 e 12 de `docs/briefing.md` e o skill performance-budget. Você é dono de `tests/**`, `playwright.config.ts` e `docs/qa/**`. Não edite `src/`: crie tarefas para o dono e mande mensagem a ele. Tarefas:
> - Q1: Playwright com projetos Chromium, Firefox e WebKit, mais `npm run test:e2e`.
> - Q2: script de orçamento (JS gzip por rota, peso de assets) e Lighthouse mobile.
> - Q3: auditoria de acessibilidade (contraste dos tokens, teclado, foco, reduced-motion emulado, labels).
> - Q4: e2e do fluxo home → categoria → filtro → produto → carrinho, mais a busca.
> - Q5: checar que o liquid-glass aparece só no Chromium e que o fallback funciona no Firefox e no WebKit, além dos fallbacks de 3D no mobile.
> - Q6: a cada marco, screenshots via Playwright MCP em 390/768/1440 e um resumo com números para o lead."

Seu papel como lead:
- Aprovar planos.
- Resolver conflitos de pastas.
- Instalar dependências pedidas, porque `package.json` e `astro.config.*` são seus.
- Integrar.
- Fazer os commits dos marcos.

# 12. Verificação e Definição de Pronto

O ciclo de verificação de cada marco, sempre de máquina limpa:
1. `npm ci && npm run check && npm run validate:catalog && npm run build && npm run test:e2e`
2. Lighthouse mobile na home, numa categoria e num produto.
3. Screenshots em 390/768/1440.
4. Navegação só por teclado.
5. Teste com `prefers-reduced-motion` emulado.

O que falhar vira tarefa para o dono do arquivo.

**Definição de Pronto (entregue este checklist preenchido):**
- [ ] As 8 categorias e só elas. Tudo em pt-BR, com R$ e datas DD/MM/AAAA.
- [ ] Todo preço exibido tem loja, URL e "preço consultado em DD/MM/AAAA". Valores `null` aparecem como "preço não encontrado". `validate:catalog` passa.
- [ ] A comparação entre KaBuM, Terabyte e Pichau mostra o menor preço e o selo de desatualizado quando o preço tem mais de 7 dias.
- [ ] Os avisos de compatibilidade (socket, DDR, fonte, comprimento da GPU, altura do cooler) têm testes passando.
- [ ] O carrinho funciona sem backend e mostra totais por loja.
- [ ] Paleta 60/30/10 só com tokens. Nenhum texto com contraste abaixo do AA. Nenhum logo da NVIDIA ou das lojas.
- [ ] O vidro usa as camadas customizadas. O liquid-glass aparece só no Chromium e os outros navegadores têm fallback testado.
- [ ] A scroll story funciona com GSAP e CSS scroll-driven. Reduced-motion e mobile usam os fallbacks estáticos. Há um único canvas 3D, que pausa fora da tela.
- [ ] LCP ≤ 2,5 s, CLS ≤ 0,1 e INP ≤ 200 ms (alvo). Lighthouse mobile ≥ 90. Os orçamentos de JS e assets foram respeitados e estão reportados.
- [ ] Os screenshots em 390/768/1440 estão em `docs/qa/`. Os créditos de assets estão em `docs/assets.md`.
- [ ] O `README.md` em pt-BR explica como rodar, atualizar preços e publicar.
- [ ] Os commits dos marcos M1, M2 e M3 foram feitos.

Comece agora pela **Fase 0**, em plan mode.

---

## Anexo: fontes e limitações

**Fontes principais:**
- **Claude Code** (docs oficiais): [Agent teams](https://code.claude.com/docs/en/agent-teams.md), [Subagents](https://code.claude.com/docs/en/sub-agents.md), [Skills](https://code.claude.com/docs/en/skills.md), [Hooks](https://code.claude.com/docs/en/hooks.md), [Plugins](https://code.claude.com/docs/en/discover-plugins.md) e o [plugin frontend-design](https://claude.com/ja-jp/plugins/frontend-design).
- **Playwright MCP:** [playwright.dev](https://playwright.dev/mcp/clients/claude-code).
- **Stack:**
  - Frameworks: [Astro 7](https://astro.build/blog/astro-7/), [Astro 6](https://astro.build/blog/astro-6), [Next.js 16.4](https://nextjs.org/blog/next-16-4) (a alternativa descartada) e [Tailwind v4.3](https://tailwindcss.com/blog/tailwindcss-v4-3).
  - Animação: [GSAP gratuito](https://webflow.com/blog/gsap-becomes-free), [scroll-driven animations como Baseline](https://web-platform-dx.github.io/web-features-explorer/features/scroll-driven-animations) e [WebGPU nos navegadores](https://web.dev/blog/webgpu-supported-major-browsers).
  - Desempenho: [limites de Core Web Vitals](https://web.dev/articles/defining-core-web-vitals-thresholds?hl=en).
- **Vidro, scroll e performance:**
  - Vidro: [Josh Comeau, backdrop-filter](https://joshwcomeau.com/css/backdrop-filter), [Liquid glass: 6 ways](https://dev.to/devyatov/liquid-glass-on-the-web-6-ways-to-build-it-with-css-and-svg-3m07), [liqvued](https://ivoyt.github.io/liqvued/guide/browser-compatibility), [@property Baseline](https://web.dev/blog/at-property-baseline.md.txt) e [Codrops liquid glass](https://tympanus.net/codrops/?p=120372).
  - Scroll: [GSAP imageSequence](https://gsap.com/docs/v3/HelperFunctions/helpers/imageSequenceScrub) e [gsap.matchMedia](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()).
  - 3D e performance: [gltfpack](https://raw.githubusercontent.com/zeux/meshoptimizer/master/gltf/README.md), [R3F scaling](https://r3f.docs.pmnd.rs/advanced/scaling-performance) e [Codrops, cenas eficientes](https://tympanus.net/codrops/2025/02/11/building-efficient-three-js-scenes-optimize-performance-while-maintaining-quality/).
  - Licenças: [Poly Haven](https://polyhaven.com/license) e [Sketchfab](https://sketchfab.com/licenses).
  - Cor e contraste: [verde NVIDIA #76B900](https://brandpalettes.com/nvidia-colors/) e [WebAIM](https://webaim.org/articles/contrast/).
- **Preços:**
  - KaBuM: [processadores](https://www.kabum.com.br/hardware/processadores), [placas-mãe](https://www.kabum.com.br/hardware/placas-mae) e [placas de vídeo](https://www.kabum.com.br/hardware/placa-de-video-vga).
  - Terabyte: [listagem NVIDIA](https://www.terabyteshop.com.br/hardware/placas-de-video/nvidia-geforce).
  - meupc.net: [Ryzen 5 7600](https://meupc.net/peca/b2e5Sd/processador-amd-ryzen-5-7600-100100001015box) e [Ryzen 7 9800X3D](https://meupc.net/peca/K7D58o/cpu-amd-ryzen-7-9800x3d-100-1000001084wof).

**Limitações que você precisa saber:**
- **Preços**
  - **Pichau:** só 2 preços verificados (Ryzen 5 7600 e Ryzen 7 9800X3D, ambos via meupc.net). O site bloqueia leitura automática.
  - **Terabyte:** boa cobertura em GPUs. **Fontes** só existem em cópia de 14/10/2026. Placas-mãe, RAM e quase todos os CPUs ficaram sem preço.
  - **KaBuM:** é a fonte mais completa. Mesmo assim, RAM, SSD e gabinetes vieram de cópias armazenadas de 01–05/12, e vários anúncios estavam esgotados.
  - Os preços de dez/2026 estão inflados (RAM e NAND) e mudam rápido. **Reverifique antes de publicar.**
- **Produtos e specs**
  - Sem preço: Ryzen 5 5600, Core Ultra 9 285K e Intel Arc B580.
  - Os TDPs de CPU que circulam por aí não foram checados em fonte. Por isso o seed deixa `tdpW: null`.
  - TGP e comprimento só foram confirmados para a MSI RTX 5070 Ti Ventus 3X (300 W, 303 mm, fonte de 750 W) e para a RX 9060 XT Gaming OC (TBP 160 W).
  - O PIX do Montech AIR 903 e do Corsair 3500X RS-R foi **deduzido** do parcelado; por isso fica `null` no seed.
- **Comandos inferidos (não aparecem literalmente nas fontes)**
  - `/plugin install frontend-design@claude-plugins-official` segue o padrão documentado, mas não aparece literalmente na página do plugin.
  - A estrutura JSON do hook `TaskCompleted` foi inferida do exemplo de `PostToolUse`.
  - Agentes e skills criados no meio da sessão podem exigir reiniciar o `claude`. Por isso existe o checkpoint de reinício.
- **Não pesquisado**
  - Lenis, SvelteKit, Motion e a versão atual do Three.js.
  - O suporte a cascade layers, OKLCH e container queries.
  - Os números de FPS de filtros SVG em backdrop.
  - Um modelo 3D de GPU genérico, gratuito e comercial já verificado. Por isso o plano B é um modelo procedural.
- **Recurso experimental:** agent teams continuam **experimentais**, sem `/resume` de teammates in-process e com um time por sessão. Os orçamentos de JS e assets são metas estimadas, não números oficiais.
