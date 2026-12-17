// Detecção de aparelho fraco (M1). Dono: motion.
// Regra (pedido do dono, 16/12/2026: "animação e 3D visíveis por todos"): o celular e o tablet também animam e
// recebem o 3D (com DPR ≤ 1,5 e menos taps no vidro). A largura da tela NÃO rebaixa mais o aparelho.
// Fallback estático (poster AVIF + legendas, sem GSAP nem three) só se:
//   · prefers-reduced-motion: reduce;
//   · deviceMemory ≤ 2 GB (só o Chromium informa; valores possíveis 0,25–8);
//   · hardwareConcurrency ≤ 2, mas só quando o navegador também informa deviceMemory (Chromium). O Safari limita
//     o número de núcleos por privacidade (o iOS chega a informar 2 em qualquer iPhone), então lá ele é ignorado;
//   · sem WebGL2 (temWebGL2, checado antes de baixar o three) ou a stage falhar/ficar lenta demais em tempo real
//     (explosao.ts volta ao poster).

/** Aparelho de toque (sem mouse/hover). Decide o teto de DPR da stage (1,5 no toque, 2 com mouse). */
export const MQ_TOQUE = '(pointer: coarse), (hover: none)';
export const MQ_REDUZIR = '(prefers-reduced-motion: reduce)';

export interface SinaisAparelho {
  reduzirMovimento: boolean;
  /** `navigator.hardwareConcurrency` (undefined quando o navegador não informa). */
  nucleos?: number | undefined;
  /** `navigator.deviceMemory` em GB (só Chromium; undefined no Firefox/Safari). */
  memoriaGB?: number | undefined;
}

export type MotivoLite = 'reduzir-movimento' | 'poucos-nucleos' | 'pouca-memoria';

export interface Avaliacao {
  lite: boolean;
  motivos: MotivoLite[];
}

/** Limites do aparelho fraco (inclusivos). */
export const LIMITE_NUCLEOS = 2;
export const LIMITE_MEMORIA_GB = 2;

/** Função pura: decide o modo a partir dos sinais. Sinal ausente não rebaixa o aparelho. */
export function avaliarAparelho(s: SinaisAparelho): Avaliacao {
  const motivos: MotivoLite[] = [];
  if (s.reduzirMovimento) motivos.push('reduzir-movimento');
  const memoriaInformada = typeof s.memoriaGB === 'number' && s.memoriaGB > 0;
  // núcleos só valem onde o número é confiável (o mesmo navegador que informa a memória)
  if (memoriaInformada && typeof s.nucleos === 'number' && s.nucleos > 0 && s.nucleos <= LIMITE_NUCLEOS) motivos.push('poucos-nucleos');
  if (memoriaInformada && s.memoriaGB! <= LIMITE_MEMORIA_GB) motivos.push('pouca-memoria');
  return { lite: motivos.length > 0, motivos };
}

/** Lê os sinais do navegador atual. */
export function lerSinais(): SinaisAparelho {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    reduzirMovimento: matchMedia(MQ_REDUZIR).matches,
    nucleos: nav.hardwareConcurrency,
    memoriaGB: nav.deviceMemory,
  };
}

/** Só o hardware (núcleos/memória): não muda durante a sessão. */
export function hardwareFraco(s: SinaisAparelho = lerSinais()): boolean {
  return avaliarAparelho({ ...s, reduzirMovimento: false }).lite;
}

export function isLite(): boolean {
  return avaliarAparelho(lerSinais()).lite;
}

/** Renderizador por software (sem GPU de verdade): desenhar a cena travaria a thread principal. */
export function ehRenderizadorSoftware(nome: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(nome);
}

/** WebGL2 com GPU de verdade? Testa num canvas descartável antes de baixar o three. */
export function temWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const nome = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !ehRenderizadorSoftware(nome);
  } catch {
    return false;
  }
}
