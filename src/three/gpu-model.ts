// GPU genérica PROCEDURAL (M2). Dono: motion. Original: sem logos, sem marca, sem forma de produto real.
// Usado só offline (src/three/tools) para gerar public/models/gpu.glb, os frames do capítulo 02 e os posters.
// Unidades ≈ cm. Eixos: X = comprimento, Y = altura, Z = espessura (fans em +Z, backplate em −Z).
// Pilha em Z no estado montado (Fase 3, encaixe físico; folgas ≤ 0,1 cm):
//   backplate −2,50…−2,20 · PCB −2,03…−1,87 · chips −1,84…−1,55 · base do dissipador −1,55…−1,05
//   aletas −1,00…1,00 (heatpipes atravessam as aletas e encostam na base) · shroud 1,07…2,13
//   ventoinhas DENTRO das aberturas do shroud: pás 1,34…2,07, hub 1,33…2,03 (rente à face, folga radial ~0,1)
//   suporte de I/O em x = −14,9 cobrindo −2,4…2,1; PCB vai até a face interna do suporte.
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  Path,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { criarMaterial } from './paleta.ts';
import type { NomeMaterial } from './paleta.ts';

import type { NomeParte } from './explode.ts';
export { PARTES } from './explode.ts';
export type { NomeParte } from './explode.ts';

export const ALETAS = 56;

const C = { comprimento: 28, altura: 11.4 } as const;

function retArredondado(w: number, h: number, r: number, x = 0, y = 0, path: Shape | Path = new Shape()): Shape | Path {
  const x0 = x - w / 2;
  const y0 = y - h / 2;
  path.moveTo(x0 + r, y0);
  path.lineTo(x0 + w - r, y0);
  path.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
  path.lineTo(x0 + w, y0 + h - r);
  path.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
  path.lineTo(x0 + r, y0 + h);
  path.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
  path.lineTo(x0, y0 + r);
  path.quadraticCurveTo(x0, y0, x0 + r, y0);
  return path;
}

