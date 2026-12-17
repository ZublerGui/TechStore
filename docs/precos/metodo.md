# Método de precificação TechStore (desde 17/12/2026)

Pedido do dono (17/12/2026): "Revise todos os produtos [...] o valor médio deles pelo que eles entregam, Ryzen 5 5600 não
pode ser mais caro que um Ryzen 5 7600X [...] ignore todos os itens da KaBuM e Pichau etc, crie seus próprios valores [...]
Se uma placa de vídeo possui 3 marcas, não utilize marcas, e sim produtos. Fan e water cooler terão poucas opções."

Substitui a regra anterior (preço lido em KaBuM/Terabyte/Pichau, com loja, URL e data). O relatório antigo de
reverificação em lojas fica em `2026-12.md` só como histórico.

## Regra
1. Cada produto tem um **índice de desempenho** dentro da sua categoria.
2. A **fórmula da categoria** transforma o índice em preço base.
3. **Ajuste**: processadores AM5 e LGA1851 levam +4% (plataforma nova).
4. **Arredondamento** para R$ x9,90.
5. **Trava de ordem**: percorrendo do maior índice para o menor, cada produto fica pelo menos R$ 10 abaixo do mais
   barato de índice maior. Resultado: produto mais fraco nunca custa igual ou mais que um mais forte da mesma categoria.
6. O preço exibido é à vista no PIX. Cartão: PIX ÷ 0,9 (o PIX tem 10% de desconto), em 10× sem juros.

Código: `src/lib/catalog/precificacao.ts`. Gerador: `scripts/gerar-catalogo.ts`. Tabela completa: `tabela.md`.
Conferência: `npm run validate:catalog` e `src/lib/catalog/precificacao.test.ts`.

## Índice e fórmula por categoria

| Categoria | Índice | Referência | Preço |
|---|---|---|---|
| Processadores | calculado: 60% jogos (boost × IPC × cache L3, X3D ×1,25 × núcleos até 8) + 40% multitarefa (núcleos P × 1,25 com SMT + núcleos E × peso, × boost × IPC, expoente 0,7); +2 vídeo integrado básico, +6 Radeon Vega/7x0M | Ryzen 5 5600 = 100 | R$ 699,90 × 2^((I − 100) ÷ 45) · +4% AM5/LGA1851 |
| Placas-mãe | calculado: pontos do chipset + 8 ATX (10 ITX) + 10 Wi-Fi | B650 mATX sem Wi-Fi = 75 | R$ 899,90 × 2^((I − 75) ÷ 45) |
| Memória RAM | calculado: 100 × GB/16 × √(MT/s ÷ 3200) × (10 ns ÷ latência)^0,3 × 1,15 em kit dual channel | 16 GB DDR4 3200 CL16 = 100 | R$ 49,90 + R$ 3,00 × I |
| Placas de vídeo | atribuído por modelo de GPU: jogos 1440p sem upscaling, +3/+4 para a versão de VRAM maior | RTX 4060 = 100 | R$ 1.899,90 × 2^((I − 100) ÷ 92) |
| Armazenamento | calculado: 100 × TB × (0,6 + 0,4 × leitura ÷ 7000), leitura até 14.000 MB/s | 1 TB a 7.000 MB/s = 100 | R$ 99,90 + R$ 4,00 × I |
| Fontes | calculado: W/10 × eficiência (Bronze 1,00, Gold 1,10, Platinum 1,18, Titanium 1,25) × modular (full 1,06, semi 1,03) × 1,03 com 12V-2x6 | 1000 W Bronze = 100 | R$ 49,90 + R$ 6,50 × I |
| Coolers | atribuído: capacidade térmica estimada em W | 200 W = 200 | R$ 299,90 × 2^((I − 200) ÷ 70) |
| Gabinetes | calculado: 60 + 12 por fan incluso, +20 Full Tower, −10 só mATX | Mid-Tower sem fans = 60 | R$ 99,90 + R$ 4,00 × I |

IPC relativo por arquitetura (Zen 3 = 1,00): Zen 2 0,85 · Alder Lake 1,07 · Raptor Lake 1,10 · Zen 4 1,12 ·
Arrow Lake 1,15 (×0,93 em jogos pela latência de memória) · Zen 5 1,18. Peso do núcleo de eficiência: Gracemont 0,55,
Skymont 0,75, Zen 4c 0,85.

## Limites conhecidos
- Índices de GPU e cooler são estimativas da TechStore (não vêm de benchmark próprio). O da **Radeon RX 9050** é o menos
  confiável: specs oficiais não confirmadas (TGP e fonte recomendada `null`) e índice provisório 90.
- Fonte recomendada `null` (RX 6600, RX 7900 GRE, RX 9060 XT, Arc): a compatibilidade usa (TDP + TGP) × 1,3.
- Comprimento de GPU fica `null` (varia por fabricante da placa).
