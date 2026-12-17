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
import { dprLimitado, ndcParaTela, progressoParte } from './explode.ts';
import type { NomeParte } from './explode.ts';
import type { P2 } from './explode.ts';
import { criarVidro } from './glass.ts';
import { montarRig } from './gpu-explosao.ts';
import type { ParteRig, RigExplosao } from './gpu-explosao.ts';
import { iluminar } from './luzes.ts';
import { aplicarPaleta, colorDoToken } from './paleta.ts';

/** Lado fixo da etiqueta de cada peça (na pilha aberta, alterna de cima para baixo; o suporte fica na ponta esquerda). */
const LADO_PARTE: Partial<Record<NomeParte, 'e' | 'd'>> = {
  backplate: 'e',
  pcb: 'd',
  chips: 'e',
  heatpipes: 'd',
  bracket: 'e',
  heatsink: 'd',
  shroud: 'e',
  fan_3: 'd',
  fan_1: 'e',
  fan_2: 'd',
};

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
  /** Aparelho de toque: DPR ≤ 1,5 e menos taps no vidro (com mouse: DPR ≤ 2, mesmo em janela estreita). */
  mobile: boolean;
  urlModelo: string;
  /** Chamado com o FPS medido (M6). */
  aoMedirFPS?: (fps: number, dpr: number, cena: 'vidro' | 'gpu') => void;
  /** Contexto WebGL perdido em runtime (driver, aba em segundo plano, memória): o chamador volta ao poster. */
  aoPerderContexto?: () => void;
  /** Aparelho não aguenta (< ~14 fps mesmo depois de baixar DPR e taps 3 vezes): o chamador volta ao poster. */
  aoDesempenhoRuim?: () => void;
}

export interface Stage {
  /** Progresso da explosão do capítulo 01 (0–1; animado por tempo pelo explosao.ts). */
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
  // Cap. 01 sem brilho de fundo (pedido do usuário, 07/12/2026): na stage, os aros dos hubs acendem em --green-hi.
  anel?.emissive.copy(colorDoToken('--green-hi'));
  const rig: RigExplosao = montarRig(gltf.scene);
  cena.add(rig.pivo);

