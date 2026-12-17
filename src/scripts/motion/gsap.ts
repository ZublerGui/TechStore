// Registro único do GSAP (M1). Dono: motion. Só é importado no modo completo (nunca em aparelho fraco).
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

gsap.registerPlugin(ScrollTrigger, SplitText);

// CSP: na 1ª medição o ScrollTrigger faz body.setAttribute('style', '') se o <body> não tiver atributo
// style, o que gera violação de CSP (style-src-attr). Uma custom property via CSSOM (permitido) evita isso.
document.body.style.setProperty('--st', '0');

// celular: a barra de endereço que some/aparece não recalcula os gatilhos (evita "pulos" no scroll)
ScrollTrigger.config({ ignoreMobileResize: true });

/** Condições do gsap.matchMedia() central (seção 6). Celular e desktop animam; reduced-motion = estado final. */
export const CONDICOES = {
  isDesktop: '(min-width: 800px)',
  isMobile: '(max-width: 799px)',
  reduceMotion: '(prefers-reduced-motion: reduce)',
} as const;

export type Condicoes = { [K in keyof typeof CONDICOES]: boolean };

export { gsap, ScrollTrigger, SplitText };
