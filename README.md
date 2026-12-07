# TechStore

Comparador de preços de peças de PC com visual "datasheet industrial noturno". São só 8 categorias: processadores, placas-mãe, memória RAM, placas de vídeo, armazenamento, fontes, coolers e gabinetes. O site compara o **preço no PIX** de KaBuM, Terabyte e Pichau. Cada preço exibido mostra a loja, o link e a data da consulta. Sem preço verificado, a página mostra "preço não encontrado".

O site é estático (Astro) e não tem checkout. O carrinho fica no navegador (`localStorage`) e os botões levam o comprador às lojas. Não temos vínculo com as lojas. As imagens de produto são desenhos técnicos originais (`public/art/`), não fotos.

## No ar
- **GitHub Pages** (sempre no ar): https://zublergui.github.io/TechStore/
- **Servidor no meu PC** (no ar enquanto o PC estiver ligado): https://desktop-f8e0jtl.tailf03bb0.ts.net/

## Destaques técnicos
- **Astro 7 estático com ilhas em TypeScript puro** (custom elements, sem framework de UI): 4,7–7,5 KB de JS gzip por rota de loja.
- **Scroll story** com GSAP ScrollTrigger e CSS scroll-driven, um único canvas **Three.js** (WebGL2) carregado só depois do LCP, e fallback estático para celular, aparelho fraco e `prefers-reduced-motion`.
- **Design system próprio**: tokens OKLCH com fallback hex, `@layer`, container queries e vidro em camadas (liquid glass só no Chromium).
- **Dados honestos**: todo preço tem loja, link e data; o catálogo é validado por schema Zod (`validate:catalog`); compatibilidade com dado ausente diz "não foi possível checar".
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
| `npm run validate:catalog` | valida o catálogo: preço sem URL ou data, produto sem as 3 lojas, specs fora do schema, spec de energia ou dimensão sem fonte oficial. É estrito por padrão; `-- --permissivo` só avisa. |
| `npm run test:unit` | testes unitários (`node --test`): preço, consultas, compatibilidade, carrinho, motion |
| `npm run test:e2e` | Playwright no Chromium, Firefox e WebKit (rode `npm run build` antes) |
| `npm run qa:budget` | JS/CSS/HTML gzip por rota e peso dos assets, gravado em `docs/qa/budget.md` |
| `npm run qa:lh -- /rota …` | Lighthouse mobile, gravado em `docs/qa/lighthouse.md` |
| `npm run build:assets` | regenera o modelo 3D (`public/models/gpu.glb`), os quadros da montagem e os posters |

## Como atualizar os preços
Os dados ficam em `src/content/produtos/<categoria>.json`, um arquivo por categoria. O contrato está em `src/lib/catalog/types.ts`. Cada produto tem exatamente 3 entradas em `precos` (kabum, terabyte, pichau).

1. **Leia o preço na página do produto da loja.** O valor que vale é o rotulado como preço **à vista no PIX**. Para a Pichau, use a oferta "Pichau" do meupc.net e marque `origem: 'agregador-meupc'`. `scripts/ler-pagina.ts <url>` abre a página num Chromium isolado do Playwright, sem perfil e sem login, e devolve o texto. Ele não grava nada.
2. **Respeite o robots.txt e os termos de cada site.** Nunca contorne bloqueio, CAPTCHA ou anti-bot. Se a loja bloquear, o preço fica como estava (com a data antiga, e a página mostra o selo "pode estar desatualizado") ou vira `null`. Hoje a Terabyte responde com uma página de desafio à leitura automática.
3. **Atualize a entrada de preço:**
   - `precoPix` (número, ou `null` se não encontrado);
   - `url` da página lida;
   - `verificadoEm` (`AAAA-MM-DD`);
   - `origem`;
   - `disponibilidade` (`disponivel`, `esgotado`, `pre-venda` ou `nao-encontrado`).

   `observacao` é exibida ao comprador: use só texto curto em pt-BR. Notas de trabalho vão para o relatório.
4. **Nunca invente nem deduza um preço.** Valor incoerente com o produto, como provável produto ou capacidade errados, não entra.
5. **Specs de energia e dimensão** (TDP, TGP, comprimento, fonte recomendada, altura de cooler, folgas do gabinete) só entram com a URL da página oficial do fabricante em `fontesSpecs`. Sem fonte, o valor é `null` e a compatibilidade mostra "não foi possível checar".
6. **Rode `npm run validate:catalog` e `npm run test:unit`** e registre as mudanças (antes → depois, URL, data) num relatório em `docs/precos/AAAA-MM.md`. Veja `docs/precos/2026-12.md`.

Na tela, o menor preço considera só ofertas com `disponibilidade: 'disponivel'` e `precoPix` preenchido. Preço consultado há mais de 7 dias ganha o selo "pode estar desatualizado".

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
- `docs/precos/2026-12.md`: reverificação de preços e specs de dezembro/2026.
- `docs/qa/`: relatórios de QA, orçamento, Lighthouse e screenshots por marco.
- `docs/assets.md`: créditos e licenças dos assets (modelo 3D procedural, fontes OFL).
