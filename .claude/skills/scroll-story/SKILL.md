---
name: scroll-story
description: Capítulos da scroll story da home (GSAP ScrollTrigger/SplitText, Three.js explosão, image sequence, parallax CSS scroll-driven), padrão gsap.matchMedia, fallbacks e licenças de assets 3D. Use ao trabalhar em src/components/story, src/scripts/motion, src/three ou index.astro.
---
# Scroll story (seção 6 do briefing)

## Padrão central — um único gsap.matchMedia()
```ts
const mm = gsap.matchMedia();
mm.add({ isDesktop: '(min-width: 800px)', isMobile: '(max-width: 799px)',
         reduceMotion: '(prefers-reduced-motion: reduce)' }, (ctx) => {
  const { isDesktop, reduceMotion } = ctx.conditions!;
  if (reduceMotion) { /* gsap.set no estado final; sem pin, sem scrub */ return; }
  /* pins/scrubs aqui; retorne cleanup se preciso */
});
```

## Capítulos
| # | Conteúdo | Técnica |
|---|---|---|
| 00 Abertura | SplitText no título; **poster AVIF da GPU = LCP**; vidro em shader só depois do LCP | GSAP + imagem; 3D lazy |
| 01 Explosão | GPU fixada (`pin: true, scrub: 1`); partes nomeadas se afastam no vetor (centro da peça − centro do modelo, normalizado), leve rotação, dolly; etiquetas DOM em vidro via `Vector3.project()` + `style.transform`; bloom roxo no clímax | Three.js glTF |
| 02 Montagem | 60–120 frames AVIF/WebP ~1280 px (metade no mobile) em canvas; helper `imageSequence` (`start: 0, end: 'max', scrub: true`); **preloader próprio** com progresso | Canvas + ScrollTrigger |
| 03 Camadas | Blueprints SVG em 3 camadas de parallax, linhas com `stroke-dashoffset`, barra de progresso de leitura | CSS `animation-timeline` em `@supports (animation-timeline: view())`, sem JS |
| 04 Categorias | 8 categorias como capítulos de datasheet com faixa de preço real (menor/maior PIX) | CSS + `src/lib/catalog` |
| 05 Menor preço | Comparação KaBuM × Terabyte × Pichau de um produto, com data | `PriceCompare` de `src/components/shop` |

## Fallbacks (poster AVIF, fades simples)
Só com reduced-motion, `navigator.deviceMemory <= 2`, `hardwareConcurrency <= 2` (só com `deviceMemory` informado), sem WebGL2 com GPU (software = sem GPU), falha da stage ou FPS muito baixo. **Celular e tablet animam e recebem o 3D** (16/12/2026); a largura não rebaixa. Canvas com `aria-hidden="true"` + alternativa em texto. **Um único canvas 3D.**

## Runtime
Three via `import()` após LCP/viewport; `setAnimationLoop(null)` fora da tela e em `document.hidden`; DPR ≤ 1,5 mobile / 2 desktop (×0,8 se FPS cair); instancing; só `transform`/`opacity`; `will-change` só durante a animação.

## Assets e licenças
Padrão: **GPU procedural** (caixas, cilindros, aletas com `InstancedMesh`, partes nomeadas). `gltfpack -i gpu.gltf -o gpu.glb -cc -tc -kn`; `loader.setMeshoptDecoder(MeshoptDecoder)`; ≤ 2–3 MB, ≤ 50–100 mil triângulos, KTX2 ≤ 1024². Poly Haven = CC0. Sketchfab: CC BY exige crédito, **NC/ND/editorial proibidos**. Nada com logo NVIDIA/GeForce/RTX ou de fabricante. Tudo registrado em `docs/assets.md`.
