# TechStore

Loja de peças de PC com visual "datasheet industrial noturno". São só 8 categorias: processadores, placas-mãe, memória RAM, placas de vídeo, armazenamento, fontes, coolers e gabinetes. Os preços são **próprios**: cada peça tem um índice de desempenho e o preço segue esse índice, pela fórmula publicada da categoria (no PIX ou em 10× sem juros).

O site é estático (Astro) e ainda não tem checkout. O carrinho fica no navegador (`localStorage`) como orçamento. As imagens de produto são desenhos técnicos originais (`public/art/`), não fotos.

## No ar
- **GitHub Pages** (sempre no ar): https://zublergui.github.io/TechStore/
- **Servidor no meu PC** (no ar enquanto o PC estiver ligado): https://desktop-f8e0jtl.tailf03bb0.ts.net/

## Destaques técnicos
- **Astro 7 estático com ilhas em TypeScript puro** (custom elements, sem framework de UI): 4,7–7,5 KB de JS gzip por rota de loja.
- **Scroll story** com GSAP ScrollTrigger e CSS scroll-driven, um único canvas **Three.js** (WebGL2) carregado só depois do LCP, e fallback estático para celular, aparelho fraco e `prefers-reduced-motion`.
- **Design system próprio**: tokens OKLCH com fallback hex, `@layer`, container queries e vidro em camadas (liquid glass só no Chromium).
- **Preço coerente com desempenho**: índice por produto e fórmula por categoria, com teste garantindo que mais fraco nunca custa mais; catálogo validado por schema Zod (`validate:catalog`); compatibilidade com dado ausente diz "não foi possível checar".
- **Qualidade medida**: Lighthouse mobile 99–100, CLS ≤ 0,02, CSP ligado, testes unitários (`node --test`) e e2e (Playwright) em Chromium, Firefox e WebKit.

## Requisitos
- Node **22.23.4 ou mais** (testado com 26.13.1)
- `npm ci`
- Para os testes e2e: `npx playwright install chromium firefox webkit`

## Rodar localmente
```sh
npm ci
npm run dev        # dev server em background em http://localhost:4321
npm run dev:stop   # para o dev server (npm run dev:fg roda em primeiro plano)
```

Rotas principais:
- `/`: home com a scroll story e o 3D. No celular, em aparelho fraco ou com `prefers-reduced-motion`, aparece o poster estático.
- `/processadores`, `/placas-mae`, `/memoria-ram`, `/placas-de-video`, `/armazenamento`, `/fontes`, `/coolers`, `/gabinetes`
- `/produto/<slug>`
- `/carrinho`
- `/busca`
- `/sobre-os-precos`
- `/styleguide`: design system, sem indexação.

Na home, `?motion=lite` e `?motion=completo` forçam o modo de animação e `?fps` liga o medidor de quadros (registra no console).

## Comandos
| Comando | O que faz |
|---|---|
| `npm run check` | checagem de tipos (`astro check`) |
| `npm run build` | build estático em `dist/` |
| `npm run preview` | serve o `dist/` para conferir o build |
| `npm run publicar:local` | builda e publica o site no servidor do PC (`%LOCALAPPDATA%\TechStore\site`) |
| `npm run servir` | roda o servidor estático em primeiro plano (`PORTA`, padrão 8080) |
| `npm run gerar:catalogo` | gera os JSON do catálogo e `docs/precos/tabela.md` a partir de `scripts/gerar-catalogo.ts` |
| `npm run validate:catalog` | valida o catálogo: specs fora do schema, fonte de loja, spec de energia ou dimensão sem fonte oficial, índice ou preço fora da fórmula, produto mais fraco custando mais. É estrito por padrão; `-- --permissivo` só avisa das dimensões. |
| `npm run test:unit` | testes unitários (`node --test`): preço, consultas, compatibilidade, carrinho, motion |
| `npm run test:e2e` | Playwright no Chromium, Firefox e WebKit (rode `npm run build` antes) |
| `npm run qa:budget` | JS/CSS/HTML gzip por rota e peso dos assets, gravado em `docs/qa/budget.md` |
| `npm run qa:lh -- /rota …` | Lighthouse mobile, gravado em `docs/qa/lighthouse.md` |
| `npm run build:assets` | regenera o modelo 3D (`public/models/gpu.glb`), os quadros da montagem e os posters |

