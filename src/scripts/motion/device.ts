// Detecção de aparelho fraco (M1). Dono: motion.
// Regra (CLAUDE.md / seção 6, revisada na Fase 3): fallback estático se a tela for "estreita", hardwareConcurrency <= 4,
// deviceMemory <= 4 ou prefers-reduced-motion: reduce. Em modo "lite" nem o GSAP nem o three são baixados.
// "Estreita" (decisão do usuário, Fase 3): ≤ 768 px em aparelho de toque (pointer: coarse ou hover: none),
// ou ≤ 599 px em qualquer aparelho. PC com mouse anima mesmo com a janela estreita (600–768 px).
// A troca vale nos dois sentidos ao redimensionar (story.ts + gsap.matchMedia), sem recarregar.

/** Aparelho de toque (sem mouse/hover). Também decide o teto de DPR da stage (1,5 no toque, 2 com mouse). */
export const MQ_TOQUE = '(pointer: coarse), (hover: none)';
/** Lista de media queries (vírgula = "ou"); escrita sem o `or` do MQ4 para valer em navegadores mais antigos. */
export const MQ_ESTREITO = '(max-width: 768px) and (pointer: coarse), (max-width: 768px) and (hover: none), (max-width: 599px)';

/** Versão pura de MQ_ESTREITO (para teste e documentação): largura em px CSS + se o aparelho é de toque. */
export function ehEstreito(largura: number, toque: boolean): boolean {
  return largura <= 599 || (toque && largura <= 768);
}
export const MQ_REDUZIR = '(prefers-reduced-motion: reduce)';

export interface SinaisAparelho {
  estreito: boolean;
  reduzirMovimento: boolean;
  /** `navigator.hardwareConcurrency` (undefined quando o navegador não informa). */
  nucleos?: number | undefined;
  /** `navigator.deviceMemory` em GB (só Chromium; undefined no Firefox/Safari). */
  memoriaGB?: number | undefined;
}

export type MotivoLite = 'estreito' | 'reduzir-movimento' | 'poucos-nucleos' | 'pouca-memoria';

export interface Avaliacao {
  lite: boolean;
  motivos: MotivoLite[];
}

/** Função pura: decide o modo a partir dos sinais. Sinal ausente não rebaixa o aparelho. */
export function avaliarAparelho(s: SinaisAparelho): Avaliacao {
  const motivos: MotivoLite[] = [];
  if (s.estreito) motivos.push('estreito');
  if (s.reduzirMovimento) motivos.push('reduzir-movimento');
  if (typeof s.nucleos === 'number' && s.nucleos > 0 && s.nucleos <= 4) motivos.push('poucos-nucleos');
  if (typeof s.memoriaGB === 'number' && s.memoriaGB > 0 && s.memoriaGB <= 4) motivos.push('pouca-memoria');
  return { lite: motivos.length > 0, motivos };
}

/** Lê os sinais do navegador atual. */
export function lerSinais(): SinaisAparelho {
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    estreito: matchMedia(MQ_ESTREITO).matches,
    reduzirMovimento: matchMedia(MQ_REDUZIR).matches,
    nucleos: nav.hardwareConcurrency,
    memoriaGB: nav.deviceMemory,
  };
}

/** Só o hardware (núcleos/memória): não muda durante a sessão. */
export function hardwareFraco(s: SinaisAparelho = lerSinais()): boolean {
  return avaliarAparelho({ ...s, estreito: false, reduzirMovimento: false }).lite;
}

export function isLite(): boolean {
  return avaliarAparelho(lerSinais()).lite;
}

/** WebGL2 disponível? Testa num canvas descartável antes de baixar o three. */
export function temWebGL2(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}
