// Capítulo 02: sequência de quadros em canvas 2D com pin + scrub (equivalente ao helper imageSequence do GSAP,
// mas com pré-carregador próprio: o helper só tem onload no 1º quadro). Dono: motion.
// Baixa UM formato (AVIF, ou WebP se o navegador não decodifica AVIF) e UM conjunto (d ou m), e só quando o
// capítulo chega perto. Desenha só quando o índice muda.
import { gsap } from './gsap.ts';
import type { Condicoes } from './gsap.ts';
import { quandoPerto } from './lifecycle.ts';
import { cobrir, escolherConjunto, etapaAtual, indiceQuadro, quadroDisponivel, urlsQuadros } from './sequencia.ts';
import type { Formato } from './sequencia.ts';

// AVIF 1×1 (281 bytes, gerado com sharp). Decodificado de um Blob: não depende de img-src data: na CSP.
const AVIF_1PX =
  'AAAAHGZ0eXBhdmlmAAAAAG1pZjFhdmlmbWlhZgAAANZtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAAA+gABAAAAAAAAAB8AAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABhdjAxAAAAAA5waXRtAAAAAAABAAAAVmlwcnAAAAA4aXBjbwAAAAxhdjFDgSACAAAAABRpc3BlAAAAAAAAAAEAAAABAAAAEHBpeGkAAAAAAwgICAAAABZpcG1hAAAAAAAAAAEAAQOBAgMAAAAnbWRhdBIACgc4AAaQENBpMhIZQmMEw88880EgAJBAyRxhQr4=';

