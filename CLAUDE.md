# TechStore — loja de peças de PC "datasheet industrial noturno"

Briefing completo: `docs/briefing.md` (as referências "seção N" apontam para ele). Plano, tarefas e donos: `PLAN.md`.

## Regras inegociáveis (seção 1)
- **Só 8 categorias, nesta ordem:** processadores, placas-mãe, memória RAM, placas de vídeo, armazenamento, fontes, coolers, gabinetes. Sem notebooks, monitores ou periféricos.
- **pt-BR** em todo texto. Preço via `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })` (use `formatBRL`). Data **DD/MM/AAAA** (use `formatData`).
- **Preço nunca é inventado.** Todo preço exibido tem loja, URL e data. Sem verificação → `null` → "preço não encontrado".
  Exceção (decisão do usuário, 09/12/2026): RAM sem preço em nenhuma loja pode ter `origem: 'estimativa'` (base e página em `docs/precos/`), sempre exibida como "preço estimado · não confirmado na loja".
- **"Inspirado em RTX", nunca a marca.** Sem logos/wordmarks NVIDIA/GeForce/RTX; sem "RTX" no nome ou logo da loja. "RTX 5070" só como dado de produto. Não imitar KaBuM/Terabyte/Pichau (logo, cor, layout): só o nome em texto + link para o produto.
- **Fotos de produto:** não temos licença. Produto usa o blueprint SVG original da categoria (`public/art/`).
- Desempenho e acessibilidade são critérios de aceite.

## Stack (seção 3)
Astro 7 (estático, ilhas) · TypeScript estrito · Zod via `astro/zod` · collections em `src/content.config.ts` com loader `file()` · ilhas em TS puro (custom elements / `<script>`), **sem framework de UI** · CSS à mão em `@layer reset, tokens, base, layout, components, utilities` com nesting, `@property`, OKLCH com fallback hex, container queries · GSAP 3.15 (ScrollTrigger, SplitText) · CSS scroll-driven sempre em `@supports (animation-timeline: view())` · Three.js 0.187 (WebGPU → WebGL2), `import()` só depois do LCP · Playwright · testes unitários com `node --test` (arquivos `*.test.ts`, Node roda TS nativo: use `import type` e extensão `.ts` nos imports relativos; sem `enum`). Sem Tailwind, sem Lenis.

**CSP está ligado** (`security.csp`): **proibido atributo `style="…"` no HTML** e `setAttribute('style')`. Use classes, `<style>` do componente ou `el.style.prop = …` / `el.style.setProperty()` via JS (permitido). Sem scripts/estilos externos de CDN.

## Visual (seção 4)
- Tokens só em `src/styles/tokens.css`. **Nenhuma cor fora dos tokens.**
- 60% grafite `--bg-*` · 30% verde como luz (tintas, hairlines, numeração, linhas de blueprint; `--green` saturado só em palavras-chave, CTA primário, ativo, aro de vidro) · 10% roxo: **uma coisa por viewport**.
- Botão verde = texto **preto**. Nunca branco no verde. Botão roxo = `--purple-cta` com texto branco. Texto roxo = `--purple-hi`. `--purple` só preenchimento/glow.
- Borda de controle ≥ 3:1: `--text-muted` ou `--green-lo`, **nunca `--line`**. Foco: `--green-hi` ou `--purple-hi`, sempre visível.
- Fontes: **Anybody** (display e texto; eixos wght 100–900, wdth 50–150) via `--font-display`; **Martian Mono** (specs, preços, legendas) via `--font-mono`. `tabular-nums` em preços/specs. Escala fluida com `clamp()`.
- **Anti-template:** grid editorial assimétrico (14 colunas), números de capítulo gigantes, legendas mono, elementos que sangram. **Proibido:** hero com 3 cards, carrossel de depoimentos, gradiente roxo→azul, blobs genéricos, Inter/Roboto/Arial/system-ui como display. Profundidade = camadas + grain + luz, não sombra genérica. Hover desloca 1–2 px com brilho na borda.

