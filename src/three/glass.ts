// Vidro em shader do capítulo 00 (M5). Dono: motion. GLSL (o build WebGPU/TSL passou de 250 KB gzip).
// Técnica: SDF de caixa arredondada (raymarch), dispersão por taps de IOR (o nº de taps é o controle de qualidade),
// aro por fresnel verde com UM hotspot roxo (o roxo do viewport do capítulo 00). Fundo refratado procedural
// (grade de blueprint + trilhas + luz verde por baixo): nada de textura baixada. O shader roda a ≤ 30 fps num alvo próprio; a composição na tela segue o scroll a cada quadro.
import { GLSL3, Mesh, NoBlending, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, UnsignedByteType, Vector2, Vector3, WebGLRenderTarget } from 'three';
import type { WebGLRenderer } from 'three';
import { corDoToken } from './paleta.ts';

const VERT = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
in vec2 vUv;
layout(location = 0) out highp vec4 cor;
uniform vec2 uTam;        // tamanho do quad em px
uniform float uTempo;
uniform vec2 uInclina;    // ponteiro (−1..1)
uniform int uTaps;
uniform vec3 uFundo, uVerde, uVerdeHi, uVerdeLo, uRoxo;

mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }

vec3 B; float R; mat3 M;
float sdCaixa(vec3 p){ vec3 q = abs(M * p) - B + R; return length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.) - R; }
vec3 normal(vec3 p){
  const vec2 k = vec2(1.,-1.); float h = 0.0015;
  return normalize(k.xyy*sdCaixa(p+k.xyy*h) + k.yyx*sdCaixa(p+k.yyx*h) + k.yxy*sdCaixa(p+k.yxy*h) + k.xxx*sdCaixa(p+k.xxx*h));
}

// fundo "PCB": grade de blueprint, trilhas e luz verde vinda de baixo
float linha(float x, float w){ return 1. - smoothstep(0., w, abs(x)); }
vec3 fundo(vec2 q){
  vec2 g = q * 9.;
  float grade = max(linha(fract(g.x)-.5, .035), linha(fract(g.y)-.5, .035)) * .35;
  vec2 g2 = q * 2.25;
  float grade2 = max(linha(fract(g2.x)-.5, .012), linha(fract(g2.y)-.5, .012));
  float tr = linha(q.y - .18*sin(q.x*2.3 + uTempo*.15) - .05, .01) + linha(q.x*0.6 + q.y - .4, .008);
  float luz = smoothstep(.9, -.7, q.y) * .55;
  vec3 c = uFundo;
  c += uVerdeLo * grade * .55 + uVerde * grade2 * .35 + uVerdeHi * tr * .5;
  c += uVerde * luz * .22;
  return c;
}

