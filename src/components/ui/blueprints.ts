// Blueprints SVG originais (D6) em public/art/<nome>.svg. Cada arquivo tem <symbol id="bp"> (400×300) e <symbol id="icone"> (48×48).
import type { Categoria } from '../../lib/catalog/types.ts';

export type NomeBlueprint = 'gpu' | 'cpu' | 'ram' | 'm2' | 'fan' | 'fonte' | 'placa-mae' | 'gabinete';

export const NOMES_BLUEPRINT: readonly NomeBlueprint[] = ['gpu', 'cpu', 'ram', 'm2', 'fan', 'fonte', 'placa-mae', 'gabinete'];

export const BLUEPRINT_POR_CATEGORIA: Readonly<Record<Categoria, NomeBlueprint>> = {
  processadores: 'cpu',
  'placas-mae': 'placa-mae',
  'memoria-ram': 'ram',
  'placas-de-video': 'gpu',
  armazenamento: 'm2',
  fontes: 'fonte',
  coolers: 'fan',
  gabinetes: 'gabinete',
};

/** '/art/gpu.svg' → 'gpu' (para `produto.imagens[].src`). */
export function blueprintDeSrc(src: string): NomeBlueprint | undefined {
  const m = /\/art\/([\w-]+)\.svg$/.exec(src);
  return NOMES_BLUEPRINT.find((n) => n === m?.[1]);
}
