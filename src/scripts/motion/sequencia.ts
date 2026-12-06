// Regras puras da sequência de quadros do capítulo 02 (testáveis com node --test). Dono: motion.

export type Conjunto = 'd' | 'm';
export type Formato = 'avif' | 'webp';

/** 1280×720 só quando o palco realmente usa os pixels (largura CSS × DPR > 900); senão 640×360. */
export function escolherConjunto(larguraCss: number, dpr: number): Conjunto {
  return larguraCss * Math.min(dpr || 1, 2) > 900 ? 'd' : 'm';
}

export function urlsQuadros(base: string, conjunto: Conjunto, formato: Formato, n: number): string[] {
  return Array.from({ length: n }, (_, i) => `${base}/${conjunto}/${String(i + 1).padStart(3, '0')}.${formato}`);
}

/** Progresso 0–1 → índice do quadro (arredondado, limitado). */
export function indiceQuadro(p: number, n: number): number {
  if (n <= 1) return 0;
  return Math.min(n - 1, Math.max(0, Math.round(p * (n - 1))));
}

/** Quadro carregado mais próximo (para trás primeiro) quando o pedido ainda não chegou. */
export function quadroDisponivel(i: number, carregados: readonly boolean[]): number {
  for (let k = 0; k < carregados.length; k++) {
    if (carregados[i - k]) return i - k;
    if (carregados[i + k]) return i + k;
  }
  return -1;
}

/**
 * Janelas (em t de 0 a 1) das etapas, iguais às da cena offline (montagem-cena.ts).
 * Devolve o índice da etapa em curso para o progresso p.
 */
export const JANELAS_ETAPAS: readonly number[] = [0, 0.1, 0.26, 0.38, 0.5, 0.64, 0.78];
export function etapaAtual(p: number, janelas: readonly number[] = JANELAS_ETAPAS): number {
  let atual = 0;
  janelas.forEach((inicio, i) => {
    if (p >= inicio) atual = i;
  });
  return atual;
}

/** "cover" de uma imagem w×h num canvas cw×ch: retângulo de destino. */
export function cobrir(w: number, h: number, cw: number, ch: number): [number, number, number, number] {
  const s = Math.max(cw / w, ch / h);
  const dw = w * s;
  const dh = h * s;
  return [(cw - dw) / 2, (ch - dh) / 2, dw, dh];
}