void main(){
  float asp = uTam.x / uTam.y;
  vec2 p = (vUv - .5) * vec2(asp, 1.);
  B = vec3(asp * .40, .40, .07); R = .055;
  M = rotY(.22*uInclina.x + .06*sin(uTempo*.35)) * rotX(-.18*uInclina.y + .05*cos(uTempo*.27));
  vec3 ro = vec3(0., 0., 2.4);
  vec3 rd = normalize(vec3(p, -2.0));
  float t = 0., dmin = 1e3; bool hit = false;
  for (int i = 0; i < 56; i++) {
    float d = sdCaixa(ro + rd * t);
    dmin = min(dmin, d);
    if (d < .0008) { hit = true; break; }
    t += d;
    if (t > 4.) break;
  }
  float px = 1.6 / uTam.y;
  if (!hit) {
    float a = 1. - smoothstep(0., px, dmin);
    if (a <= 0.) discard;
    cor = vec4(uVerdeHi * a * .6, a * .6);
    return;
  }
  vec3 pos = ro + rd * t;
  vec3 n = normal(pos);
  float fres = pow(1. - max(dot(n, -rd), 0.), 3.);

  // dispersão: N taps de IOR, cada um contribui para um "canal" espectral
  vec3 acc = vec3(0.), peso = vec3(0.);
  int taps = max(uTaps, 2);
  for (int i = 0; i < 16; i++) {
    if (i >= taps) break;
    float f = float(i) / float(taps - 1);
    float ior = mix(1.14, 1.26, f);
    vec3 rr = refract(rd, n, 1. / ior);
    vec2 q = pos.xy + rr.xy * .55;
    vec3 w = vec3(1. - smoothstep(0., .5, f), 1. - abs(f - .5) * 2., smoothstep(.5, 1., f));
    acc += fundo(q) * w;
    peso += w;
  }
  vec3 refr = acc / max(peso, vec3(1e-3));
  vec3 tinta = refr * .9 + uFundo * .25;

  // aro: verde, com UM hotspot roxo que gira devagar
  vec3 nl = M * n;
  float ang = atan(nl.y, nl.x);
  float hot = pow(max(cos(ang - uTempo * .4), 0.), 24.);
  vec3 aro = mix(uVerdeHi, uRoxo, hot);
  float borda = smoothstep(.55, 1., 1. - abs(nl.z));
  vec3 c = tinta + aro * (fres * 1.25 + borda * .55);
  // reflexo especular de cima
  c += vec3(.9) * pow(max(dot(reflect(rd, n), normalize(vec3(-.3, .8, .5))), 0.), 60.) * .5;
  float alfa = clamp(.82 + fres * .18, 0., 1.);
  cor = vec4(c * alfa, alfa);
}`;

export interface Vidro {
  /** Roda o shader (caro) no alvo próprio, no tamanho do retângulo em px CSS × dpr. A stage chama a ≤ 30 fps. */
  renderizar(renderer: WebGLRenderer, w: number, h: number, dpr: number, tempo: number, inclina: Vector2): void;
  /** Compõe o último quadro do shader na posição atual (px do viewport). Barato: a stage chama a cada quadro
   *  de tela, então o vidro acompanha o scroll na taxa da tela sem o shader passar de 30 fps. */
  compor(renderer: WebGLRenderer, rect: { x: number; y: number; w: number; h: number }, vw: number, vh: number): void;
  /** Pré-compila os dois programas no estado em que serão usados (alvo próprio e tela). */
  compilar(renderer: WebGLRenderer): Promise<void>;
  definirTaps(n: number): void;
  descartar(): void;
}

const VERT_COMPOR = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// copia o texel como está (o shader do vidro já escreveu cor pré-multiplicada em sRGB)
const FRAG_COMPOR = /* glsl */ `
in vec2 vUv;
layout(location = 0) out highp vec4 cor;
uniform sampler2D tVidro;
void main() { cor = texture(tVidro, vUv); }`;

export function criarVidro(): Vidro {
  // passo 1: shader → alvo (quad unitário que preenche o alvo inteiro)
  const cenaShader = new Scene();
  const camShader = new OrthographicCamera(-0.5, 0.5, 0.5, -0.5, -10, 10);
  const mat = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    // grava a saída (já pré-multiplicada) crua no alvo; a mistura com o fundo acontece no passo 2
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uTam: { value: new Vector2(1, 1) },
      uTempo: { value: 0 },
      uInclina: { value: new Vector2() },
      uTaps: { value: 8 },
      uFundo: { value: corVetor('--bg-1') },
      uVerde: { value: corVetor('--green') },
      uVerdeHi: { value: corVetor('--green-hi') },
      uVerdeLo: { value: corVetor('--green-lo') },
      uRoxo: { value: corVetor('--purple') },
    },
  });
  const geo = new PlaneGeometry(1, 1);
  const malhaShader = new Mesh(geo, mat);
  malhaShader.frustumCulled = false;
  cenaShader.add(malhaShader);
  const alvo = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: UnsignedByteType, generateMipmaps: false });

  // passo 2: alvo → tela, na posição atual da âncora
  const cena = new Scene();
  const camera = new OrthographicCamera(0, 1, 0, -1, -10, 10);
  const matCompor = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: VERT_COMPOR,
    fragmentShader: FRAG_COMPOR,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
    uniforms: { tVidro: { value: alvo.texture } },
  });
  const malha = new Mesh(geo, matCompor);
  malha.frustumCulled = false;
  cena.add(malha);

  const renderizar: Vidro['renderizar'] = (renderer, w, h, dpr, tempo, inclina) => {
    const lw = Math.max(1, Math.round(w * dpr));
    const lh = Math.max(1, Math.round(h * dpr));
    if (alvo.width !== lw || alvo.height !== lh) alvo.setSize(lw, lh);
    mat.uniforms['uTam']!.value.set(w, h);
    mat.uniforms['uTempo']!.value = tempo;
    mat.uniforms['uInclina']!.value.copy(inclina);
    const antes = renderer.getRenderTarget();
    renderer.setRenderTarget(alvo);
    renderer.clear();
    renderer.render(cenaShader, camShader);
    renderer.setRenderTarget(antes);
  };

  return {
    renderizar,
    compor(renderer, rect, vw, vh) {
      if (camera.right !== vw || camera.bottom !== -vh) {
        camera.right = vw;
        camera.bottom = -vh;
        camera.updateProjectionMatrix();
      }
      malha.scale.set(rect.w, rect.h, 1);
      malha.position.set(rect.x + rect.w / 2, -(rect.y + rect.h / 2), 0);
      renderer.render(cena, camera);
    },
    async compilar(renderer) {
      const antes = renderer.getRenderTarget();
      renderer.setRenderTarget(alvo);
      await renderer.compileAsync(cenaShader, camShader);
      renderer.setRenderTarget(antes);
      await renderer.compileAsync(cena, camera);
    },
    definirTaps(n) {
      mat.uniforms['uTaps']!.value = n;
    },
    descartar() {
      geo.dispose();
      mat.dispose();
      matCompor.dispose();
      alvo.dispose();
    },
  };
}

function corVetor(token: string): Vector3 {
  // o shader escreve direto no framebuffer (sem conversão de espaço de cor): usa o sRGB do token
  const [r, g, b] = corDoToken(token);
  return new Vector3(r / 255, g / 255, b / 255);
}
