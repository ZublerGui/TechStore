// Capítulo 01: explosão AUTOMÁTICA (por tempo, disparada pelo scroll) e carregamento da stage 3D (uma vez).
// Sem scrub: no notebook o scrub ficava "picado" (pedido do usuário, 07/12/2026). O palco fica preso (sticky)
// um trecho curto enquanto a animação roda; ao voltar para cima do capítulo, ela fecha de novo.
// O three só é pedido (import dinâmico → chunk separado) depois do LCP, ou antes se o capítulo 01 chegar perto.
import { gsap, ScrollTrigger } from './gsap.ts';
import type { Condicoes } from './gsap.ts';
import { depoisDoLCP, lcpPronto } from './after-lcp.ts';
import { MQ_TOQUE, temWebGL2 } from './device.ts';
import { quandoPerto } from './lifecycle.ts';
import { aplicarBanda, MQ_PALCO_ESTREITO } from './banda.ts';
import { registrarFPS } from './fps-registro.ts';
import type { Stage } from '../../three/stage.ts';
import { url } from '../../lib/url.ts';

/** Duração da explosão (s). */
const DURACAO_S = 2.2;

let stage: Stage | null = null;
let carregando: Promise<Stage | null> | null = null;
let progresso = 0;
let habilitado = true;
let pode3D: boolean | null = null;
/** Desfaz o palco do capítulo 01 quando o 3D falha (carga, shader ou contexto perdido). */
let aoFalhar: (() => void) | null = null;

function falhou(motivo: unknown): void {
  console.warn('[motion] 3D indisponível; mantendo o poster.', motivo);
  pode3D = false;
  stage?.destruir();
  stage = null;
  aoFalhar?.();
}

function carregarStage(mobile: boolean): Promise<Stage | null> {
  if (carregando) return carregando;
  const secao = document.querySelector<HTMLElement>('[data-capitulo="explosao"]');
  const abertura = document.querySelector<HTMLElement>('[data-capitulo="abertura"]');
  const canvas = document.querySelector<HTMLCanvasElement>('[data-story-canvas]');
  const palco = secao?.querySelector<HTMLElement>('[data-palco]');
  const ancora = document.querySelector<HTMLElement>('[data-ancora-vidro]');
  if (!secao || !abertura || !canvas || !palco || !ancora) return Promise.resolve(null);

  // Caminho normal: depois do LCP, com a página assentada. Atalho: o usuário já entrou no cap. 01 (15% para dentro
  // da tela; a 1440×900 o capítulo começa colado na dobra, e uma margem positiva disparava já no carregamento).
  const entrou = lcpPronto().then(() => quandoPerto(secao, '-15%'));
  // Celular/tablet: a busca vem primeiro e a GPU da abertura fica abaixo da dobra. O three (≈ 165 KB gzip + compilar
  // shaders) só começa quando a pessoa rola a página, para não disputar a CPU com a carga e o 1º toque (INP/TBT).
  const quando = mobile ? lcpPronto().then(primeiroScroll).then(depoisDoLCP) : depoisDoLCP();
  carregando = Promise.race([quando, entrou])
    .then(() => import('../../three/stage.ts'))
    .then(({ criarStage, LIMITE_CRIACAO_MS }) => {
      // teto de segurança: rede/CPU lenta ou compilação travada → volta ao poster e às etiquetas em texto
      let expirou = false;
      const criando = criarStage({
        canvas,
        abertura,
        explosao: secao,
        ancoraVidro: ancora,
        palco,
        etiquetas: [...secao.querySelectorAll<HTMLElement>('.etiqueta[data-parte]')],
        mobile,
        urlModelo: url('/models/gpu.glb'),
        aoMedirFPS: (fps, dpr, cena) => registrarFPS('stage', fps, dpr, { cena }),
        aoPerderContexto: () => falhou('contexto WebGL perdido'),
        // fora do quadro da stage (o aviso vem de dentro do tick dela)
        aoDesempenhoRuim: () => void setTimeout(() => stage && falhou('FPS baixo demais neste aparelho'), 0),
      });
      // se a stage chegar depois do teto, é descartada (o capítulo já voltou ao poster)
      let teto = 0;
      void criando.then(
        (s) => {
          clearTimeout(teto);
          if (expirou) s.destruir();
        },
        () => clearTimeout(teto),
      );
      return Promise.race([
        criando,
        new Promise<never>((_, rej) =>
          (teto = window.setTimeout(() => {
            expirou = true;
            rej(new Error(`stage não ficou pronta em ${LIMITE_CRIACAO_MS / 1000} s`));
          }, LIMITE_CRIACAO_MS)),
        ),
      ]);
    })
    .then((s) => {
      stage = s;
      s.definirExplosao(progresso);
      s.definirHabilitado(habilitado);
      // sem ScrollTrigger.refresh(): a stage não muda alturas (o layout do palco já foi aplicado antes)
      return s;
    })
    .catch((e: unknown) => {
      falhou(e);
      return null;
    });
  return carregando;
}