## Limites (seções 5 e 7)
- Vidro = camadas (amostragem estendida + tinta escura + borda de espessura + aro `@property` + grain + refração). Liquid glass só com `html.liquid-ok` (Chromium). ≤ 2–3 painéis com `backdrop-filter` por viewport no mobile; nunca em elemento que se move a cada frame.
- **Um único canvas 3D** (home), `aria-hidden` + alternativa em texto, render sob demanda, pausa fora da tela e em `document.hidden`, DPR ≤ 1,5 mobile / 2 desktop. Shader ≤ 30 fps.
- **3D e animação para todos** (pedido do dono, 16/12/2026): celular, tablet e desktop animam e recebem o 3D (toque: DPR ≤ 1,5, GSAP só após o LCP e three só após o 1º scroll; palco estreito com marcadores numerados). Fallback estático (poster AVIF + legenda, vista explodida abrindo em CSS scroll-driven, sem pin/scrub) só com `prefers-reduced-motion: reduce`, `deviceMemory <= 2`, `hardwareConcurrency <= 2` (só onde há `deviceMemory`; o Safari limita núcleos), sem WebGL2 com GPU de verdade (SwiftShader/llvmpipe = sem GPU), falha da stage ou FPS < ~14 depois de 3 quedas de DPR. A largura da tela não rebaixa mais o modo.
- Metas: LCP ≤ 2,5 s · INP ≤ 200 ms · CLS ≤ 0,1 · Lighthouse mobile ≥ 90 · JS ≤ 100 KB gzip por rota de loja · home ≤ 150 KB antes do 3D · sequência ≤ 8–12 MB desktop (metade no mobile). Animar só `transform`/`opacity`; `will-change` só durante a animação. Imagens AVIF+WebP com `width`/`height`.

## Dados (seção 8)
- Contrato: `src/lib/catalog/types.ts` (mudanças passam pelo lead).
- `menorPreco` só considera `disponibilidade === 'disponivel'` e `precoPix !== null`.
- Mostrar "Menor preço no PIX: <loja>", "preço consultado em DD/MM/AAAA" e a origem ("via meupc.net"). Mais de 7 dias → selo "pode estar desatualizado".
- `validate:catalog` falha com preço sem `url`, sem `verificadoEm`, produto sem exatamente as 3 lojas ou specs fora do schema.
- Reverificação: página da loja → meupc.net para Pichau (`origem: 'agregador-meupc'`) → Terabyte `?p=`. Ignorar "R$ 000,00". **Respeitar robots.txt e termos; nunca contornar bloqueio/CAPTCHA/anti-bot.** Specs (TDP/TGP/comprimento) só de página oficial, com URL em `fontesSpecs`; sem fonte → `null`.
- Compatibilidade com dado `null` → "não foi possível checar", **nunca** "compatível".

## Pastas e donos
| Caminho | Dono |
|---|---|
| `package.json`, `astro.config.ts`, `tsconfig.json`, `CLAUDE.md`, `PLAN.md`, `README.md`, `.claude/**`, `.mcp.json`, `docs/briefing.md` | lead |
| `src/styles/**`, `src/components/ui/**`, `src/layouts/**`, `src/pages/styleguide.astro`, `public/art/**` | design |
| `src/components/story/**`, `src/scripts/motion/**`, `src/three/**`, `public/models/**`, `public/sequences/**`, `public/posters/**`, `src/pages/index.astro`, `docs/assets.md` | motion |
| `src/content.config.ts`, `src/content/**`, `src/lib/catalog/**` (exceto `types.ts`), `src/lib/compat/**`, `scripts/**`, `src/pages/sobre-os-precos.astro`, `docs/precos/**` | catalogo |
| `src/pages/[categoria]/**`, `src/pages/produto/**`, `src/pages/carrinho.astro`, `src/pages/busca.astro`, `src/pages/busca-indice.json.ts`, `src/pages/404.astro`, `src/components/shop/**`, `src/islands/**`, `src/lib/cart/**` | loja |
| `tests/**`, `playwright.config.ts`, `docs/qa/**` | qa |

Importar código de outro dono (só leitura) é permitido. Para mudar algo fora das suas pastas, mande mensagem ao dono.

## Time
- **Teammates não usam git.** Commits só do lead, nos marcos.
- **Dependências novas são pedidas ao lead** (ele edita `package.json`/`astro.config.ts`).
- O hook de conclusão de tarefa roda `check` + `validate:catalog`; se falhar por arquivo de outro dono, avise o dono e o lead em vez de editar.
- Não rode `npm run build` em paralelo com outro teammate sem avisar (disputa por `dist/`).

## Comandos
`npm run dev` (dev server em background; `npm run dev:stop` para parar, `dev:fg` em primeiro plano) · `npm run check` · `npm run build` · `npm run validate:catalog` · `npm run test:unit` · `npm run test:e2e`
