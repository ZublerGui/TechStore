// Stage 3D ÚNICA da home (M3/M5). Dono: motion. Chunk separado: só chega via import() depois do LCP.
// Um canvas fixed (aria-hidden) atrás do conteúdo desenha duas cenas:
//   · capítulo 00: o vidro em shader (≤ 30 fps, animado)
//   · capítulo 01: a GPU explodindo (render SOB DEMANDA: só quando o scrub ou o scroll mudam)
// Pausa: IntersectionObserver dos capítulos (não do canvas, que é fixed) + visibilitychange.
// Fora deles: setAnimationLoop(null) e nenhum render. DPR ≤ 1,5 mobile / 2 desktop, × 0,8 se o FPS cair.
import { NeutralToneMapping, PerspectiveCamera, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three';
import type { MeshStandardMaterial } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { vigiarCapitulos } from '../scripts/motion/lifecycle.ts';
import { aplicarBanda, MQ_PALCO_ESTREITO } from '../scripts/motion/banda.ts';
import { distribuirEtiquetas, dprLimitado, ndcParaTela, progressoParte } from './explode.ts';
import type { P2 } from './explode.ts';
import { criarVidro } from './glass.ts';
import { montarRig } from './gpu-explosao.ts';
import type { ParteRig, RigExplosao } from './gpu-explosao.ts';
import { iluminar } from './luzes.ts';
import { aplicarPaleta, colorDoToken } from './paleta.ts';

export interface OpcoesStage {
  canvas: HTMLCanvasElement;
  /** Capítulo 00 (vidro) e capítulo 01 (explosão). */
  abertura: HTMLElement;
  explosao: HTMLElement;
  /** Elemento cujo retângulo o vidro ocupa (atrás do título). */
  ancoraVidro: HTMLElement;
  /** Palco fixado do capítulo 01 (o desenho da GPU acompanha a posição dele). */
  palco: HTMLElement;
  /** Etiquetas DOM com data-parte="<nome da parte>". */
  etiquetas: HTMLElement[];
  /** Brilho roxo (DOM, atrás do canvas): o "bloom" do clímax. */
  brilho: HTMLElement | null;
  /** Aparelho de toque: DPR ≤ 1,5 e menos taps no vidro (com mouse: DPR ≤ 2, mesmo em janela estreita). */
  mobile: boolean;
  urlModelo: string;
  /** Chamado com o FPS medido (M6). */
  aoMedirFPS?: (fps: number, dpr: number, cena: 'vidro' | 'gpu') => void;
  /** Contexto WebGL perdido em runtime (driver, aba em segundo plano, memória): o chamador volta ao poster. */
  aoPerderContexto?: () => void;
}

export interface Stage {
  /** Progresso do scrub do capítulo 01 (0–1). */
  definirExplosao(p: number): void;
  /** Liga/desliga tudo (reduced-motion ligado em tempo real, viewport estreito). */
  definirHabilitado(sim: boolean): void;
  /** Remede a faixa livre e as vagas das etiquetas (ex.: o cabeçalho mudou de altura sem resize). */
  remedir(): void;
  destruir(): void;
}

/** Teto da criação da stage (rede/CPU lenta, compilação de shader travada): passou disso, volta ao poster. */
export const LIMITE_CRIACAO_MS = 15_000;

const FPS_VIDRO = 30;

/** Devolve a thread principal entre etapas pesadas da inicialização (INP: nada de tarefa longa de 1 s). */
const ceder = () =>
  new Promise<void>((r) => {
    const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
    if (s?.yield) void s.yield().then(r);
    else setTimeout(r, 0);
  });
const QUADRO_MS = 1000 / FPS_VIDRO;

export async function criarStage(o: OpcoesStage): Promise<Stage> {
  // Contexto perdido DURANTE a criação (entre os awaits): sem isto a stage "nasceria" com o canvas morto.
  let perdidoNaCriacao = false;
  const aoPerderNaCriacao = () => {
    perdidoNaCriacao = true;
  };
  o.canvas.addEventListener('webglcontextlost', aoPerderNaCriacao);
  const renderer = new WebGLRenderer({ canvas: o.canvas, alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.autoClear = false;
  const conferirContexto = () => {
    if (!perdidoNaCriacao) return;
    o.canvas.removeEventListener('webglcontextlost', aoPerderNaCriacao);
    renderer.dispose();
    throw new Error('contexto WebGL perdido durante a criação da stage');
  };

  let fator = 1;
  const aplicarTamanho = () => {
    renderer.setPixelRatio(dprLimitado(devicePixelRatio, o.mobile, fator));
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };

  // ── cena da GPU ────────────────────────────────────────────────────────────────────────
  const cena = new Scene();
  const camera = new PerspectiveCamera(28, innerWidth / innerHeight, 1, 500);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(o.urlModelo);
  await ceder();
  conferirContexto();
  const limparLuz = iluminar(cena, renderer);
  await ceder();
  const mats = aplicarPaleta(gltf.scene);
  const anel: MeshStandardMaterial | null = mats.get('luz-roxa') ?? null;
  // Uma coisa roxa por viewport (revisão do design): no cap. 01 o roxo é o glow de fundo (.story-brilho, a luz
  // do clímax). Na stage, os aros dos hubs acendem em --green-hi. Os posters offline mantêm o aro roxo: lá
  // não há glow, então continua sendo o único roxo da tela.
  anel?.emissive.copy(colorDoToken('--green-hi'));
  const rig: RigExplosao = montarRig(gltf.scene);
  cena.add(rig.pivo);

  // Callouts: card fixo (CSS) + ponto e linha-guia que seguem a âncora projetada da peça.
  interface Callout {
    el: HTMLElement;
    parte: ParteRig;
    ponto: HTMLElement | null;
    linha: HTMLElement | null;
    card: HTMLElement | null;
    /** origem do li no palco e ponto de saída da linha (no li), medidos no resize */
    lx: number;
    ly: number;
    ax: number;
    ay: number;
  }
  const etiquetas: Callout[] = o.etiquetas.flatMap((el) => {
    const parte = rig.partes.find((p) => p.nome === el.dataset['parte']);
    if (!parte) return [];
    return [{ el, parte, ponto: el.querySelector<HTMLElement>('.etiqueta__ponto'), linha: el.querySelector<HTMLElement>('.etiqueta__linha'), card: el.querySelector<HTMLElement>('[data-etiqueta-card]'), lx: 0, ly: 0, ax: 0, ay: 0 }];
  });
  let geometriaSuja = true;
  // um só critério de "estreito" para enquadrar e distribuir (o mesmo do CSS): ver MQ_PALCO_ESTREITO
  const mqEstreita = matchMedia(MQ_PALCO_ESTREITO);
  // Faixa livre do palco para a GPU (ver aplicarBanda). Medida no resize.
  let bandaTopo = 0;
  let bandaAlt = 1;
  const medirEtiquetas = () => {
    const ph = o.palco.clientHeight;
    const estreita = mqEstreita.matches;
    ({ topo: bandaTopo, alt: bandaAlt } = aplicarBanda(o.palco, estreita));
    const pw = o.palco.clientWidth;
    distribuirSemCruzar(pw, ph, estreita);
    const meioX = pw / 2;
    for (const e of etiquetas) {
      e.lx = e.el.offsetLeft;
      e.ly = e.el.offsetTop;
      const c = e.card ?? e.el;
      const esquerda = e.lx < meioX;
      e.ax = esquerda ? c.offsetLeft + c.offsetWidth + 6 : c.offsetLeft - 6;
      e.ay = c.offsetTop + c.offsetHeight / 2;
    }
    geometriaSuja = false;
  };

  // ── vidro ──────────────────────────────────────────────────────────────────────────────
  const vidro = criarVidro();
  vidro.definirTaps(o.mobile ? 4 : 8);

  // Compila os shaders antes do 1º quadro (KHR_parallel_shader_compile quando houver), cedendo entre as cenas:
  // sem isso a compilação cai no primeiro quadro do scroll e vira um quadro de 250–1000 ms.
  rig.aplicar(0, anel);
  await renderer.compileAsync(cena, camera);
  await ceder();
  await vidro.compilar(renderer);
  await ceder();
  // Aquecimento: um render de cada cena com o canvas ainda invisível (opacity 0). O ANGLE/D3D11 só cria
  // pipelines e sobe buffers/ambiente no 1º draw; sem isto, a entrada no capítulo 01 custava ~250 ms.
  // (a câmera precisa enquadrar o modelo: com frustum culling, uma câmera na origem não desenharia nada)
  renderer.setSize(innerWidth, innerHeight, false);
  camera.position.set(0, 4, 66);
  camera.lookAt(0, 0, 0);
  rig.pivo.updateMatrixWorld(true);
  renderer.render(cena, camera);
  await ceder();
  vidro.renderizar(renderer, 64, 64, 1, 0, new Vector2());
  vidro.compor(renderer, { x: 0, y: 0, w: 64, h: 64 }, innerWidth, innerHeight);
  renderer.clear();
  await ceder();
  const inclina = new Vector2();
  const alvoInclina = new Vector2();
  const aoPonteiro = (e: PointerEvent) => {
    alvoInclina.set((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  };

  // ── estado ─────────────────────────────────────────────────────────────────────────────
  let habilitado = true;
  let vidroAtivo = false;
  let gpuAtivo = false;
  let pendente = true;
  let rodando = false;
  let ultimoVidro = 0;
  let progresso = 0;
  const t0 = performance.now();
  const v = new Vector3();

  // FPS (M6): janela de 2 s de intervalos entre quadros desenhados
  const intervalos: number[] = [];
  let ultimoDesenho = 0;
  let quedas = 0;

  let cenaMedida: 'vidro' | 'gpu' = 'vidro';
  const medir = (agora: number, cena: 'vidro' | 'gpu') => {
    // cada amostra mede UMA cena: o shader do vidro (meta ≤ 30) ou a GPU no scroll (taxa da tela)
    if (cena !== cenaMedida) {
      cenaMedida = cena;
      intervalos.length = 0;
      ultimoDesenho = 0;
    }
    if (ultimoDesenho && agora - ultimoDesenho < 250) intervalos.push(agora - ultimoDesenho);
    ultimoDesenho = agora;
    if (intervalos.length < 45) return;
    const ord = [...intervalos].sort((a, b) => a - b);
    const p90 = ord[Math.floor(ord.length * 0.9)]!;
    const fps = 1000 / (ord.reduce((a, b) => a + b, 0) / ord.length);
    intervalos.length = 0;
    o.aoMedirFPS?.(fps, renderer.getPixelRatio(), cenaMedida);
    // p90 acima de ~42 ms (< 24 fps; o vidro mira 30) rebaixa DPR × 0,8 (no máx. 3 vezes) e os taps do vidro
    if (p90 > 42 && quedas < 3) {
      quedas++;
      fator *= 0.8;
      vidro.definirTaps(quedas >= 2 ? 3 : 5);
      aplicarTamanho();
    }
  };

  /** Câmera da explosão: GPU centrada na faixa livre do palco, recuando até caber (ver desenharGPU). */
  const enquadrar = (w: number, h: number, topo: number, explosao: number) => {
    const estreita = mqEstreita.matches;
    const dx = estreita ? 0 : w * 0.04;
    const dy = bandaTopo + bandaAlt / 2 - h / 2;
    // a 66 de distância a GPU (montada ou explodida) ocupa ~52% da altura da tela
    const recuo = Math.max(1, (estreita ? 1.75 : 1.5) / (w / h), (0.52 * h) / bandaAlt);
    camera.setViewOffset(w, h, -dx, -(topo + dy), w, h);
    camera.position.set(0, 4 - 2 * explosao, (66 + 14 * explosao) * recuo);
    camera.lookAt(0, 0, 0);
  };

  /**
   * Linhas-guia sem cruzamento: em ordem fixa (01–04 | 05–08) elas se cruzavam (a peça 01 fica no meio da
   * GPU explodida, a 08 na ponta). Cada etiqueta vai para a vaga (coluna e linha) que não cruza as outras,
   * calculada na pose de leitura (explosão completa), na criação e no resize. A ordem do DOM/leitor não muda.
   * Janela larga: 4 linhas na faixa livre ao lado da GPU. Janela estreita: 4 linhas embaixo da GPU.
   */
  function distribuirSemCruzar(pw: number, ph: number, estreita: boolean) {
    const etqH = 4 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
    const cards = etiquetas.map((e) => {
      const c = e.card ?? e.el;
      return { w: c.offsetWidth, h: c.offsetHeight };
    });
    const pad = Math.min(...etiquetas.map((e) => e.el.offsetLeft));
    const pose = rig.aplicar(0.9, null);
    enquadrar(innerWidth, innerHeight, 0, pose.explosao);
    rig.pivo.updateMatrixWorld(true);
    const alvos: P2[] = etiquetas.map((e) => {
      v.copy(e.parte.ancora);
      e.parte.obj.localToWorld(v);
      v.project(camera);
      return ndcParaTela(v.x, v.y, innerWidth, innerHeight);
    });
    const vagas = distribuirEtiquetas(alvos, (i, vg) => {
      const c = cards[i]!;
      // mesmas fórmulas do CSS (Cap01Explosao.astro): topo da vaga + meio do card do nome
      const topoVaga = estreita ? ph * (0.65 + 0.065 * vg.linha) : bandaTopo + ((bandaAlt - etqH) * vg.linha) / 3;
      const y = topoVaga + c.h / 2;
      return [vg.lado === 'e' ? pad + c.w + 6 : pw - pad - c.w - 6, y];
    });
    etiquetas.forEach((e, i) => {
      e.el.dataset['lado'] = vagas[i]!.lado;
      e.el.style.setProperty('--slot', String(vagas[i]!.linha));
    });
  }

  const desenharGPU = (w: number, h: number, topo: number) => {
    if (topo > h || topo < -h) {
      if (o.brilho) o.brilho.style.opacity = '0';
      return false;
    }
    // a imagem acompanha o palco (sobe/desce com ele) e fica um pouco abaixo/à direita do título
    // Janela larga: GPU abaixo do bloco de título/apoio (~1/3 do palco), com respiro, um pouco à direita.
    // Janela estreita (< 800 px, com mouse): GPU no meio, entre o título e as etiquetas (que ficam embaixo).
    // A GPU fica centrada na faixa livre do palco (abaixo do título/apoio) e a câmera recua até ela caber:
    // na altura (janelas baixas, ex.: 1024×700) e na largura (janelas mais altas que largas).
    const pose = rig.aplicar(progresso, anel);
    enquadrar(w, h, topo, pose.explosao);
    rig.pivo.updateMatrixWorld(true);
    renderer.render(cena, camera);

    // brilho roxo some junto com o palco quando ele sai da tela
    const visivel = 1 - Math.min(1, Math.abs(topo) / h);
    if (o.brilho) o.brilho.style.opacity = (pose.climax * visivel).toFixed(3);
    for (const e of etiquetas) {
      v.copy(e.parte.ancora);
      e.parte.obj.localToWorld(v);
      v.project(camera);
      const [sx, sy] = ndcParaTela(v.x, v.y, w, h);
      // coordenadas no li: palco → li
      const px = sx - e.lx;
      const py = sy - topo - e.ly;
      const k = progressoParte(pose.explosao, e.parte.coreo.atraso + 0.05, 0.3);
      e.el.style.opacity = k.toFixed(3);
      if (k <= 0) continue;
      if (e.ponto) e.ponto.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      if (e.linha) {
        const ddx = px - e.ax;
        const ddy = py - e.ay;
        const len = Math.hypot(ddx, ddy);
        const ang = Math.atan2(ddy, ddx);
        e.linha.style.transform = `translate3d(${e.ax.toFixed(1)}px, ${e.ay.toFixed(1)}px, 0) rotate(${ang.toFixed(4)}rad) scaleX(${len.toFixed(1)})`;
      }
    }
    return true;
  };

  /** Shader do vidro (≤ 30 fps) + composição na posição atual (todo quadro em que algo mudou). */
  const desenharVidro = (w: number, h: number, agora: number, r: DOMRect, shader: boolean) => {
    if (r.bottom < 0 || r.top > h) return false;
    if (shader) {
      inclina.lerp(alvoInclina, 0.08);
      vidro.renderizar(renderer, r.width, r.height, renderer.getPixelRatio(), (agora - t0) / 1000, inclina);
    }
    vidro.compor(renderer, { x: r.left, y: r.top, w: r.width, h: r.height }, w, h);
    return true;
  };

  const tick = (agora: number) => {
    if (!habilitado || (!vidroAtivo && !gpuAtivo)) return parar();
    // O shader do vidro anima a ≤ 30 fps. A tela só é redesenhada quando algo mudou: scroll/scrub (na taxa
    // da tela: GPU e posição do vidro acompanham o conteúdo) ou um quadro novo do shader.
    const shaderVidro = vidroAtivo && agora - ultimoVidro >= QUADRO_MS - 1;
    if (!pendente && !shaderVidro) return;
    // cadência fixa de 33,3 ms (média ≤ 30 fps mesmo com jitter do rAF); se atrasou mais de um quadro, recomeça
    if (shaderVidro) ultimoVidro = agora - ultimoVidro > 2 * QUADRO_MS ? agora : ultimoVidro + QUADRO_MS;
    pendente = false;
    const w = innerWidth;
    const h = innerHeight;
    // Todas as leituras de layout primeiro (o layout está limpo no início do quadro), depois só escritas
    // (transform/opacity das etiquetas): nada de layout forçado leitura→escrita→leitura dentro do quadro.
    if (gpuAtivo && geometriaSuja) medirEtiquetas();
    const topo = gpuAtivo ? o.palco.getBoundingClientRect().top : 0;
    const rVidro = vidroAtivo ? o.ancoraVidro.getBoundingClientRect() : null;
    renderer.clear();
    if (gpuAtivo) desenharGPU(w, h, topo);
    if (rVidro) desenharVidro(w, h, agora, rVidro, shaderVidro);
    // Com o vidro na tela, mede os quadros do shader (meta ≤ 30); sem ele, os quadros da GPU no scroll.
    // Pausas > 250 ms não contam.
    if (vidroAtivo ? shaderVidro : gpuAtivo) medir(agora, vidroAtivo ? 'vidro' : 'gpu');
    if (!vidroAtivo) parar();
  };

  function iniciar() {
    if (rodando || !habilitado) return;
    rodando = true;
    renderer.setAnimationLoop(tick);
  }
  function parar() {
    if (!rodando) return;
    rodando = false;
    renderer.setAnimationLoop(null);
  }
  const pedir = () => {
    pendente = true;
    if (gpuAtivo || vidroAtivo) iniciar();
  };

  // a GPU e a posição do vidro seguem o conteúdo: redesenha no próximo quadro (o shader continua ≤ 30 fps)
  const aoScroll = () => {
    if (gpuAtivo || vidroAtivo) pedir();
  };
  // A busca das vagas das etiquetas custa ~30 ms: no arraste da janela, remede só 150 ms depois do último
  // resize (no meio tempo valem as vagas anteriores, com as posições em % do CSS).
  let timerMedida = 0;
  const agendarMedida = () => {
    clearTimeout(timerMedida);
    timerMedida = window.setTimeout(() => {
      medirEtiquetas();
      pedir();
    }, 150);
  };
  const aoResize = () => {
    aplicarTamanho();
    agendarMedida();
    pedir();
  };

  const vigia = vigiarCapitulos({
    alvos: [o.abertura, o.explosao],
    aoMudar: ({ visiveis, ativo }) => {
      vidroAtivo = ativo && visiveis.has('abertura');
      gpuAtivo = ativo && visiveis.has('explosao');
      if (!gpuAtivo && o.brilho) o.brilho.style.opacity = '0';
      o.canvas.classList.toggle('is-ativo', habilitado && (vidroAtivo || gpuAtivo));
      if (vidroAtivo || gpuAtivo) pedir();
      else {
        parar();
        renderer.clear();
      }
    },
  });

  const aoContextoPerdido = (e: Event) => {
    e.preventDefault();
    parar();
    for (const et of etiquetas) et.el.style.removeProperty('opacity');
    o.explosao.classList.remove('is-3d');
    o.abertura.classList.remove('is-3d');
    o.canvas.classList.remove('is-ativo');
    if (o.brilho) o.brilho.style.opacity = '0';
    o.aoPerderContexto?.();
  };
  conferirContexto();
  o.canvas.removeEventListener('webglcontextlost', aoPerderNaCriacao);
  o.canvas.addEventListener('webglcontextlost', aoContextoPerdido);

  aplicarTamanho();
  addEventListener('scroll', aoScroll, { passive: true });
  addEventListener('resize', aoResize, { passive: true });
  addEventListener('pointermove', aoPonteiro, { passive: true });
  o.explosao.classList.add('is-3d');
  o.abertura.classList.add('is-3d');
  // mede o layout e escolhe as vagas das etiquetas já agora (cap. 01 ainda fora da tela), e não no
  // 1º quadro do scroll: a busca das vagas sem cruzamento custa ~30 ms
  medirEtiquetas();
  pedir();

  return {
    definirExplosao(p) {
      progresso = p;
      pedir();
    },
    remedir() {
      agendarMedida();
    },
    definirHabilitado(sim) {
      habilitado = sim;
      // estático (lite/reduce): a lista de peças volta a ser texto normal, sem opacidade/transform da stage
      if (!sim) for (const e of etiquetas) e.el.style.removeProperty('opacity');
      o.explosao.classList.toggle('is-3d', sim);
      o.abertura.classList.toggle('is-3d', sim);
      if (!sim && o.brilho) o.brilho.style.opacity = '0';
      geometriaSuja = true;
      o.canvas.classList.toggle('is-ativo', sim && (vidroAtivo || gpuAtivo));
      if (sim) pedir();
      else {
        parar();
        renderer.clear();
      }
    },
    destruir() {
      parar();
      vigia.destruir();
      removeEventListener('scroll', aoScroll);
      removeEventListener('resize', aoResize);
      clearTimeout(timerMedida);
      removeEventListener('pointermove', aoPonteiro);
      o.canvas.removeEventListener('webglcontextlost', aoContextoPerdido);
      for (const e of etiquetas) e.el.style.removeProperty('opacity');
      o.explosao.classList.remove('is-3d');
      o.abertura.classList.remove('is-3d');
      o.canvas.classList.remove('is-ativo');
      vidro.descartar();
      limparLuz();
      renderer.dispose();
    },
  };
}
