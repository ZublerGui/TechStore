---
name: design-tokens-rtx
description: Tokens de cor 60/30/10, regras de contraste WCAG e uso do verde/roxo do tema escuro inspirado em RTX. Use ao escrever qualquer CSS, componente ou SVG com cor.
---
# Tokens 60/30/10

**Regra:** proibido usar cor fora de `src/styles/tokens.css`. Componentes usam `var(--…)`; tintas via `color-mix(in oklch, var(--green) N%, var(--bg-0))`.

| Token | Hex | Uso |
|---|---|---|
| `--bg-0`…`--bg-4` | #050607 #0A0C0E #111417 #181C20 #22272C | página, seções, cards, elevado, hover/inputs (60%) |
| `--line` | #2E343A | hairline **decorativa** (1,2–1,7:1) |
| `--text` | #E8ECEF | texto (17,68:1) |
| `--text-muted` | #9AA3AB | texto secundário (5,88:1 em bg-4) e borda de controle |
| `--green` | #76B900 | verde principal (8,71:1 no preto) |
| `--green-hi` | #8FD400 | hover, glow, foco |
| `--green-lo` | #5A8F00 | pressionado; texto só grande sobre bg-4 |
| `--green-deep` | #1F3300 | superfície tingida |
| `--purple` | #8B5CF6 | **só preenchimento/glow** (falha como texto) |
| `--purple-hi` | #A78BFA | texto roxo (6,79:1 em bg-2) |
| `--purple-cta` / `-deep` | #7C3AED / #6D28D9 | botão roxo com texto branco (5,70 / 7,10:1) |
| `--purple-deep` | #2E1065 | base de glow |

## Contraste
- Botão verde → texto **preto** (`--on-green`). **Nunca branco no verde** (2,41:1).
- Branco sobre `#8B5CF6` reprova (4,23:1) → use `--purple-cta`.
- Borda de input/controle ≥ 3:1 → `--text-muted` ou `--green-lo`, **nunca `--line`**.
- Foco: anel `--green-hi` ou `--purple-hi`, nunca removido. Texto ≥ 4,5:1.

## 60/30/10
- **60%** grafites `--bg-*` (matiz frio).
- **30% verde como luz**, não bloco chapado: superfícies tingidas, hairlines, ícones, numeração, gráficos de specs, linhas de blueprint. `--green` saturado só em palavra-chave de título, CTA primário, estado ativo, aro de vidro.
- **10% roxo = uma coisa por viewport**: CTA especial, badge "menor preço", hotspot do aro ou bloom do clímax.
- Gradiente verde→roxo só em bordas, `linear-gradient(in oklch, …)`. **Proibido roxo→azul.**
