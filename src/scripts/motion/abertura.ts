// Capítulo 00: título com SplitText (linhas mascaradas, caracteres sobem). Dono: motion.
// Anima só transform; o poster (LCP) não é tocado. Reduced-motion/estático: nada é dividido.
import { gsap, SplitText } from './gsap.ts';
import type { Condicoes } from './gsap.ts';

export function abertura(_c: Condicoes, estatico: boolean): (() => void) | void {
  const titulo = document.querySelector<HTMLElement>('[data-split]');
  if (!titulo || estatico) return;

  const split = SplitText.create(titulo, {
    type: 'lines,chars',
    mask: 'lines',
    autoSplit: true,
    aria: 'auto',
    onSplit(self) {
      return gsap.from(self.chars, {
        yPercent: 110,
        duration: 0.9,
        ease: 'power3.out',
        stagger: 0.012,
        // will-change só durante a animação
        onStart: () => gsap.set(self.chars, { willChange: 'transform' }),
        onComplete: () => gsap.set(self.chars, { willChange: 'auto' }),
      });
    },
  });

  return () => split.revert();
}
