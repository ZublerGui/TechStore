// Collections do catálogo (C1): uma por categoria, loader file() sobre src/content/produtos/<categoria>.json.
import { defineCollection } from 'astro:content';
import { file } from 'astro/loaders';
import { produtoSchema } from './lib/catalog/schema.ts';
import { CATEGORIAS } from './lib/catalog/types.ts';

const colecao = (categoria: string) =>
  defineCollection({
    loader: file(`src/content/produtos/${categoria}.json`),
    schema: produtoSchema,
  });

export const collections = {
  processadores: colecao('processadores'),
  'placas-mae': colecao('placas-mae'),
  'memoria-ram': colecao('memoria-ram'),
  'placas-de-video': colecao('placas-de-video'),
  armazenamento: colecao('armazenamento'),
  fontes: colecao('fontes'),
  coolers: colecao('coolers'),
  gabinetes: colecao('gabinetes'),
} satisfies Record<(typeof CATEGORIAS)[number], ReturnType<typeof colecao>>;
