---
name: catalog-data
description: Contrato do catálogo, precificação própria por índice de desempenho (fórmula por categoria, trava de ordem), gerador do catálogo, specs de fonte oficial e formato de datas. Use ao editar dados de produtos, preços, specs ou validação.
---
# Catálogo e preços (seção 8 do briefing, revisada em 17/12/2026)

**Decisão do dono (17/12/2026):** a TechStore tem **preço próprio**. Não consultamos, não copiamos e não citamos preço de
KaBuM, Terabyte, Pichau, meupc.net ou qualquer loja. O preço reflete o que o produto entrega: produto mais fraco
**nunca** custa igual ou mais que um mais forte da mesma categoria.

**Contrato:** `src/lib/catalog/types.ts`. Cada produto tem `indice` (desempenho na categoria) e
`preco: { pix, definidoEm }`. Não existe mais `precos[]`, loja, URL de preço, `verificadoEm`, `origem` nem disponibilidade.

## De onde vem o preço
1. **Índice** (`src/lib/catalog/precificacao.ts`):
   - calculado das specs em processadores, placas-mãe, memória, armazenamento, fontes e gabinetes (`indiceCalculado`);
   - atribuído na tabela de `scripts/gerar-catalogo.ts` em placas de vídeo (desempenho relativo 1440p, RTX 4060 = 100)
     e coolers (capacidade térmica estimada em W).
2. **Fórmula da categoria** (`REGRAS[categoria].forma`): exponencial `precoRef × 2^((índice − indiceRef) ÷ dobraACada)`
   (processadores, placas-mãe, GPUs, coolers) ou linear `fixo + porPonto × índice` (RAM, SSD, fontes, gabinetes).
3. **Ajuste:** processadores AM5/LGA1851 +4% (prêmio de plataforma nova). Vídeo integrado entra no índice (+2 básico, +6 Radeon Vega/7x0M).
4. **Arredondamento** para R$ x9,90.
5. **Trava de ordem** (`tabelaDePrecos`): do mais forte ao mais fraco, cada índice menor fica ≥ R$ 10 abaixo. O ajuste nunca inverte a ordem.

PIX é o preço exibido; cartão = PIX ÷ 0,9 em 10× sem juros (`parcelamento`).

## Como mudar o catálogo
- **Nunca edite preço ou índice no JSON à mão.** Mude a spec, o índice atribuído ou a fórmula e rode
  `node scripts/gerar-catalogo.ts` (gera `src/content/produtos/*.json` e `docs/precos/tabela.md`).
- Novo produto: acrescente a linha na tabela da categoria em `scripts/gerar-catalogo.ts`.
- Placa de vídeo é **um produto por modelo de GPU** (marca NVIDIA/AMD/Intel, ex. "GeForce RTX 4070"), nunca por fabricante da placa.
- Coolers: poucas opções (3 a 5 a ar e 3 a 5 water coolers), cobrindo básico/intermediário/premium.
- Mudou a fórmula ou um índice? Atualize `TABELA_DE_PRECOS` (data da tabela) e `docs/precos/metodo.md`.

## Specs
- TDP, TGP, fonte recomendada, comprimento e alturas só de página **oficial** do fabricante, com URL em `fontesSpecs`. Sem fonte → `null` ("não informado").
- URL de loja nunca entra em `fontesSpecs` (o schema rejeita os hosts de `HOSTS_LOJA`).
- Comprimento de GPU por modelo de chip fica `null` (varia por fabricante da placa) → compatibilidade com gabinete diz "não foi possível checar".

## validate:catalog falha se
schema inválido (specs, `preco.pix ≤ 0`, data fora de AAAA-MM-DD, campo desconhecido como `precos`) · fonte de loja em `fontesSpecs` ·
spec sensível sem fonte oficial · índice ≠ `indiceCalculado(specs)` · preço ≠ `tabelaDePrecos` · produto mais fraco custando igual ou mais que um mais forte.
`src/lib/catalog/precificacao.test.ts` cobre a ordem preço × índice em todas as categorias e os exemplos do dono
(Ryzen 5 5600 < Ryzen 5 7600X, RTX 4060 < RTX 4070).

## Exibição
- Preço: "À vista no PIX" + "ou R$ X em 10× de R$ Y sem juros"; data como "tabela TechStore de DD/MM/AAAA" (`fraseTabela`).
- Produto mostra índice, vizinhos de desempenho e a fórmula (`IndicePreco.astro`); `/sobre-os-precos` explica todas as categorias.
- `formatBRL` = `Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })`; `formatData` = DD/MM/AAAA.
- Sem "menor preço", sem nome de loja, sem selo "pode estar desatualizado".
