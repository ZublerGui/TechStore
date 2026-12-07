// Modo completo da scroll story. Dono: motion. Um ÚNICO gsap.matchMedia() configura tudo (seção 6).
// reduceMotion (ou viewport ≤ 768 px) → estado final, sem pin e sem scrub; a stage 3D é desligada.
import { CONDICOES, gsap, ScrollTrigger } from './gsap.ts';
import type { Condicoes } from './gsap.ts';
import { abertura } from './abertura.ts';
import { explosao, remedirStage } from './explosao.ts';
import { montagem } from './montagem.ts';

export function iniciar({ forcado }: { forcado: boolean }): void {
  // Altura real do cabeçalho (sticky; em janelas estreitas a nav vira 2ª linha e passa do --header-h).
  // Os palcos fixados descontam isso para o título não ficar por baixo da nav.
  const cabecalho = document.querySelector<HTMLElement>('.site-header');
  if (cabecalho) {
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--cabecalho-h', `${cabecalho.offsetHeight}px`);
      // o palco desconta essa altura: a faixa livre da GPU e as vagas das etiquetas mudam junto
      remedirStage();
    }).observe(cabecalho);
  }

  const mm = gsap.matchMedia();
  mm.add(CONDICOES, (ctx) => {
    const c = ctx.conditions as Condicoes;
    const estatico = c.reduceMotion || (c.estreito && !forcado);
    document.documentElement.dataset['motion'] = estatico ? 'lite' : 'completo';

    const limpar = [abertura(c, estatico), explosao(c, estatico, forcado), montagem(c, estatico)];
    // pins mudam a altura da página: recalcula depois que tudo foi criado
    ScrollTrigger.refresh();
    return () => limpar.forEach((f) => f?.());
  });

  // fontes trocadas (swap) mudam alturas: ajusta os gatilhos
  void document.fonts?.ready.then(() => ScrollTrigger.refresh());
}