/** Resolve no primeiro scroll (ou de imediato se a página já abriu rolada: âncora, reload no meio). */
function primeiroScroll(): Promise<void> {
  if (scrollY > 0) return Promise.resolve();
  return new Promise((r) => addEventListener('scroll', () => r(), { once: true, passive: true }));
}

/** O cabeçalho mudou de altura (sem resize): a stage remede a faixa livre e as vagas das etiquetas. */
let remedirSemStage: (() => void) | null = null;
export function remedirStage(): void {
  if (stage) stage.remedir();
  else remedirSemStage?.();
}

export function explosao(_c: Condicoes, estatico: boolean, forcado: boolean): (() => void) | void {
  const secao = document.querySelector<HTMLElement>('[data-capitulo="explosao"]');
  const palco = secao?.querySelector<HTMLElement>('[data-palco]');
  if (!secao || !palco) return;

  habilitado = !estatico;
  stage?.definirHabilitado(habilitado);
  if (estatico) return; // estado final: poster da vista explodida + lista; sem palco

  // Sem WebGL2 (ou só por software, sem ?motion=completo): fica o poster, sem palco e sem baixar o three.
  pode3D ??= forcado || temWebGL2();
  if (!pode3D) return;

  // Layout final do palco ANTES do ScrollTrigger medir (ver Cap01Explosao.astro): a stage chegar depois não muda alturas.
  secao.classList.add('is-palco');
  // Enquanto a stage carrega, as etiquetas (texto) ficam visíveis ao lado do poster, na faixa abaixo do
  // título. Depois a stage remede a faixa sozinha (resize com debounce, cabeçalho).
  const mqEstreita = matchMedia(MQ_PALCO_ESTREITO);
  const faixaSemStage = () => {
    if (!stage) aplicarBanda(palco, mqEstreita.matches);
  };
  faixaSemStage();
  remedirSemStage = faixaSemStage;

  // Animação por tempo (a stage desenha sob demanda a cada atualização). Começa quando o palco chega perto do
  // topo (45% da tela) e fecha ao voltar para cima dele. Sem trava no scroll: o palco rola com a página.
  const proxy = { p: progresso };
  const tween = gsap.to(proxy, {
    p: 1,
    duration: DURACAO_S,
    ease: 'power2.inOut',
    paused: true,
    onUpdate: () => {
      progresso = proxy.p;
      stage?.definirExplosao(progresso);
    },
  });
  const gatilho = ScrollTrigger.create({
    trigger: secao,
    start: 'top 45%',
    end: 'bottom top',
    onRefresh: faixaSemStage,
    onEnter: () => void tween.play(),
    onEnterBack: () => void tween.play(),
    onLeaveBack: () => void tween.reverse(),
  });
  // carregou já com o capítulo passado (âncora, reload no meio da página): mostra explodida
  if (gatilho.progress > 0 || gatilho.isActive) tween.progress(1);

  // Falha do 3D (carga, shader, contexto perdido): sem palco e com o poster da vista explodida (estado final)
  const desfazer = () => {
    gatilho.kill();
    tween.kill();
    secao.classList.remove('is-palco');
    ScrollTrigger.refresh();
  };
  aoFalhar = desfazer;
  // teto de DPR/qualidade pelo tipo de aparelho (toque = 1,5: celular e tablet), não pela largura
  void carregarStage(matchMedia(MQ_TOQUE).matches);

  return () => {
    if (aoFalhar === desfazer) aoFalhar = null;
    if (remedirSemStage === faixaSemStage) remedirSemStage = null;
    gatilho.kill();
    tween.kill();
    secao.classList.remove('is-palco');
  };
}
