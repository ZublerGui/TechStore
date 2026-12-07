// Página de renderização OFFLINE (roda no Chromium do Playwright, chamada por build-assets.ts).
// Nunca é importada por código de página do site. Dono: motion.
import {
  Box3,
  NeutralToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { Object3D } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { contarTriangulos, criarGPU } from '../gpu-model.ts';
import { montarRig } from '../gpu-explosao.ts';
import { iluminar } from '../luzes.ts';
import { criarMontagem } from '../montagem-cena.ts';
import { aplicarPaleta } from '../paleta.ts';
import { PARTES } from '../explode.ts';

const canvas = document.createElement('canvas');
document.body.append(canvas);
const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.outputColorSpace = SRGBColorSpace;
renderer.toneMapping = NeutralToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setPixelRatio(1);

function paraBase64(buf: ArrayBuffer): string {
  let s = '';
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

function quadro(cena: Scene, camera: PerspectiveCamera | OrthographicCamera, w: number, h: number): string {
  renderer.setSize(w, h, false);
  if (camera instanceof PerspectiveCamera) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  renderer.render(cena, camera);
  return canvas.toDataURL('image/png');
}

/** Cena da GPU (mesma iluminação e câmera da stage do capítulo 01). */
function cenaGPU(p: number, deitada: boolean) {
  const cena = new Scene();
  iluminar(cena, renderer);
  const gpu = criarGPU();
  const rig = montarRig(gpu, { deitada });
  cena.add(rig.pivo);
  const anel = (() => {
    let m: import('three').MeshStandardMaterial | null = null;
    gpu.traverse((o) => {
      const mat = (o as Object3D & { material?: import('three').MeshStandardMaterial }).material;
      if (mat?.name === 'luz-roxa') m = mat;
    });
    return m;
  })();
  const pose = rig.aplicar(p, anel);
  const camera = new PerspectiveCamera(28, 4 / 3, 1, 500);
  // poster da vista explodida um pouco mais perto que a stage (sem o título ao lado, sobra margem)
  // deitada e aberta em sanfona a placa fica bem mais alta: recua mais
  const dist = deitada ? 58 + 36 * pose.explosao : 56 + 12 * pose.explosao;
  camera.position.set(0, 6, dist);
  camera.lookAt(new Vector3(0, 0, 0));
  return { cena, camera };
}

const api = {
  /** GLB bruto (antes do gltfpack) em base64 + métricas. */
  async exportarGLB(): Promise<{ base64: string; triangulos: number; partes: string[] }> {
    const gpu = criarGPU();
    const triangulos = contarTriangulos(gpu);
    const exp = new GLTFExporter();
    const glb = (await exp.parseAsync(gpu, { binary: true })) as ArrayBuffer;
    const partes = PARTES.filter((n) => gpu.getObjectByName(n));
    return { base64: paraBase64(glb), triangulos, partes };
  },

  /** Carrega um GLB (já empacotado) e confere nomes, triângulos e instancing. */
  async conferirGLB(url: string): Promise<{ partes: string[]; faltando: string[]; triangulos: number; instanced: number }> {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(url);
    aplicarPaleta(gltf.scene);
    const partes = PARTES.filter((n) => gltf.scene.getObjectByName(n));
    let triangulos = 0;
    let instanced = 0;
    gltf.scene.traverse((o) => {
      const g = (o as import('three').Mesh).geometry;
      if (!g) return;
      const base = (g.index ? g.index.count : g.attributes['position']!.count) / 3;
      const n = (o as import('three').InstancedMesh).isInstancedMesh ? (o as import('three').InstancedMesh).count : 1;
      if (n > 1) instanced++;
      triangulos += base * n;
    });
    return { partes, faltando: PARTES.filter((n) => !partes.includes(n)), triangulos, instanced };
  },

  /** `deitada`: vista do capítulo 01 (placa na horizontal); `false`: vista 3/4 do poster da abertura. */
  posterGPU(p: number, w: number, h: number, deitada = true): string {
    const { cena, camera } = cenaGPU(p, deitada);
    renderer.setClearColor(0x000000, 0);
    return quadro(cena, camera, w, h);
  },

  _montagem: null as ReturnType<typeof criarMontagem> | null,

  quadroMontagem(t: number, w: number, h: number): string {
    if (!api._montagem) {
      api._montagem = criarMontagem(criarGPU());
      iluminar(api._montagem.cena, renderer);
    }
    api._montagem.definir(t);
    return quadro(api._montagem.cena, api._montagem.camera, w, h);
  },

  caixaGPU(): number[] {
    const b = new Box3().setFromObject(criarGPU());
    return [...b.min.toArray(), ...b.max.toArray()];
  },
};

(window as unknown as { __ativos: typeof api }).__ativos = api;
document.title = 'pronto';