let formato: Promise<Formato> | null = null;
function detectarFormato(): Promise<Formato> {
  formato ??= (async () => {
    try {
      const bytes = Uint8Array.from(atob(AVIF_1PX), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/avif' }));
      const ok = bmp.width === 1;
      bmp.close();
      return ok ? 'avif' : 'webp';
    } catch {
      return 'webp';
    }
  })();
  return formato;
}

interface Estado {
  imagens: HTMLImageElement[];
  carregados: boolean[];
  pronto: boolean;
  iniciado: boolean;
}
const estado: Estado = { imagens: [], carregados: [], pronto: false, iniciado: false };

/**
 * Quem redesenha quando um quadro chega. O pré-carregamento roda uma vez só (módulo), mas o gsap.matchMedia
 * recria o capítulo a cada troca de condição: cada contexto substitui este callback e o cleanup o zera, para
 * um contexto antigo nunca desenhar com estado velho nem repor `is-atual` num passo antigo.
 */
let aoQuadroAtual: ((i: number) => void) | null = null;

async function precarregar(secao: HTMLElement): Promise<void> {
  if (estado.iniciado) return;
  estado.iniciado = true;
  const n = Number(secao.dataset['quadros'] ?? 0);
  const base = secao.dataset['base'] ?? '';
  const preloader = secao.querySelector<HTMLElement>('[data-preloader]');
  const barra = preloader?.querySelector('progress');
  const texto = preloader?.querySelector<HTMLElement>('[data-preloader-texto]');
  const quadro = secao.querySelector<HTMLElement>('.montagem__quadro');
  if (!n || !quadro) return;

  const fmt = await detectarFormato();
  const conjunto = escolherConjunto(quadro.clientWidth, devicePixelRatio);
  const urls = urlsQuadros(base, conjunto, fmt, n);
  estado.carregados = urls.map(() => false);
  if (preloader) preloader.hidden = false;

  let feitos = 0;
  let ultimoAnunciado = -1;
  const progresso = () => {
    const pct = Math.round((feitos / n) * 100);
    if (barra) barra.value = pct;
    // anuncia em passos de 25% (aria-live do role=status) para não inundar o leitor de tela
    const passo = Math.floor(pct / 25) * 25;
    if (texto && passo !== ultimoAnunciado) {
      ultimoAnunciado = passo;
      texto.textContent = pct >= 100 ? 'Quadros carregados' : `Carregando quadros: ${passo}%`;
    }
  };

  // ordem: 1º, último, depois intercalado (o scrub já tem quadros espalhados enquanto o resto chega)
  const ordem = [0, n - 1, ...Array.from({ length: n }, (_, i) => i).filter((i) => i % 4 === 0 && i !== 0 && i !== n - 1)];
  for (let i = 0; i < n; i++) if (!ordem.includes(i)) ordem.push(i);

  let cursor = 0;
  const trabalhador = async () => {
    while (cursor < ordem.length) {
      const i = ordem[cursor++]!;
      const img = new Image();
      img.decoding = 'async';
      img.src = urls[i]!;
      try {
        await img.decode();
        estado.imagens[i] = img;
        estado.carregados[i] = true;
        aoQuadroAtual?.(i);
      } catch {
        /* quadro falhou: o scrub usa o vizinho mais próximo */
      }
      feitos++;
      progresso();
    }
  };
  await Promise.all(Array.from({ length: 6 }, trabalhador));
  estado.pronto = true;
  if (preloader) preloader.hidden = true;
}

export function montagem(_c: Condicoes, estatico: boolean): (() => void) | void {
  const secao = document.querySelector<HTMLElement>('[data-capitulo="montagem"]');
  const palco = secao?.querySelector<HTMLElement>('[data-palco-montagem]');
  const cv = secao?.querySelector<HTMLCanvasElement>('[data-canvas-montagem]');
  if (!secao || !palco || !cv) return;
  const canvas: HTMLCanvasElement = cv;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return;

  secao.classList.toggle('is-seq', !estatico);
  if (estatico) return; // estado final: poster do quadro final, sem pin
  secao.dataset['pin'] = 'sticky';

  const etapas = [...secao.querySelectorAll<HTMLElement>('.montagem__etapas li')];
  const n = Number(secao.dataset['quadros'] ?? 0);
  let atual = -1;
  let desenhado = -1;
  let p = 0;

  const dimensionar = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    desenhado = -1;
    desenhar();
  };

  function desenhar() {
    const i = quadroDisponivel(indiceQuadro(p, n), estado.carregados);
    if (i < 0 || i === desenhado) return;
    const img = estado.imagens[i];
    if (!img) return;
    const [x, y, w, h] = cobrir(img.naturalWidth, img.naturalHeight, canvas.width, canvas.height);
    ctx!.drawImage(img, x, y, w, h);
    desenhado = i;
    canvas.classList.add('is-pronto');
    const e = etapaAtual(p);
    if (e !== atual) {
      etapas[atual]?.classList.remove('is-atual');
      etapas[e]?.classList.add('is-atual');
      atual = e;
    }
  }

  const ro = new ResizeObserver(dimensionar);
  ro.observe(canvas);

  const aoQuadro = (i: number) => {
    if (i === indiceQuadro(p, n) || desenhado < 0) {
      desenhado = -1;
      desenhar();
    }
  };
  aoQuadroAtual = aoQuadro;
  void quandoPerto(secao, '150%').then(() => precarregar(secao));

  const proxy = { p: 0 };
  const tween = gsap.fromTo(
    proxy,
    { p: 0 },
    {
      p: 1,
      ease: 'none',
      // "pin" = position: sticky no CSS (.is-seq): o gatilho é o capítulo inteiro (100svh + 200svh).
      // scrub: 1 (igual ao cap. 01): o índice do quadro anda suavizado, sem pular quadros num giro rápido.
      scrollTrigger: { trigger: secao, start: 'top top', end: 'bottom bottom', scrub: 1 },
      onUpdate: () => {
        p = proxy.p;
        desenhar();
      },
    },
  );

  return () => {
    if (aoQuadroAtual === aoQuadro) aoQuadroAtual = null;
    ro.disconnect();
    tween.scrollTrigger?.kill();
    tween.kill();
    etapas.forEach((e) => e.classList.remove('is-atual'));
    secao.classList.remove('is-seq');
    delete secao.dataset['pin'];
  };
}
