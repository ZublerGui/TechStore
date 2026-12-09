// Rig da explosão (M3): aplica o progresso do scrub às partes nomeadas do modelo. Dono: motion.
// Usado pela stage (runtime) e pelas ferramentas offline (poster da vista explodida) — mesma pose nos dois.
import { Box3, Group, Vector3 } from 'three';
import type { MeshStandardMaterial, Object3D } from 'three';
import { fases, PARTES, progressoParte } from './explode.ts';
import type { NomeParte, V3 } from './explode.ts';

interface Coreografia {
  /** Eixo de montagem da peça (espaço do modelo): ela sai e volta por ele, sem deriva lateral. */
  eixo: V3;
  dist: number;
  atraso: number;
  giroZ?: number;
  giroX?: number;
}

/**
 * Sanfona: a pilha (eixo Z do modelo; com a placa deitada, a vertical da tela) abre de uma vez, com vãos
 * parecidos entre as camadas (~3 cm), do backplate (em cima) às ventoinhas (embaixo). Atraso pequeno e
 * simétrico a partir do meio da pilha, para as camadas abrirem juntas como um fole. O suporte sai pela ponta.
 */
const COREO: Record<NomeParte, Coreografia> = {
  backplate: { eixo: [0, 0, -1], dist: 9.5, atraso: 0.06 },
  pcb: { eixo: [0, 0, -1], dist: 6.5, atraso: 0.04 },
  chips: { eixo: [0, 0, -1], dist: 4.2, atraso: 0.02 },
  heatpipes: { eixo: [0, 0, -1], dist: 2, atraso: 0 },
  heatsink: { eixo: [0, 0, 1], dist: 1, atraso: 0 },
  shroud: { eixo: [0, 0, 1], dist: 5.5, atraso: 0.02 },
  fan_1: { eixo: [0, 0, 1], dist: 11.5, atraso: 0.04, giroZ: Math.PI * 1.2 },
  fan_2: { eixo: [0, 0, 1], dist: 11.5, atraso: 0.04, giroZ: -Math.PI * 1.2 },
  fan_3: { eixo: [0, 0, 1], dist: 11.5, atraso: 0.04, giroZ: Math.PI * 1.2 },
  bracket: { eixo: [-1, 0, 0], dist: 4, atraso: 0.06 },
};
const DURACAO = 0.8;

/** Placa "deitada" como fica instalada no gabinete: horizontal, ventoinhas para baixo, borda de cima para a câmera. */
const DEITAR = Math.PI / 2;

export interface ParteRig {
  nome: NomeParte;
  obj: Object3D;
  base: Vector3;
  dir: Vector3;
  /** Centro da geometria no espaço local da parte. */
  ancora: Vector3;
  /** Pontas da peça (espaço local) onde chegam as setas das etiquetas da esquerda e da direita. */
  ancoraE: Vector3;
  ancoraD: Vector3;
  coreo: Coreografia;
}

export interface Pose {
  giro: number;
  explosao: number;
  climax: number;
}

export interface RigExplosao {
  /** Pivô externo (rotação da vista); o modelo fica centrado dentro dele. */
  pivo: Group;
  partes: ParteRig[];
  raio: number;
  aplicar(p: number, materialAnel?: MeshStandardMaterial | null): Pose;
}

const v = new Vector3();

/**
 * `deitada` (padrão): vista do capítulo 01, a placa na horizontal como instalada no gabinete.
 * `deitada: false`: vista 3/4 em pé do poster da abertura (gpu-hero), mantida para regerar o mesmo poster.
 */
export function montarRig(modelo: Object3D, { deitada = true }: { deitada?: boolean } = {}): RigExplosao {
  // o modelo fica dentro de um suporte (que o deita) e o suporte é centrado no pivô
  const suporte = new Group();
  suporte.name = 'suporte';
  if (deitada) suporte.rotation.x = DEITAR;
  suporte.add(modelo);
  suporte.updateMatrixWorld(true);
  const caixaModelo = new Box3().setFromObject(suporte);
  const centro = caixaModelo.getCenter(new Vector3());
  const raio = caixaModelo.getSize(new Vector3()).length() / 2;

  const pivo = new Group();
  pivo.name = 'pivo';
  suporte.position.sub(centro);
  pivo.add(suporte);
  pivo.updateMatrixWorld(true);

  const partes: ParteRig[] = [];
  for (const nome of PARTES) {
    const obj = modelo.getObjectByName(nome);
    if (!obj) continue;
    const caixa = new Box3().setFromObject(obj);
    const cMundo = caixa.getCenter(new Vector3());
    const ancora = obj.worldToLocal(cMundo.clone());
    // pontas: a 10% de cada extremo no comprimento (X do modelo = X do mundo, o suporte só gira em X), no meio
    // da peça: caem dentro do contorno dela, então o traço (sem ponta de seta) toca o componente certo
    const tam = caixa.getSize(new Vector3());
    const ponta = (fx: number) => obj.worldToLocal(new Vector3(caixa.min.x + tam.x * fx, cMundo.y, cMundo.z));
    // ventoinha é um disco: o canto da caixa cai fora dela (a linha parava na tampa), então o traço vai ao cubo
    const disco = nome.startsWith('fan_');
    const ancoraE = disco ? ancora.clone() : ponta(0.1);
    const ancoraD = disco ? ancora.clone() : ponta(0.9);
    // eixo próprio de montagem, no espaço do modelo (pai das partes): o suporte só gira o conjunto
    const dir = new Vector3(...COREO[nome].eixo);
    partes.push({ nome, obj, base: obj.position.clone(), dir, ancora, ancoraE, ancoraD, coreo: COREO[nome] });
  }

  return {
    pivo,
    partes,
    raio,
    aplicar(p, materialAnel) {
      const f = fases(p);
      for (const parte of partes) {
        const k = progressoParte(f.explosao, parte.coreo.atraso, DURACAO);
        v.copy(parte.dir).multiplyScalar(parte.coreo.dist * k);
        parte.obj.position.copy(parte.base).add(v);
        parte.obj.rotation.z = (parte.coreo.giroZ ?? 0) * k;
        parte.obj.rotation.x = (parte.coreo.giroX ?? 0) * k;
      }
      if (deitada) {
        // de cima, em 3/4: as faces de cima de cada camada aparecem nos vãos da sanfona; gira pouco ao abrir
        pivo.rotation.y = -0.5 + 0.12 * f.giro;
        pivo.rotation.x = 0.42 - 0.1 * f.explosao;
      } else {
        // vista do poster da abertura: 3/4 frontal → lateral, para a pilha em Z aparecer
        pivo.rotation.y = -0.42 - 0.34 * f.giro - 0.22 * f.explosao;
        pivo.rotation.x = 0.3 - 0.12 * f.giro;
      }
      if (materialAnel) materialAnel.emissiveIntensity = 5 * f.climax;
      return f;
    },
  };
}
