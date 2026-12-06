// Entrada da scroll story (home). Dono: motion. Pequeno de propósito: decide o modo e só então importa o resto.
//   lite     → nada de GSAP/three; fades só em CSS (story.css), posters estáticos, sem pin.
//   completo → import('./completo.ts') (GSAP + ScrollTrigger + SplitText); o three vem depois do LCP.
// Parâmetros de teste (QA): ?motion=lite | ?motion=completo (força, inclusive em headless/SwiftShader) · ?fps (M6).
import { avaliarAparelho, lerSinais } from './device.ts';

const params = new URLSearchParams(location.search);
const forcado = params.get('motion');
const avaliacao = avaliarAparelho(lerSinais());
const lite = forcado === 'lite' ? true : forcado === 'completo' ? false : avaliacao.lite;

const raiz = document.documentElement;
raiz.dataset['motion'] = lite ? 'lite' : 'completo';
if (avaliacao.motivos.length) raiz.dataset['motionMotivos'] = avaliacao.motivos.join(' ');

if (params.has('fps')) {
  void import('./fps.ts').then((m) => m.iniciarMedidor());
}

if (!lite) {
  void import('./completo.ts').then((m) => m.iniciar({ forcado: forcado === 'completo' }));
}
