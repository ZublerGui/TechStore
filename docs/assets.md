# Assets 3D, sequência e posters — créditos e licenças

Dono: `motion`. Atualizado em 05/12/2026.

## Resumo

**Todos os assets visuais da home são originais**, gerados por código deste repositório. Não há modelo, textura, HDRI, foto ou fonte de terceiros nos assets do motion.

| Asset | Origem | Licença |
|---|---|---|
| `public/models/gpu.glb` | GPU genérica **procedural** (`src/three/gpu-model.ts`): caixas, extrusões, tubos e aletas com `InstancedMesh`. Sem logos, sem marca, sem a forma de um produto real. | Original do projeto |
| `public/posters/*.avif|webp` | Renderizados do mesmo modelo procedural (`src/three/tools/pagina-render.ts`). | Original do projeto |
| `public/sequences/montagem/**` | Gabinete procedural (`src/three/montagem-cena.ts`) montado com a mesma GPU, renderizado quadro a quadro. | Original do projeto |
| Ambiente/iluminação | `RoomEnvironment` do three.js (gerado em runtime, nenhum arquivo baixado) + luzes direcionais. | three.js, MIT |
| Blueprints do capítulo 03 | `public/art/*.svg` (D6, dono `design`). | Original do projeto |

**Cores:** os materiais do GLB só têm **nomes** (`grafite-1`, `pcb`, `luz-verde`, `luz-roxa`…). A cor vem dos tokens de `src/styles/tokens.css` em runtime (`src/three/paleta.ts`), e também na renderização offline, que carrega o mesmo `tokens.css`.

**Ferramentas** (devDependencies, nunca entram no bundle do site): `gltfpack` 1.3 (MIT), `sharp` 0.35 (Apache-2.0), `playwright` (Apache-2.0), `three` 0.187 (MIT).

## Como regenerar

```sh
npm run build:assets            # GLB + posters + 90 quadros (SwiftShader, mais lento)
npm run build:assets -- --gpu   # usa a GPU local pelo ANGLE/D3D11 (≈ 1,5 min)
npm run build:assets -- --so=glb,posters --quadros=90 --ss=2
```

Pipeline:
1. `criarGPU()` roda no Chromium do Playwright. O TS é servido com os tipos removidos (`node:module` `stripTypeScriptTypes`).
2. `GLTFExporter` gera o GLB bruto.
3. `gltfpack -cc -kn -km` comprime o GLB:
   - `-cc` aplica compressão meshopt; o loader usa `setMeshoptDecoder(MeshoptDecoder)`.
   - `-kn` preserva os nomes das partes.
   - `-km` preserva os nomes dos materiais.
   - `-tc` (KTX2) **não se aplica**, porque o modelo não tem texturas.
4. O GLB final é recarregado no navegador para conferir: as 10 partes nomeadas, o número de triângulos e o instancing das aletas.
5. Posters e quadros são renderizados com supersampling 2× e reduzidos com o `sharp` (lanczos3), em AVIF e WebP.
6. `src/three/ativos.gerado.json` registra o número de quadros, as dimensões e os pesos. Os componentes da home leem esse arquivo.

## Números atuais (05/12/2026)

| Item | Valor | Meta |
|---|---|---|
| `gpu.glb` | 123 KB (bruto 1,16 MB) · 18.988 triângulos · 10 partes nomeadas · 1 InstancedMesh (56 aletas) | ≤ 2–3 MB, ≤ 50–100 mil triângulos |
| Sequência desktop (1280×720, 90 quadros) | AVIF 1,69 MB · WebP 1,92 MB | ≤ 10 MB (só **um** formato é baixado) |
| Sequência mobile/telas menores (640×360) | AVIF 0,50 MB · WebP 0,54 MB | ≤ 5 MB |
| Poster LCP `gpu-hero` | 640: 10,2 KB AVIF · 1200: 19,6 KB AVIF | — |
| Poster `gpu-explodida` | 640: 13,6 KB · 1200: 27,2 KB (AVIF) | — |
| Poster `montagem-final` | 640: 5,6 KB · 1280: 15,5 KB (AVIF) | — |

Partes nomeadas: `backplate`, `pcb`, `chips`, `heatsink` (com `heatsink_fins` instanciado), `heatpipes`, `shroud`, `fan_1`, `fan_2`, `fan_3`, `bracket`.

## Assets de terceiros considerados e descartados

Nenhum foi usado. Pela regra do PLAN.md (GPU procedural por padrão), não foi feita busca no Sketchfab. Se no futuro entrar um HDRI do **Poly Haven** (CC0), ele deve ser registrado aqui com a URL e a data.