  // Callouts: card fixo (CSS) + linha-guia que seguem a âncora projetada da peça.
  interface Callout {
    el: HTMLElement;
    parte: ParteRig;
    seta: HTMLElement | null;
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
    return [{ el, parte, seta: el.querySelector<HTMLElement>('.etiqueta__seta'), linha: el.querySelector<HTMLElement>('.etiqueta__linha'), card: el.querySelector<HTMLElement>('[data-etiqueta-card]'), lx: 0, ly: 0, ax: 0, ay: 0 }];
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
    } else if (p90 > 70 && quedas >= 3) {
      // já no mínimo e ainda travando: melhor o poster parado que uma animação engasgada
      o.aoDesempenhoRuim?.();
    }
  };

  /** Câmera da explosão: GPU centrada na faixa livre do palco, recuando até caber (ver desenharGPU). */
  const enquadrar = (w: number, h: number, topo: number, explosao: number) => {
    const estreita = mqEstreita.matches;
    // placa centralizada na horizontal (as etiquetas ficam nas duas laterais)
    const dx = 0;
    const dy = bandaTopo + bandaAlt / 2 - h / 2;
    // a 66 de distância a GPU montada ocupa ~52% da altura da tela. A sanfona só cresce na vertical (~3× mais
    // alta aberta), então o recuo pela largura vale para a placa fechada e o pela altura acompanha a abertura.
    const recuoLargura = Math.max(1, (estreita ? 1.75 : 1.5) / (w / h));
    const recuoAltura = Math.max(1, (0.52 * h) / bandaAlt);
    const dist = Math.max(66 * recuoLargura, (66 + 46 * explosao) * recuoAltura);
    camera.setViewOffset(w, h, -dx, -(topo + dy), w, h);
    camera.position.set(0, 4 - 2 * explosao, dist);
    camera.lookAt(0, 0, 0);
  };

  /**
   * Etiquetas na altura da peça: na vista aberta (explosão completa) cada etiqueta fica no lado fixo da peça
   * (LADO_PARTE, alternando de cima para baixo) e na mesma altura dela, então a seta sai quase na horizontal e
   * chega na borda da peça daquele lado. Numa coluna, as etiquetas são empurradas para não se sobreporem.
   * Calculado na criação e no resize. Janela estreita: 2 colunas embaixo da GPU, em ordem de altura (--slot).
   * A ordem do DOM/leitor não muda.
   */
  function distribuirSemCruzar(_pw: number, ph: number, estreita: boolean) {
    // Palco estreito (celular): sem traços, cada peça tem um marcador numerado; a lista embaixo fica em ordem
    // (01–04 à esquerda, 05–08 à direita), como a legenda de um datasheet.
    if (estreita) {
      etiquetas.forEach((e, i) => {
        e.el.dataset['lado'] = i < 4 ? 'e' : 'd';
        e.el.style.setProperty('--slot', String(i % 4));
      });
      return;
    }
    const pose = rig.aplicar(1, null);
    enquadrar(innerWidth, innerHeight, 0, pose.explosao);
    rig.pivo.updateMatrixWorld(true);
    const itens = etiquetas.map((e) => {
      const lado = LADO_PARTE[e.parte.nome] ?? 'e';
      v.copy(lado === 'd' ? e.parte.ancoraD : e.parte.ancoraE);
      e.parte.obj.localToWorld(v);
      v.project(camera);
      const [, y] = ndcParaTela(v.x, v.y, innerWidth, innerHeight);
      const c = e.card ?? e.el;
      return { e, lado, y, meio: c.offsetTop + c.offsetHeight / 2, alt: e.el.offsetHeight };
    });
    for (const lado of ['e', 'd'] as const) {
      const col = itens.filter((x) => x.lado === lado).sort((a, b) => a.y - b.y);
      col.forEach((x, linha) => {
        x.e.el.dataset['lado'] = lado;
        x.e.el.style.setProperty('--slot', String(linha));
      });
      if (estreita) continue;
      // topo de cada etiqueta: o meio do nome na altura da peça; depois sem sobreposição e dentro da faixa
      const folga = 10;
      const tops = col.map((x) => x.y - x.meio);
      for (let i = 1; i < col.length; i++) tops[i] = Math.max(tops[i]!, tops[i - 1]! + col[i - 1]!.alt + folga);
      const limite = ph - 16;
      for (let i = col.length - 1; i >= 0; i--) {
        const max = i === col.length - 1 ? limite - col[i]!.alt : tops[i + 1]! - col[i]!.alt - folga;
        tops[i] = Math.min(tops[i]!, max);
      }
      for (let i = 0; i < col.length; i++) tops[i] = Math.max(tops[i]!, bandaTopo - 8);
      col.forEach((x, i) => x.e.el.style.setProperty('--etq-top', `${tops[i]!.toFixed(0)}px`));
    }
  }

  const desenharGPU = (w: number, h: number, topo: number) => {
    if (topo > h || topo < -h) return false;
    // a imagem acompanha o palco (sobe/desce com ele) e fica um pouco abaixo/à direita do título
    // Janela larga: GPU abaixo do bloco de título/apoio (~1/3 do palco), com respiro, um pouco à direita.
    // Janela estreita (< 800 px, com mouse): GPU no meio, entre o título e as etiquetas (que ficam embaixo).
    // A GPU fica centrada na faixa livre do palco (abaixo do título/apoio) e a câmera recua até ela caber:
    // na altura (janelas baixas, ex.: 1024×700) e na largura (janelas mais altas que largas).
    const pose = rig.aplicar(progresso, anel);
    enquadrar(w, h, topo, pose.explosao);
    rig.pivo.updateMatrixWorld(true);
    renderer.render(cena, camera);

    // Palco estreito (celular): as etiquetas ficam numa lista embaixo e cada peça ganha um marcador numerado
    // em cima dela (traços longos cruzando a GPU ficavam ilegíveis em 390 px).
    const marcadores = mqEstreita.matches;
    for (const e of etiquetas) {
      const lado = marcadores ? (LADO_PARTE[e.parte.nome] ?? 'e') : e.el.dataset['lado'];
      v.copy(lado === 'd' ? e.parte.ancoraD : e.parte.ancoraE);
      e.parte.obj.localToWorld(v);
      v.project(camera);
      const [sx, sy] = ndcParaTela(v.x, v.y, w, h);
      // coordenadas no li: palco → li
      const px = sx - e.lx;
      const py = sy - topo - e.ly;
      const k = progressoParte(pose.explosao, e.parte.coreo.atraso + 0.05, 0.3);
      e.el.style.opacity = k.toFixed(3);
      if (k <= 0) continue;
      if (marcadores) {
        if (e.seta) e.seta.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
        continue;
      }
      // traço sem ponta: linha do card até a peça, passando um pouco da âncora para tocar o componente
      const ddx = px - e.ax;
      const ddy = py - e.ay;
      const len = Math.hypot(ddx, ddy);
      const ang = Math.atan2(ddy, ddx);
      // um só elemento girado na borda do card; a linha estica até a peça (a âncora já fica dentro do contorno dela)
      if (e.seta) e.seta.style.transform = `translate3d(${e.ax.toFixed(1)}px, ${e.ay.toFixed(1)}px, 0) rotate(${ang.toFixed(4)}rad)`;
      if (e.linha) e.linha.style.transform = `scaleX(${((len + 4) / 100).toFixed(4)})`;
    }
    return true;
  };

  /**
   * A GPU da abertura (poster) inclina junto com a moldura de vidro: os mesmos ângulos do shader (glass.ts:
   * M = rotY(a)·rotX(b), a caixa gira por M⁻¹), convertidos para o CSS (y para baixo: rotX troca de sinal),
   * e a mesma perspectiva (câmera a 2,4 com distância focal 2,0 × a altura da âncora).
   */
  const posterAbertura = o.abertura.querySelector<HTMLElement>('.abertura__figura .poster');
  const inclinarPoster = (r: DOMRect, tempo: number) => {
    if (!posterAbertura) return;
    const a = 0.22 * inclina.x + 0.06 * Math.sin(tempo * 0.35);
    const b = -0.18 * inclina.y + 0.05 * Math.cos(tempo * 0.27);
    posterAbertura.style.transform = `perspective(${(2 * r.height).toFixed(0)}px) rotateX(${b.toFixed(4)}rad) rotateY(${(-a).toFixed(4)}rad)`;
  };
  const soltarPoster = () => {
    if (posterAbertura) posterAbertura.style.removeProperty('transform');
  };

  /** Shader do vidro (≤ 30 fps) + composição na posição atual (todo quadro em que algo mudou). */
  const desenharVidro = (w: number, h: number, agora: number, r: DOMRect, shader: boolean) => {
    if (r.bottom < 0 || r.top > h) return false;
    if (shader) {
      inclina.lerp(alvoInclina, 0.08);
      const tempo = (agora - t0) / 1000;
      vidro.renderizar(renderer, r.width, r.height, renderer.getPixelRatio(), tempo, inclina);
      inclinarPoster(r, tempo);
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
    soltarPoster();
    o.canvas.classList.remove('is-ativo');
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
      geometriaSuja = true;
      o.canvas.classList.toggle('is-ativo', sim && (vidroAtivo || gpuAtivo));
      if (sim) pedir();
      else {
        parar();
        renderer.clear();
        soltarPoster();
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
      soltarPoster();
      o.canvas.classList.remove('is-ativo');
      vidro.descartar();
      limparLuz();
      renderer.dispose();
    },
  };
}
