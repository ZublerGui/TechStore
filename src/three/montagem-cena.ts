// Cena do capítulo 02 (Montagem), só offline: gabinete procedural sendo montado com a MESMA GPU do capítulo 01.
// Renderizada quadro a quadro por src/three/tools → public/sequences/montagem/. Dono: motion.
// Unidades ≈ cm. Gabinete mid-tower: X = profundidade (frente +X), Y = altura, Z = largura (lado aberto em +Z).
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  EdgesGeometry,
  ExtrudeGeometry,
  GridHelper,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  Scene,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp01, suave } from './explode.ts';
import { colorDoToken, criarMaterial } from './paleta.ts';
import type { NomeMaterial } from './paleta.ts';

const G = { prof: 44, alt: 46, larg: 22 } as const;

function caixa(w: number, h: number, d: number, x = 0, y = 0, z = 0): BufferGeometry {
  return new BoxGeometry(w, h, d).translate(x, y, z);
}

interface Peca {
  obj: Object3D;
  final: Vector3;
  de: Vector3;
  janela: [number, number];
}

export interface CenaMontagem {
  cena: Scene;
  camera: PerspectiveCamera;
  /** Define o quadro: t ∈ [0, 1]. */
  definir(t: number): void;
}

export function criarMontagem(gpu: Object3D): CenaMontagem {
  const cena = new Scene();
  cena.background = colorDoToken('--bg-0');
  const mats = new Map<NomeMaterial, MeshStandardMaterial>();
  const mat = (n: NomeMaterial) => {
    let m = mats.get(n);
    if (!m) mats.set(n, (m = criarMaterial(n)));
    return m;
  };

  // piso de blueprint
  const grade = new GridHelper(160, 40, colorDoToken('--green-deep'), colorDoToken('--bg-3'));
  grade.position.y = -G.alt / 2 - 0.6;
  cena.add(grade);

  const gabinete = new Group();
  cena.add(gabinete);

  // ── chassi: painéis + arestas que se "plotam" no início ───────────────────────────────
  const paineis = mergeGeometries([
    caixa(G.prof, G.alt, 0.3, 0, 0, -G.larg / 2), // bandeja da placa-mãe (fundo)
    caixa(G.prof, 0.3, G.larg, 0, G.alt / 2, 0), // topo
    caixa(G.prof, 0.3, G.larg, 0, -G.alt / 2, 0), // base
    caixa(0.3, G.alt, G.larg, -G.prof / 2, 0, 0), // traseira
  ]);
  gabinete.add(new Mesh(paineis, mat('grafite-1')));
  // frente: grade de ventilação
  const frente = new Shape();
  frente.moveTo(-G.larg / 2, -G.alt / 2);
  frente.lineTo(G.larg / 2, -G.alt / 2);
  frente.lineTo(G.larg / 2, G.alt / 2);
  frente.lineTo(-G.larg / 2, G.alt / 2);
  for (let i = 0; i < 14; i++) {
    const furo = new Shape();
    const y = -G.alt / 2 + 3 + i * 2.95;
    furo.moveTo(-G.larg / 2 + 2.5, y);
    furo.lineTo(G.larg / 2 - 2.5, y);
    furo.lineTo(G.larg / 2 - 2.5, y + 1.4);
    furo.lineTo(-G.larg / 2 + 2.5, y + 1.4);
    frente.holes.push(furo);
  }
  const frenteGeo = new ExtrudeGeometry(frente, { depth: 0.4, bevelEnabled: false }).rotateY(Math.PI / 2).translate(G.prof / 2, 0, 0);
  gabinete.add(new Mesh(frenteGeo, mat('grafite-3')));
  // shroud da fonte
  gabinete.add(new Mesh(caixa(G.prof - 0.6, 0.3, G.larg - 0.6, 0, -G.alt / 2 + 9.5, 0), mat('grafite-2')));

  const arestas = new EdgesGeometry(mergeGeometries([caixa(G.prof, G.alt, G.larg), caixa(G.prof - 0.6, 9.5, G.larg - 0.6, 0, -G.alt / 2 + 4.75, 0)]));
  const linhaMat = new LineBasicMaterial({ color: colorDoToken('--green-lo'), transparent: true });
  const linhas = new LineSegments(arestas, linhaMat);
  gabinete.add(linhas);
  const totalArestas = arestas.attributes['position']!.count;

  // fans frontais (anel acende verde no fim)
  const anelMat = criarMaterial('luz-verde');
  const fansFrente = new Group();
  for (let i = 0; i < 3; i++) {
    const y = 12 - i * 12;
    const hub = new CylinderGeometry(2, 2, 1, 24).rotateZ(Math.PI / 2).translate(G.prof / 2 - 1.6, y, 0);
    fansFrente.add(new Mesh(hub, mat('grafite-3')));
    fansFrente.add(new Mesh(new TorusGeometry(5.6, 0.18, 6, 48).rotateY(Math.PI / 2).translate(G.prof / 2 - 1.6, y, 0), anelMat));
  }
  gabinete.add(fansFrente);

  const pecas: Peca[] = [];
  const peca = (obj: Object3D, final: [number, number, number], de: [number, number, number], janela: [number, number]) => {
    obj.position.set(...final);
    gabinete.add(obj);
    pecas.push({ obj, final: new Vector3(...final), de: new Vector3(...de), janela });
  };

  // ── placa-mãe ATX ──────────────────────────────────────────────────────────────────────
  const mobo = new Group();
  mobo.add(new Mesh(caixa(30.5, 24.4, 0.16), mat('pcb')));
  mobo.add(new Mesh(caixa(4, 4, 0.5, 2, 5, 0.3), mat('grafite-4'))); // soquete
  mobo.add(new Mesh(mergeGeometries([caixa(8.6, 1.2, 0.9, -3.2, 3, 0.5), caixa(1.2, 8, 0.9, -8, 5.5, 0.5)]), mat('grafite-3'))); // dissipadores VRM
  mobo.add(new Mesh(mergeGeometries([caixa(13, 0.8, 0.8, -1, -2.6, 0.45), caixa(13, 0.8, 0.8, -1, -8.6, 0.45)]), mat('grafite-0'))); // slots PCIe
  mobo.add(new Mesh(mergeGeometries([0, 1, 2, 3].map((i) => caixa(0.6, 13, 0.7, 8.2 + i * 0.9, 4.5, 0.4))), mat('grafite-0'))); // slots RAM
  mobo.add(new Mesh(mergeGeometries([caixa(11, 0.06, 0.02, -2, -5.4, 0.1), caixa(0.06, 7, 0.02, 12.6, -4, 0.1), caixa(6, 0.06, 0.02, 6, -10.6, 0.1)]), mat('luz-verde')));
  peca(mobo, [-G.prof / 2 + 17.5, 7.6, -G.larg / 2 + 1], [-G.prof / 2 + 17.5, 7.6, 30], [0.1, 0.3]);

  // ── cooler a ar (torre) ────────────────────────────────────────────────────────────────
  const cooler = new Group();
  const aletas: BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) aletas.push(caixa(12, 0.1, 12, 0, -6 + i * 0.48, 0));
  cooler.add(new Mesh(mergeGeometries(aletas), mat('aletas')));
  cooler.add(new Mesh(caixa(12.4, 12.4, 2.4, 0, 0.2, -7.2), mat('grafite-2')));
  const coolerAnel = new Mesh(new TorusGeometry(5.4, 0.14, 6, 48).translate(0, 0.2, -8.45), anelMat);
  cooler.add(coolerAnel);
  cooler.rotation.y = Math.PI / 2;
  // posição sobre o soquete: placa em z = −10, soquete em (2, 5) local
  peca(cooler, [-G.prof / 2 + 17.5 + 2, 7.6 + 5, -G.larg / 2 + 7.6], [-G.prof / 2 + 19.5, 40, -G.larg / 2 + 7.6], [0.26, 0.42]);

  // ── memória RAM ×2 ─────────────────────────────────────────────────────────────────────
  for (let i = 0; i < 2; i++) {
    const ram = new Group();
    ram.add(new Mesh(caixa(0.5, 13.3, 3.4), mat('grafite-3')));
    ram.add(new Mesh(caixa(0.52, 13.3, 0.12, 0, 0, 1.75), mat('luz-verde')));
    const x = -G.prof / 2 + 17.5 + 8.2 + i * 1.8;
    peca(ram, [x, 7.6 + 4.5, -G.larg / 2 + 2.5], [x, 36, -G.larg / 2 + 2.5], [0.38 + i * 0.05, 0.52 + i * 0.05]);
  }

  // ── GPU (a mesma do capítulo 01): horizontal, fans para baixo, encaixada no 1º PCIe ────
  const gpuPivo = new Group();
  gpu.rotation.set(Math.PI / 2, 0, 0);
  gpu.position.set(0, 0, 0);
  gpuPivo.add(gpu);
  // dedos PCIe (y = −5,5 no modelo → z após girar) no slot (y = 5,0; z ≈ −9,1)
  const gpuFinal: [number, number, number] = [-G.prof / 2 + 17.5 - 1 + 1.2, 3.05, -3.6];
  peca(gpuPivo, gpuFinal, [gpuFinal[0], gpuFinal[1] + 2, 36], [0.5, 0.68]);

  // ── fonte ──────────────────────────────────────────────────────────────────────────────
  const fonte = new Group();
  fonte.add(new Mesh(caixa(16, 8.6, 15), mat('grafite-2')));
  fonte.add(new Mesh(new TorusGeometry(5.2, 0.12, 6, 48).rotateX(Math.PI / 2).translate(0, -4.36, 0), mat('grafite-4')));
  peca(fonte, [-G.prof / 2 + 8.6, -G.alt / 2 + 4.8, 0], [-G.prof / 2 - 22, -G.alt / 2 + 4.8, 0], [0.64, 0.78]);

  // ── painel de vidro lateral ───────────────────────────────────────────────────────────
  const vidroMat = new MeshStandardMaterial({ color: colorDoToken('--bg-4'), transparent: true, opacity: 0.16, metalness: 0.2, roughness: 0.05, depthWrite: false });
  const vidro = new Group();
  vidro.add(new Mesh(caixa(G.prof - 1, G.alt - 1, 0.4), vidroMat));
  vidro.add(new LineSegments(new EdgesGeometry(caixa(G.prof - 1, G.alt - 1, 0.4)), new LineBasicMaterial({ color: colorDoToken('--green') })));
  peca(vidro, [0, 0, G.larg / 2 + 0.2], [0, 0, 44], [0.78, 0.9]);

  const camera = new PerspectiveCamera(30, 16 / 9, 1, 600);
  const alvo = new Vector3(0, 0, 0);

  return {
    cena,
    camera,
    definir(t) {
      // arestas se plotando (0 → 0,14)
      const plot = suave(t / 0.14);
      linhas.geometry.setDrawRange(0, Math.max(2, Math.floor((totalArestas * plot) / 2) * 2));
      linhaMat.opacity = 0.35 + 0.65 * plot;

      for (const p of pecas) {
        const k = suave(clamp01((t - p.janela[0]) / (p.janela[1] - p.janela[0])));
        p.obj.position.lerpVectors(p.de, p.final, k);
        p.obj.visible = k > 0.001;
      }

      // luzes acendem no fim (verde; nada de roxo neste capítulo)
      const luz = suave(clamp01((t - 0.86) / 0.12));
      anelMat.emissiveIntensity = 0.2 + 2.6 * luz;

      // câmera: órbita lenta de 3/4 frontal-esquerdo para quase lateral
      const a = -0.95 + 0.62 * suave(t);
      const r = 104 - 12 * suave(t);
      camera.position.set(Math.sin(a) * r * -1 + 8, 20 - 8 * suave(t), Math.cos(a) * r);
      alvo.set(0, -1 + 2 * suave(t), 0);
      camera.lookAt(alvo);
    },
  };
}
