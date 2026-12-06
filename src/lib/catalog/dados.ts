// Carrega o catálogo a partir dos JSON (mesma fonte das collections). Funciona no Astro e no Node.
import processadores from '../../content/produtos/processadores.json' with { type: 'json' };
import placasMae from '../../content/produtos/placas-mae.json' with { type: 'json' };
import memoriaRam from '../../content/produtos/memoria-ram.json' with { type: 'json' };
import placasDeVideo from '../../content/produtos/placas-de-video.json' with { type: 'json' };
import armazenamento from '../../content/produtos/armazenamento.json' with { type: 'json' };
import fontes from '../../content/produtos/fontes.json' with { type: 'json' };
import coolers from '../../content/produtos/coolers.json' with { type: 'json' };
import gabinetes from '../../content/produtos/gabinetes.json' with { type: 'json' };
import { CATEGORIAS } from './types.ts';
import type { Categoria, Produto } from './types.ts';

const POR_CATEGORIA: Record<Categoria, Produto[]> = {
  processadores: processadores as unknown as Produto[],
  'placas-mae': placasMae as unknown as Produto[],
  'memoria-ram': memoriaRam as unknown as Produto[],
  'placas-de-video': placasDeVideo as unknown as Produto[],
  armazenamento: armazenamento as unknown as Produto[],
  fontes: fontes as unknown as Produto[],
  coolers: coolers as unknown as Produto[],
  gabinetes: gabinetes as unknown as Produto[],
};

/** Todos os produtos, na ordem de navegação das categorias. */
export function todosProdutos(): Produto[] {
  return CATEGORIAS.flatMap((c) => POR_CATEGORIA[c]);
}

export function produtosDaCategoria(categoria: Categoria): Produto[] {
  return POR_CATEGORIA[categoria];
}

export function produtoPorSlug(slug: string): Produto | undefined {
  return todosProdutos().find((p) => p.slug === slug);
}
