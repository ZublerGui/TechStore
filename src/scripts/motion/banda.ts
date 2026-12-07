// Faixa livre do palco do cap. 01 (px, coordenadas do palco): do fim do título/apoio até a legenda (janela
// larga) ou até as etiquetas (janela estreita, onde elas ficam embaixo). Sem three: o explosao.ts aplica já
// com o poster (etiquetas visíveis enquanto a stage carrega) e a stage reaplica a cada medida.

/**
 * Palco "estreito" do cap. 01 (etiquetas embaixo da GPU, câmera recuada). ÚNICO critério: a stage e o explosao.ts usam
 * esta media query (matchMedia) para enquadrar, medir a faixa e distribuir as etiquetas, e o CSS de Cap01Explosao.astro usa a
 * mesma (um teste garante). Em em (e não innerWidth/clientWidth) para valer igual com ou sem barra de rolagem.
 */
export const MQ_PALCO_ESTREITO = '(max-width: 49.99em)';

export interface Banda {
  topo: number;
  alt: number;
}

const FOLGA = 16;

/** Mede a faixa e a expõe ao CSS (--banda-topo/--banda-alt no palco). Lê layout: chamar fora do quadro de escrita. */
export function aplicarBanda(palco: HTMLElement, estreita: boolean): Banda {
  const ph = palco.clientHeight;
  const titulo = palco.querySelector<HTMLElement>('.explosao__titulo');
  const legenda = palco.querySelector<HTMLElement>('.explosao__legenda');
  const topo = titulo ? titulo.offsetTop + titulo.offsetHeight + FOLGA : ph * 0.4;
  const fundo = estreita ? ph * 0.63 : ph - (legenda ? legenda.offsetHeight : 0) - 2.5 * FOLGA;
  const alt = Math.max(120, fundo - topo);
  palco.style.setProperty('--banda-topo', `${topo.toFixed(0)}px`);
  palco.style.setProperty('--banda-alt', `${alt.toFixed(0)}px`);
  return { topo, alt };
}
