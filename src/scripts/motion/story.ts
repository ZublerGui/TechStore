// Entrada da scroll story (home). Dono: motion. Pequeno de propósito: decide o modo e só então importa o resto.
//   lite     → nada de GSAP/three; fades e a "explosão" do poster só em CSS (story.css), sem pin.
//              Só com reduced-motion ou aparelho fraco (device.ts). Celular comum anima e recebe o 3D.
//   completo → import('./completo.ts') (GSAP + ScrollTrigger + SplitText); o three vem depois do LCP.
// Parâmetros de teste (QA): ?motion=lite | ?motion=completo (força, inclusive em headless/SwiftShader) · ?fps (M6).
import { avaliarAparelho, lerSinais, MQ_REDUZIR, MQ_TOQUE } from './device.ts';
import { lcpPronto } from './after-lcp.ts';

const params = new URLSearchParams(location.search);
const forcado = params.get('motion');
const raiz = document.documentElement;
let completoPedido = false;

/** Decide o modo agora. Roda na carga e de novo quando o reduced-motion muda. */
function aplicar(): void {
  const avaliacao = avaliarAparelho(lerSinais());
  const lite = forcado === 'lite' ? true : forcado === 'completo' ? false : avaliacao.lite;
  raiz.dataset['motion'] = lite ? 'lite' : 'completo';
  if (avaliacao.motivos.length) raiz.dataset['motionMotivos'] = avaliacao.motivos.join(' ');
  else delete raiz.dataset['motionMotivos'];

  // lite → completo sem recarregar (reduced-motion desligado): o módulo completo só é baixado na 1ª vez que precisar. Daí em diante o
  // gsap.matchMedia dele cuida das trocas nos dois sentidos (estático ↔ animado).
  if (!lite && !completoPedido) {
    completoPedido = true;
    // Celular/tablet (CPU mais fraca): o GSAP só chega depois do LCP e com a thread ociosa, para não disputar a
    // carga com a busca (INP). Lá o título já nasce parado (sem SplitText), então nada "pisca" ao chegar.
    const quando = matchMedia(MQ_TOQUE).matches ? lcpPronto().then(ocioso) : Promise.resolve();
    void quando
      .then(() => import('./completo.ts'))
      .then((m) => m.iniciar({ forcado: forcado === 'completo' }));
  }
}

function ocioso(): Promise<void> {
  return new Promise((r) => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => r(), { timeout: 2000 });
    else setTimeout(r, 300);
  });
}

aplicar();
if (!forcado) matchMedia(MQ_REDUZIR).addEventListener('change', aplicar);

if (params.has('fps')) {
  void import('./fps.ts').then((m) => m.iniciarMedidor());
}
