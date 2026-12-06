// Matemática da explosão (M3), sem dependência do three: testável com node --test. Dono: motion.

export type V3 = readonly [number, number, number];

/** Partes nomeadas do modelo (preservadas no GLB com gltfpack -kn). Ordem = ordem da pilha. */
export const PARTES = ['backplate', 'pcb', 'chips', 'heatsink', 'heatpipes', 'shroud', 'fan_1', 'fan_2', 'fan_3', 'bracket'] as const;
export type NomeParte = (typeof PARTES)[number];

/** Peso por eixo: a GPU é uma pilha em Z (backplate → PCB → dissipador → shroud → fans). */
export const PESO_EIXOS: V3 = [1, 1, 6];

/**
 * Vetor de explosão = centro da peça − centro do modelo, normalizado (seção 6).
 * `peso` alonga um eixo antes de normalizar (as fans laterais saem para a frente, não para o lado).
 * Se a peça está no centro (vetor ~0), usa `reserva`.
 */
export function vetorExplosao(centroParte: V3, centroModelo: V3, peso: V3 = PESO_EIXOS, reserva: V3 = [0, 0, 1]): [number, number, number] {
  const d: [number, number, number] = [
    (centroParte[0] - centroModelo[0]) * peso[0],
    (centroParte[1] - centroModelo[1]) * peso[1],
    (centroParte[2] - centroModelo[2]) * peso[2],
  ];
  const n = Math.hypot(d[0], d[1], d[2]);
  if (n < 1e-6) return [reserva[0], reserva[1], reserva[2]];
  return [d[0] / n, d[1] / n, d[2] / n];
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** easeInOutCubic */
export function suave(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Progresso local de uma peça: começa em `atraso` e dura `duracao` (frações do progresso global). */
export function progressoParte(p: number, atraso: number, duracao: number): number {
  if (duracao <= 0) return p >= atraso ? 1 : 0;
  return suave((p - atraso) / duracao);
}

/**
 * Fases do capítulo 01 no progresso do scrub (0–1):
 *  giro (0–0,2) → explosão (0,12–0,78) → clímax roxo (0,7–0,92, pico em 0,82) → repouso.
 */
export function fases(p: number): { giro: number; explosao: number; climax: number } {
  const giro = suave(p / 0.2);
  const explosao = clamp01((p - 0.12) / 0.66);
  const subida = clamp01((p - 0.7) / 0.12);
  const descida = clamp01((p - 0.82) / 0.1);
  const climax = suave(subida) * (1 - 0.65 * suave(descida));
  return { giro, explosao, climax };
}

/** Coordenadas de tela (px, relativas ao viewport) a partir de NDC. */
export function ndcParaTela(ndcX: number, ndcY: number, largura: number, altura: number): [number, number] {
  return [((ndcX + 1) / 2) * largura, ((1 - ndcY) / 2) * altura];
}

/** DPR limitado (seção 7): ≤ 1,5 no mobile, ≤ 2 no desktop, × fator de qualidade (0,8 por queda de FPS). */
export function dprLimitado(dpr: number, mobile: boolean, fator = 1): number {
  const teto = mobile ? 1.5 : 2;
  return Math.max(0.75, Math.min(dpr || 1, teto) * fator);
}
