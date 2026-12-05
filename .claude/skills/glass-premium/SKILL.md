---
name: glass-premium
description: Receita do vidro customizado em camadas (amostragem estendida, tinta escura, borda de espessura, aro @property, grain, refração, liquid glass só Chromium, shader). Use ao criar ou alterar Glass.astro, nav ou qualquer painel translúcido.
---
# Vidro premium — 8 camadas (seção 5 do briefing)
1. **Amostragem estendida:** filho `position:absolute; inset:0; height:200%; pointer-events:none` com `-webkit-backdrop-filter` + `backdrop-filter: blur(16px) saturate(180%)`, recortado por `mask-image: linear-gradient(to bottom, black 50%, transparent 50%)`. Cantos arredondados: máscara SVG inline. Não confie em `overflow:hidden`.
2. **Tinta escura:** `background: oklch(18% 0.01 248 / .55)`.
3. **Borda de espessura:** elemento abaixo do painel, `backdrop-filter: blur(8px) brightness(1.2)`, `background: hsl(0 0% 100% / .1)`, máscara `linear-gradient(to bottom, black var(--thickness), transparent var(--thickness))`, `--thickness: 4px`.
4. **Aro especular** (anima só em hover/foco ou card em destaque):
```css
@property --rim { syntax: '<angle>'; inherits: false; initial-value: 0deg; }
.glass::before { content:''; position:absolute; inset:0; border-radius:inherit; padding:1px;
  background: conic-gradient(from var(--rim), transparent 0 62%, var(--green) 74%, var(--purple) 80%, var(--green) 86%, transparent);
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude; }
.glass:is(:hover, :focus-within)::before { animation: rim 6s linear infinite; }
@keyframes rim { to { --rim: 360deg; } }
@media (prefers-reduced-motion: reduce) { .glass::before { animation: none; } }
```
5. **Grain** estático (feTurbulence renderizado uma vez → PNG/data URI), baixa opacidade, sem animação.
6. **Refração no conteúdo:** `feTurbulence fractalNoise numOctaves=3` → `feDisplacementMap in=SourceGraphic R/G`, região `x=-10% width=120%`, ID único por instância. Só títulos/badges.
7. **Liquid glass só Chromium:** `backdrop-filter: url(#filtro)` (baseFrequency 0.012, displacement, gaussian blur, overscan `inset:-20px`). Detecção: `CSS.supports('backdrop-filter','url(#x)')` **e** `navigator.userAgentData?.brands` com Chromium → `html.liquid-ok`. Demais navegadores: camadas 1–5.
8. **Shader:** um único elemento hero (Three/TSL, SDF caixa arredondada, taps de IOR, fresnel) ≤ 30 fps, pausa fora da tela. Dono: motion.

## Limites
- ≤ 2–3 painéis com backdrop-filter por viewport no mobile.
- Nunca backdrop-filter em elemento que se move a cada frame.
- backdrop-filter cria containing block (afeta filhos `position: fixed`).
- Firefox: sticky + ancestral com overflow e border-radius quebra o blur; `overscroll-behavior: none` contra flicker.
- Sobre arte estática, considere cópia pré-borrada (meça antes).
- CSP: sem `style=""` no HTML.
