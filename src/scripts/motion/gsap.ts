// Registro único do GSAP (M1). Dono: motion. Só é importado no modo completo (nunca em aparelho fraco).
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { MQ_ESTREITO } from './device.ts';

gsap.registerPlugin(ScrollTrigger, SplitText);

// CSP: na 1ª medição o ScrollTrigger faz body.setAttribute('style', '') se o <body> não tiver atributo
// style, o que gera violação de CSP (style-src-attr). Uma custom property via CSSOM (permitido) evita isso.
document.body.style.setProperty('--st', '0');

ScrollTrigger.config({ ignoreMobileResize: true });

/** Condições do gsap.matchMedia() central (seção 6) + o corte do fallback estático (MQ_ESTREITO). */
export const CONDICOES = {
  isDesktop: '(min-width: 800px)',
  isMobile: '(max-width: 799px)',
  reduceMotion: '(prefers-reduced-motion: reduce)',
  // mesma regra do device.ts (Fase 3): toque ≤ 768 px ou qualquer aparelho ≤ 599 px
  estreito: MQ_ESTREITO,
} as const;

export type Condicoes = { [K in keyof typeof CONDICOES]: boolean };

export { gsap, ScrollTrigger, SplitText };