## Como os preços são definidos
A TechStore tem **preço próprio** (decisão do dono, 17/12/2026): nenhum preço vem de outra loja. Cada produto tem um
**índice de desempenho** na sua categoria, e a fórmula da categoria transforma o índice em preço. Produto mais fraco
nunca custa igual ou mais que um mais forte da mesma categoria. Método completo: `docs/precos/metodo.md`; tabela atual:
`docs/precos/tabela.md`; código: `src/lib/catalog/precificacao.ts`.

Os dados ficam em `src/content/produtos/<categoria>.json`, **gerados** por `scripts/gerar-catalogo.ts`. Para mudar o catálogo:

1. Edite a tabela da categoria em `scripts/gerar-catalogo.ts` (novo produto, spec, índice atribuído de GPU/cooler) ou a
   fórmula em `src/lib/catalog/precificacao.ts`. Nunca edite preço ou índice direto no JSON.
2. Specs de energia e dimensão (TDP, TGP, fonte recomendada, comprimento, alturas, folgas) só com a URL da página oficial
   do fabricante em `fontesSpecs`. Sem fonte, `null`, e a compatibilidade mostra "não foi possível checar".
3. `npm run gerar:catalogo` (regrava os JSON e `docs/precos/tabela.md`), depois `npm run validate:catalog` e `npm run test:unit`.

## Como publicar
O build é 100% estático. O site é publicado de duas formas.

### GitHub Pages (automático)
Cada push na `main` roda `.github/workflows/pages.yml`: `validate:catalog`, `test:unit` e o build com `BASE_PATH=/TechStore` (o Pages serve o site numa subpasta). Os caminhos internos passam por `url()` (`src/lib/url.ts`), que aplica o `base` do Astro. Por isso, **nunca escreva `href="/..."` fixo**: use `url('/...')`.

### Servidor no PC (Tailscale Funnel)
- `npm run publicar:local`: builda na raiz e copia o `dist/` para `%LOCALAPPDATA%\TechStore\site`, trocando de uma vez. O site no ar não quebra durante um build de desenvolvimento.
- `scripts/servidor.ts`: servidor estático sem dependências (Brotli/gzip, cache imutável em `/_astro`, cabeçalhos de segurança, 404 próprio), em `127.0.0.1:8080`.
- `scripts/servico-windows.ps1` (como administrador): registra a tarefa **TechStore** no Agendador do Windows. Ela sobe no boot, antes do login, sem janela, e reinicia se cair. `-Remover` desfaz. Log em `%LOCALAPPDATA%\TechStore\servidor.log`.
- `tailscale funnel --bg 8080`: expõe a porta com HTTPS em `https://<máquina>.<tailnet>.ts.net/`. A configuração fica salva no serviço do Tailscale, que também sobe com o Windows. `tailscale funnel status` mostra o estado e `tailscale funnel --https=443 off` desliga.

Para atualizar o site do PC depois de uma mudança, rode `npm run publicar:local`. A tarefa não precisa reiniciar.

### Checklist antes de publicar
`npm ci && npm run check && npm run validate:catalog && npm run test:unit && npm run build && npm run test:e2e`

O CSP é gerado pelo Astro como `<meta>` em cada página (`security.csp` no `astro.config.ts`). O `script-src` inclui `'wasm-unsafe-eval'`, porque o decoder do modelo 3D usa WebAssembly. Se a hospedagem enviar o próprio cabeçalho `Content-Security-Policy`, ele não pode ser mais restrito que o `<meta>`, ou o 3D cai para o poster. O `scripts/servidor.ts` só envia `frame-ancestors 'none'`. Não há scripts nem estilos de CDN externa.

## Documentação
- `docs/briefing.md`: briefing completo (as regras do projeto).
- `PLAN.md`: plano, tarefas, donos e o registro de decisões.
- `CLAUDE.md`: regras para os agentes.
- `docs/precos/metodo.md` e `docs/precos/tabela.md`: método de precificação própria e tabela atual.
- `docs/precos/2026-12.md`: histórico da antiga reverificação em lojas (substituída em 17/12/2026).
- `docs/qa/`: relatórios de QA, orçamento, Lighthouse e screenshots por marco.
- `docs/assets.md`: créditos e licenças dos assets (modelo 3D procedural, fontes OFL).
