// Entrada da scroll story (home). Dono: motion. Pequeno de propósito: decide o modo e só então importa o resto.
//   lite     → nada de GSAP/three; fades só em CSS (story.css), posters estáticos, sem pin.
//   completo → import('./completo.ts') (GSAP + ScrollTrigger + SplitText); o three vem depois do LCP.
// Parâmetros de teste (QA): ?motion=lite | ?motion=completo (força, inclusive em headless/SwiftShader) · ?fps (M6).
import { avaliarAparelho, lerSinais, MQ_ESTREITO, MQ_REDUZIR } from './device.ts';

const params = new URLSearchParams(location.search);
const forcado = params.get('motion');
const raiz = document.documentElement;
let completoPedido = false;

/** Decide o modo agora. Roda na carga e de novo quando a largura/tipo de ponteiro ou o reduced-motion mudam. */
function aplicar(): void {
  const avaliacao = avaliarAparelho(lerSinais());
  const lite = forcado === 'lite' ? true : forcado === 'completo' ? false : avaliacao.lite;
  raiz.dataset['motion'] = lite ? 'lite' : 'completo';
  if (avaliacao.motivos.length) raiz.dataset['motionMotivos'] = avaliacao.motivos.join(' ');
  else delete raiz.dataset['motionMotivos'];

  // lite → completo sem recarregar: o módulo completo só é baixado na 1ª vez que precisar. Daí em diante o
  // gsap.matchMedia dele cuida das trocas nos dois sentidos (estático ↔ animado).
  if (!lite && !completoPedido) {
    completoPedido = true;
    void import('./completo.ts').then((m) => m.iniciar({ forcado: forcado === 'completo' }));
  }
}

aplicar();
if (!forcado) {
  for (const mq of [MQ_ESTREITO, MQ_REDUZIR]) matchMedia(mq).addEventListener('change', aplicar);
}

if (params.has('fps')) {
  void import('./fps.ts').then((m) => m.iniciarMedidor());
}
