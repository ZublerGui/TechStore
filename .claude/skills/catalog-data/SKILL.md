---
name: catalog-data
description: Contrato do catálogo, regras de preço (nunca inventar), fluxo de reverificação KaBuM/Terabyte/Pichau via navegador e formato de datas. Use ao editar dados de produtos, preços, specs ou validação.
---
# Catálogo e preços (seção 8 do briefing)

**Contrato:** `src/lib/catalog/types.ts` (do lead; peça mudanças). `Produto.precos` tem **sempre 3 entradas**, uma por loja (KaBuM, Terabyte, Pichau).

## Nunca inventar
- Preço não lido → `precoPix: null`, `disponibilidade: 'nao-encontrado'`. **Nunca estime**, nem a partir do parcelado (ex.: Montech AIR 903 e Corsair 3500X ficam `null` com `observacao`).
- Spec (TDP, TGP, comprimento, fonte recomendada) só de página **oficial** (AMD, Intel, fabricante) com URL em `fontesSpecs`. Sem fonte → `null`.
- Anomalias reais (14600KF < 14400F, 245K < 245KF) ficam como observado.

## Campos de cada preço com valor
`url` (página onde foi lido) · `verificadoEm` `'AAAA-MM-DD'` · `origem`: `'loja-navegador'` (lido agora na loja), `'loja-cache'` (cópia armazenada; usar a data da cópia), `'agregador-meupc'` · `parcelado` se visível · `vendedor`/`observacao` quando houver.

## validate:catalog falha se
preço com valor sem `url` · sem `verificadoEm` · produto sem exatamente as 3 lojas · specs fora do schema.

## Fluxo de reverificação (Playwright MCP), prioridade Pichau e Terabyte
1. Página do produto na loja.
2. **Terabyte:** URLs com `?p=` costumam abrir; IDs sem slug precisam ser confirmados. Ignore o placeholder "R$ 000,00".
3. **Pichau** bloqueia leitura automática → use `meupc.net/peca/...` e marque `origem: 'agregador-meupc'`.
4. Parcelamento: KaBuM 10x (PIX ~10% abaixo do total); Terabyte 12x (PIX 15% de desconto); Pichau via meupc 12x.
5. **Respeite robots.txt e termos. Nunca contorne bloqueio, CAPTCHA ou anti-bot. Sem scraper em produção.** Bloqueou → fica `null`, registre a tentativa.
6. Registre tudo em `docs/precos/AAAA-MM.md` (produto, loja, antes → depois, URL, data).

## Exibição
- "Menor preço no PIX: <loja>" — `menorPreco` só usa `disponibilidade === 'disponivel'` e `precoPix !== null`.
- "preço consultado em DD/MM/AAAA" + origem ("via meupc.net"). Mais de 7 dias → selo "pode estar desatualizado".
- `formatBRL` = `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`; `formatData` = DD/MM/AAAA.
