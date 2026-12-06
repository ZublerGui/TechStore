// Capítulo 01: pin + scrub da explosão e carregamento da stage 3D (uma vez). Dono: motion.
// O three só é pedido (import dinâmico → chunk separado) depois do LCP, ou antes se o capítulo 01 chegar perto.
import { gsap, ScrollTrigger } from './gsap.ts';
import type { Condicoes } from './gsap.ts';
import { depoisDoLCP } from './after-lcp.ts';
import { temWebGL2 } from './device.ts';
import { quandoPerto } from './lifecycle.ts';
import { registrarFPS } from './fps-registro.ts';
import type { Stage } from '../../three/stage.ts';

let stage: Stage | null = null;
let carregando: Promise<Stage | null> | null = null;
let progresso = 0;
let habilitado = true;
let pode3D: boolean | null = null;

function carregarStage(mobile: boolean): Promise<Stage | null> {
  if (carregando) return carregando;
  const secao = document.querySelector<HTMLElement>('[data-capitulo="explosao"]');
  const abertura = document.querySelector<HTMLElement>('[data-capitulo="abertura"]');
  const canvas = document.querySelector<HTMLCanvasElement>('[data-story-canvas]');
  const palco = secao?.querySelector<HTMLElement>('[data-palco]');
  const ancora = document.querySelector<HTMLElement>('[data-ancora-vidro]');
  if (!secao || !abertura || !canvas || !palco || !ancora) return Promise.resolve(null);

  carregando = Promise.race([depoisDoLCP(), quandoPerto(secao, '60%')])
    .then(() => import('../../three/stage.ts'))
    .then(({ criarStage }) =>
      criarStage({
        canvas,
        abertura,
        explosao: secao,
        ancoraVidro: ancora,
        palco,
        etiquetas: [...secao.querySelectorAll<HTMLElement>('.etiqueta[data-parte]')],
        brilho: document.querySelector<HTMLElement>('[data-story-brilho]'),
        mobile,
        urlModelo: '/models/gpu.glb',
        aoMedirFPS: (fps, dpr) => registrarFPS('stage', fps, dpr),
      }),
    )
    .then((s) => {
      stage = s;
      s.definirExplosao(progresso);
      s.definirHabilitado(habilitado);
      ScrollTrigger.refresh();
      return s;
    })
    .catch((e: unknown) => {
      console.warn('[motion] 3D indisponível; mantendo o poster.', e);
      return null;
    });
  return carregando;
}

export function explosao(c: Condicoes, estatico: boolean, forcado: boolean): (() => void) | void {
  const secao = document.querySelector<HTMLElement>('[data-capitulo="explosao"]');
  const palco = secao?.querySelector<HTMLElement>('[data-palco]');
  if (!secao || !palco) return;

  habilitado = !estatico;
  stage?.definirHabilitado(habilitado);
  if (estatico) return; // estado final: poster da vista explodida + lista; sem pin

  // Sem WebGL2 (ou só por software, sem ?motion=completo): fica o poster, sem pin e sem baixar o three.
  pode3D ??= forcado || temWebGL2();
  if (!pode3D) return;

  void carregarStage(c.isMobile);

  // scrub: 1 suaviza um proxy; a stage desenha sob demanda a cada atualização
  const proxy = { p: 0 };
  const tween = gsap.fromTo(proxy, { p: 0 }, {
    p: 1,
    ease: 'none',
    scrollTrigger: { trigger: palco, start: 'top top', end: '+=240%', pin: true, scrub: 1, anticipatePin: 1 },
    onUpdate: () => {
      progresso = proxy.p;
      stage?.definirExplosao(progresso);
    },
  });

  return () => {
    tween.scrollTrigger?.kill();
    tween.kill();
  };
}
