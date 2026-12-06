// Paleta do 3D lida dos tokens de design (nenhuma cor fora de src/styles/tokens.css). Dono: motion.
// Os materiais do modelo têm NOMES; a cor vem do token correspondente em tempo de execução
// (e também na renderização offline dos frames/posters, que carrega o mesmo tokens.css).
import { Color, MeshStandardMaterial, SRGBColorSpace } from 'three';
import type { Material, Object3D } from 'three';

interface DefMaterial {
  token: string;
  metal: number;
  rugos: number;
  /** Intensidade emissiva (a cor emissiva é o token). */
  emissivo?: number;
  /** Cor de base (difusa) quando diferente do token — ex.: anel roxo apagado fica grafite. */
  base?: string;
}

/** Material (nome no glTF) → token CSS + parâmetros PBR. */
export const MATERIAIS = {
  'grafite-0': { token: '--bg-0', metal: 0.2, rugos: 0.7 },
  'grafite-1': { token: '--bg-1', metal: 0.85, rugos: 0.42 },
  'grafite-2': { token: '--bg-2', metal: 0.3, rugos: 0.55 },
  'grafite-3': { token: '--bg-3', metal: 0.75, rugos: 0.38 },
  'grafite-4': { token: '--bg-4', metal: 0.6, rugos: 0.5 },
  aco: { token: '--line-strong', metal: 1, rugos: 0.32 },
  aletas: { token: '--text-muted', metal: 1, rugos: 0.45 },
  pcb: { token: '--green-deep', metal: 0.1, rugos: 0.6 },
  'luz-verde': { token: '--green', metal: 0, rugos: 0.4, emissivo: 2.2 },
  'luz-roxa': { token: '--purple', metal: 0, rugos: 0.4, emissivo: 0, base: '--bg-4' },
} as const satisfies Record<string, DefMaterial>;

export type NomeMaterial = keyof typeof MATERIAIS;

let ctx: CanvasRenderingContext2D | null = null;

/** Resolve um token (hex, oklch, color-mix…) para sRGB 0–255 pintando 1 px num canvas 2D. */
export function corDoToken(token: string, el: Element = document.documentElement): [number, number, number] {
  const valor = getComputedStyle(el).getPropertyValue(token).trim();
  if (!ctx) {
    const c = document.createElement('canvas');
    c.width = c.height = 1;
    ctx = c.getContext('2d', { willReadFrequently: true });
  }
  if (!ctx || !valor) return [128, 128, 128];
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = valor;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  return [d[0] ?? 0, d[1] ?? 0, d[2] ?? 0];
}

/** THREE.Color (linear) a partir de um token. */
export function colorDoToken(token: string): Color {
  const [r, g, b] = corDoToken(token);
  return new Color().setRGB(r / 255, g / 255, b / 255, SRGBColorSpace);
}

/** Cria um material padrão já com a cor do token (usado pelo gerador do modelo). */
export function criarMaterial(nome: NomeMaterial): MeshStandardMaterial {
  const def: DefMaterial = MATERIAIS[nome];
  const m = new MeshStandardMaterial({ name: nome, metalness: def.metal, roughness: def.rugos });
  aplicarDef(m, def);
  return m;
}

function aplicarDef(m: MeshStandardMaterial, def: DefMaterial) {
  const cor = colorDoToken(def.token);
  m.metalness = def.metal;
  m.roughness = def.rugos;
  if (def.emissivo !== undefined) {
    if (def.base) m.color.copy(colorDoToken(def.base));
    else m.color.copy(cor).multiplyScalar(0.2);
    m.emissive.copy(cor);
    m.emissiveIntensity = def.emissivo;
  } else {
    m.color.copy(cor);
  }
  m.needsUpdate = true;
}

/** Reaplica a paleta dos tokens nos materiais (por nome) de um modelo carregado do GLB. */
export function aplicarPaleta(raiz: Object3D): Map<NomeMaterial, MeshStandardMaterial> {
  const porNome = new Map<NomeMaterial, MeshStandardMaterial>();
  raiz.traverse((o) => {
    const mat = (o as Object3D & { material?: Material | Material[] }).material;
    const lista = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const m of lista) {
      if (!(m instanceof MeshStandardMaterial) || !(m.name in MATERIAIS)) continue;
      const nome = m.name as NomeMaterial;
      aplicarDef(m, MATERIAIS[nome]);
      porNome.set(nome, m);
    }
  });
  return porNome;
}