function caixa(w: number, h: number, d: number, x: number, y: number, z: number): BufferGeometry {
  const g = new BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

function malha(nome: string, geo: BufferGeometry, mat: NomeMaterial, mats: Map<NomeMaterial, ReturnType<typeof criarMaterial>>): Mesh {
  let m = mats.get(mat);
  if (!m) {
    m = criarMaterial(mat);
    mats.set(mat, m);
  }
  const mesh = new Mesh(geo, m);
  mesh.name = nome;
  return mesh;
}

/** Monta a GPU. Cada parte é um Group nomeado (pivô no centro da parte) com malhas filhas. */
export function criarGPU(): Group {
  const mats = new Map<NomeMaterial, ReturnType<typeof criarMaterial>>();
  const gpu = new Group();
  gpu.name = 'gpu';

  const parte = (nome: NomeParte, centro: [number, number, number]) => {
    const g = new Group();
    g.name = nome;
    g.position.set(...centro);
    gpu.add(g);
    return g;
  };

  // ── backplate: placa com recortes de ventilação e vincos ─────────────────────────────────
  {
    const g = parte('backplate', [0, 0, -2.35]);
    const s = retArredondado(C.comprimento + 0.6, C.altura, 0.5) as Shape;
    // janela de ventilação na ponta (o ar do dissipador sai por trás)
    s.holes.push(retArredondado(6.5, 7.5, 0.6, 9.6, 0, new Path()) as Path);
    const geo = new ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 6 });
    geo.translate(0, 0, -0.11);
    g.add(malha('backplate_placa', geo, 'grafite-1', mats));
    const vinco = mergeGeometries([
      caixa(18, 0.08, 0.06, -4.6, 3.8, -0.16),
      caixa(18, 0.08, 0.06, -4.6, -3.8, -0.16),
      caixa(0.08, 7.6, 0.06, 4.4, 0, -0.16),
    ]);
    g.add(malha('backplate_luz', vinco, 'luz-verde', mats));
  }

  // ── PCB + dedos PCIe + conector de energia ──────────────────────────────────────────────
  {
    const g = parte('pcb', [-1.6, 0.1, -1.95]);
    g.add(malha('pcb_placa', caixa(26.4, 10.6, 0.16, 0, 0, 0), 'pcb', mats));
    const dedos: BufferGeometry[] = [];
    for (let i = 0; i < 34; i++) dedos.push(caixa(0.16, 0.7, 0.18, -7.8 + i * 0.26, -5.6, 0));
    g.add(malha('pcb_pcie', mergeGeometries(dedos), 'aco', mats));
    g.add(malha('pcb_conector', caixa(2.2, 0.9, 0.85, 6.9, 5.6, 0.505), 'grafite-0', mats));
    // trilhas como luz (blueprint gravado na placa)
    const trilhas: BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) trilhas.push(caixa(7 + (i % 3) * 2.5, 0.05, 0.02, -6.1 + (i % 4) * 1.2, -3.6 + i * 0.85, 0.09));
    g.add(malha('pcb_trilhas', mergeGeometries(trilhas), 'luz-verde', mats));
  }

  // ── chips: núcleo + 8 VRAM ──────────────────────────────────────────────────────────────
  {
    const g = parte('chips', [-2.2, 0.3, -1.72]);
    const partes: BufferGeometry[] = [caixa(3.4, 3.4, 0.24, 0, 0, 0)];
    const vram: [number, number][] = [[-3.4, 2.4], [-3.4, 0], [-3.4, -2.4], [3.4, 2.4], [3.4, 0], [3.4, -2.4], [0, 3.6], [0, -3.6]];
    for (const [x, y] of vram) partes.push(caixa(1.4, 1.2, 0.14, x, y, -0.04));
    g.add(malha('chips_encapsulamento', mergeGeometries(partes), 'grafite-0', mats));
    g.add(malha('chips_die', caixa(2, 2, 0.06, 0, 0, 0.14), 'grafite-4', mats));
  }

  // ── dissipador: base + aletas (InstancedMesh) ──────────────────────────────────────────
  {
    const g = parte('heatsink', [0, 0, -0.3]);
    // base apoiada no die (topo do die em z = −1,55); aletas da base (−1,0) até logo abaixo do shroud (1,0)
    g.add(malha('heatsink_base', caixa(9, 8, 0.5, -2.2, 0.3, -1.0), 'aco', mats));
    const aleta = new BoxGeometry(0.09, 10.2, 2.0);
    aleta.translate(0, 0, 0.3);
    const inst = new InstancedMesh(aleta, criarOuPegar(mats, 'aletas'), ALETAS);
    inst.name = 'heatsink_fins';
    const m = new Matrix4();
    const passo = (C.comprimento - 1.5) / (ALETAS - 1);
    for (let i = 0; i < ALETAS; i++) {
      // altura levemente variada no centro (perfil de "chapa técnica")
      const s = 1 - 0.06 * Math.cos((i / (ALETAS - 1)) * Math.PI * 2);
      m.makeScale(1, s, 1).setPosition(-C.comprimento / 2 + 0.75 + i * passo, 0, 0);
      inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    g.add(inst);
  }

  // ── heatpipes: 5 tubos em U que atravessam as aletas ───────────────────────────────────
  {
    const g = parte('heatpipes', [-1, 0, -0.7]);
    const tubos: BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const y = -3.6 + i * 1.8;
      const x0 = -1.2 - i * 0.35;
      const curva = new CatmullRomCurve3([
        new Vector3(x0 - 11, y, 0.2),
        new Vector3(x0 - 2, y, 0.25),
        new Vector3(x0, y * 0.4, -0.55),
        new Vector3(x0 + 2, y, 0.25),
        new Vector3(x0 + 12.5 + i * 0.3, y, 0.2),
      ]);
      tubos.push(new TubeGeometry(curva, 48, 0.28, 8, false));
    }
    g.add(malha('heatpipes_tubos', mergeGeometries(tubos), 'aco', mats));
  }

  // ── shroud: tampa com 3 aberturas, chanfros e frisos de luz ────────────────────────────
  const centrosFans: [number, number][] = [[-9.1, 0], [0, 0], [9.1, 0]];
  {
    const g = parte('shroud', [0, 0, 1.6]);
    const s = retArredondado(C.comprimento + 1.2, C.altura + 0.6, 1.1) as Shape;
    for (const [x, y] of centrosFans) {
      const furo = new Path();
      furo.absarc(x, y, 4.35, 0, Math.PI * 2, true);
      s.holes.push(furo);
    }
    const geo = new ExtrudeGeometry(s, { depth: 0.7, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.18, bevelSegments: 2, curveSegments: 40 });
    geo.translate(0, 0, -0.35);
    g.add(malha('shroud_tampa', geo, 'grafite-3', mats));
    // frisos angulares (luz verde): desenho original, nada de marca
    const frisos = mergeGeometries([
      caixa(6, 0.1, 0.06, -4.55, 5.55, 0.56),
      caixa(6, 0.1, 0.06, 4.55, -5.55, 0.56),
      caixa(0.1, 2.4, 0.06, -14.9, 0, 0.56),
      caixa(0.1, 2.4, 0.06, 14.9, 0, 0.56),
    ]);
    g.add(malha('shroud_frisos', frisos, 'luz-verde', mats));
    const aros = mergeGeometries(centrosFans.map(([x, y]) => new TorusGeometry(4.42, 0.07, 6, 64).translate(x, y, 0.56)));
    g.add(malha('shroud_aros', aros, 'grafite-4', mats));
  }

  // ── fans: hub + 13 pás + anel (o anel do hub acende roxo no clímax) ────────────────────
  centrosFans.forEach(([x, y], i) => {
    const g = parte(`fan_${i + 1}` as NomeParte, [x, y, 1.58]);
    // pá varrida (bordo de ataque curvo, ponta larga): desenho genérico
    const pa = new Shape();
    pa.moveTo(1.25, -0.32);
    pa.quadraticCurveTo(2.9, -0.62, 4.18, 0.52);
    pa.lineTo(4.02, 1.42);
    pa.quadraticCurveTo(2.55, 0.86, 1.25, 0.42);
    pa.lineTo(1.25, -0.32);
    const base = new ExtrudeGeometry(pa, { depth: 0.08, bevelEnabled: false, curveSegments: 10 });
    const pas: BufferGeometry[] = [];
    const n = 13;
    for (let k = 0; k < n; k++) {
      const gk = base.clone();
      gk.translate(0, 0, -0.04);
      gk.rotateX(0.32); // passo da pá (cabe na espessura do shroud)
      gk.rotateZ((k / n) * Math.PI * 2 + i * 0.4);
      pas.push(gk);
    }
    g.add(malha(`fan_${i + 1}_pas`, mergeGeometries(pas), 'grafite-2', mats));
    const hub = new CylinderGeometry(1.32, 1.32, 0.7, 40);
    hub.rotateX(Math.PI / 2);
    hub.translate(0, 0, 0.1);
    g.add(malha(`fan_${i + 1}_hub`, hub, 'grafite-3', mats));
    g.add(malha(`fan_${i + 1}_anel`, new TorusGeometry(1.05, 0.05, 6, 48).translate(0, 0, 0.46), 'luz-roxa', mats));
  });

  // ── bracket: chapa de I/O com ventilação e portas genéricas ────────────────────────────
  {
    const g = parte('bracket', [-14.9, 0.2, -0.15]);
    const s = retArredondado(4.5, 12, 0.15) as Shape;
    for (let i = 0; i < 6; i++) s.holes.push(retArredondado(0.5, 2.6, 0.2, -1.1 + (i % 3) * 1.1, 3.3 - Math.floor(i / 3) * 3.2, new Path()) as Path);
    const placa = new ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 4 });
    placa.translate(0, 0, -0.06);
    placa.rotateY(Math.PI / 2);
    g.add(malha('bracket_placa', placa, 'aco', mats));
    const portas: BufferGeometry[] = [];
    // portas soldadas no PCB (z −1,87…−0,97) atravessando o suporte (face externa em x = −14,95)
    for (let i = 0; i < 4; i++) portas.push(caixa(1.5, 0.7, 0.9, 0.7, -1.2 - i * 1.1, -1.27));
    g.add(malha('bracket_portas', mergeGeometries(portas), 'grafite-0', mats));
  }

  return gpu;
}

function criarOuPegar(mats: Map<NomeMaterial, ReturnType<typeof criarMaterial>>, nome: NomeMaterial) {
  let m = mats.get(nome);
  if (!m) {
    m = criarMaterial(nome);
    mats.set(nome, m);
  }
  return m;
}

/** Contagem de triângulos (para o critério ≤ 100 mil). */
export function contarTriangulos(raiz: Group): number {
  let t = 0;
  raiz.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    if (!g) return;
    const base = (g.index ? g.index.count : g.attributes['position']!.count) / 3;
    t += o instanceof InstancedMesh ? base * o.count : base;
  });
  return t;
}
