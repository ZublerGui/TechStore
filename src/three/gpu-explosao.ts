// Rig da explosão (M3): aplica o progresso do scrub às partes nomeadas do modelo. Dono: motion.
// Usado pela stage (runtime) e pelas ferramentas offline (poster da vista explodida) — mesma pose nos dois.
import { Box3, Group, Vector3 } from 'three';
import type { MeshStandardMaterial, Object3D } from 'three';
import { fases, PARTES, progressoParte, vetorExplosao } from './explode.ts';
import type { NomeParte, V3 } from './explode.ts';

interface Coreografia {
  dist: number;
  atraso: number;
  giroZ?: number;
  giroX?: number;
}

/** Distância (cm), atraso e giro por parte. Camadas externas saem primeiro. */
const COREO: Record<NomeParte, Coreografia> = {
  fan_1: { dist: 12, atraso: 0, giroZ: Math.PI * 1.4 },
  fan_2: { dist: 11, atraso: 0.04, giroZ: -Math.PI * 1.4 },
  fan_3: { dist: 12, atraso: 0.08, giroZ: Math.PI * 1.4 },
  shroud: { dist: 7.5, atraso: 0.1, giroX: -0.12 },
  bracket: { dist: 5, atraso: 0.14 },
  backplate: { dist: 8, atraso: 0.16, giroX: 0.1 },
  heatpipes: { dist: 2.6, atraso: 0.3 },
  heatsink: { dist: 1.6, atraso: 0.26 },
  pcb: { dist: 4.6, atraso: 0.22 },
  chips: { dist: 2.4, atraso: 0.3 },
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

  const centroM: V3 = [0, 0, 0];
  const partes: ParteRig[] = [];
  for (const nome of PARTES) {
    const obj = modelo.getObjectByName(nome);
    if (!obj) continue;
    const caixa = new Box3().setFromObject(obj);
    const cMundo = caixa.getCenter(new Vector3());
    const ancora = obj.worldToLocal(cMundo.clone());
    const d = vetorExplosao([cMundo.x, cMundo.y, cMundo.z], centroM);
    // o vetor está no espaço do pivô; converte para o espaço do pai da parte (o modelo)
    const dir = new Vector3(...d);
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
