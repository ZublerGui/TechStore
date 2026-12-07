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

/** Distância (cm), atraso e giro por parte. Camadas externas saem primeiro. */
const COREO: Record<NomeParte, Coreografia> = {
  fan_1: { eixo: [0, 0, 1], dist: 12, atraso: 0, giroZ: Math.PI * 1.4 },
  fan_2: { eixo: [0, 0, 1], dist: 11, atraso: 0.04, giroZ: -Math.PI * 1.4 },
  fan_3: { eixo: [0, 0, 1], dist: 12, atraso: 0.08, giroZ: Math.PI * 1.4 },
  shroud: { eixo: [0, 0, 1], dist: 7.5, atraso: 0.1, giroX: -0.12 },
  bracket: { eixo: [-1, 0, 0], dist: 5, atraso: 0.14 },
  backplate: { eixo: [0, 0, -1], dist: 8, atraso: 0.16, giroX: 0.1 },
  heatpipes: { eixo: [0, 0, 1], dist: 2.6, atraso: 0.3 },
  heatsink: { eixo: [0, 0, 1], dist: 1.6, atraso: 0.26 },
  pcb: { eixo: [0, 0, -1], dist: 4.6, atraso: 0.22 },
  chips: { eixo: [0, 0, -1], dist: 2.4, atraso: 0.3 },
};
const DURACAO = 0.6;

export interface ParteRig {
  nome: NomeParte;
  obj: Object3D;
  base: Vector3;
  dir: Vector3;
  /** Centro da geometria no espaço local da parte (âncora das etiquetas). */
  ancora: Vector3;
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

export function montarRig(modelo: Object3D): RigExplosao {
  const caixaModelo = new Box3().setFromObject(modelo);
  const centro = caixaModelo.getCenter(new Vector3());
  const raio = caixaModelo.getSize(new Vector3()).length() / 2;

  const pivo = new Group();
  pivo.name = 'pivo';
  modelo.position.sub(centro);
  pivo.add(modelo);
  pivo.updateMatrixWorld(true);

  const partes: ParteRig[] = [];
  for (const nome of PARTES) {
    const obj = modelo.getObjectByName(nome);
    if (!obj) continue;
    const caixa = new Box3().setFromObject(obj);
    const cMundo = caixa.getCenter(new Vector3());
    const ancora = obj.worldToLocal(cMundo.clone());
    // eixo próprio de montagem (o modelo não tem rotação dentro do pivô, então vale no espaço do pai)
    const dir = new Vector3(...COREO[nome].eixo);
    partes.push({ nome, obj, base: obj.position.clone(), dir, ancora, coreo: COREO[nome] });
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
      // vista: 3/4 frontal → lateral, para a pilha em Z aparecer
      pivo.rotation.y = -0.42 - 0.34 * f.giro - 0.22 * f.explosao;
      pivo.rotation.x = 0.3 - 0.12 * f.giro;
      if (materialAnel) materialAnel.emissiveIntensity = 5 * f.climax;
      return f;
    },
  };
}
