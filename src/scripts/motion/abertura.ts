// Capítulo 00: título com SplitText (linhas mascaradas, caracteres sobem). Dono: motion.
// Anima só transform; o poster (LCP) não é tocado. Reduced-motion/estático: nada é dividido.
import { gsap, SplitText } from './gsap.ts';
import type { Condicoes } from './gsap.ts';
import { MQ_TOQUE } from './device.ts';

let jaAnimou = false;

export function abertura(_c: Condicoes, estatico: boolean): (() => void) | void {
  const titulo = document.querySelector<HTMLElement>('[data-split]');
  // A entrada do título roda uma vez, na carga. Recriações do gsap.matchMedia (resize, lite → completo)
  // não repetem a animação nem dividem o texto à toa.
  // Toque (celular/tablet): o título nasce parado. Dividir em caracteres custa caro na CPU do celular e o GSAP
  // chega depois do LCP lá (story.ts): animar a entrada de um texto já lido seria um "pisca".
  if (!titulo || estatico || jaAnimou || matchMedia(MQ_TOQUE).matches) return;
  jaAnimou = true;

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
