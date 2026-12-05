# TechStore

Comparador de preços de peças de PC (processadores, placas-mãe, memória RAM, placas de vídeo, armazenamento, fontes, coolers e gabinetes) com visual "datasheet industrial noturno". Os preços são **dados curados**: cada valor exibido tem loja, link e data da consulta. Não temos vínculo com as lojas e não existe checkout.

> Este README é provisório (Fase 1). A versão final explica também como atualizar preços e publicar.

## Requisitos
- Node **22.23.4 ou mais** (testado com 26.13.1)
- `npm ci`
- Para os testes e2e: `npx playwright install chromium firefox webkit`

## Comandos
| Comando | O que faz |
|---|---|
| `npm run dev` | dev server em background (`npm run dev:stop` para parar; `npm run dev:fg` em primeiro plano) |
| `npm run check` | checagem de tipos (`astro check`) |
| `npm run build` | build estático em `dist/` |
| `npm run validate:catalog` | valida o catálogo (preço sem URL/data, lojas faltando, specs fora do schema) |
| `npm run test:unit` | testes unitários (`node --test`) |
| `npm run test:e2e` | testes Playwright (Chromium, Firefox, WebKit) |

## Documentação
- `docs/briefing.md`: briefing completo do projeto
- `PLAN.md`: plano, tarefas e donos
- `CLAUDE.md`: regras para os agentes
