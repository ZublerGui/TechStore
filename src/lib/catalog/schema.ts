// Schema Zod do catálogo (C1). Espelha `types.ts` e acrescenta as regras de negócio da seção 8.
// Usado por `src/content.config.ts` (collections) e por `scripts/validate-catalog.ts`.
import { z } from 'astro/zod';
import { CATEGORIAS } from './types.ts';
import type { Categoria, Produto } from './types.ts';

const socket = z.enum(['AM4', 'AM5', 'LGA1700', 'LGA1851']);
const memoriaDDR = z.enum(['DDR4', 'DDR5']);
const natural = z.number().int().positive();
const nullableNatural = natural.nullable();

const dataISO = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data deve ser AAAA-MM-DD').refine((s) => {
  const [a, m, d] = s.split('-').map(Number) as [number, number, number];
  const dt = new Date(Date.UTC(a, m - 1, d));
  return dt.getUTCFullYear() === a && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}, 'data inexistente');

const urlHttp = z.url().refine((u) => /^https?:\/\//.test(u), 'URL deve ser http(s)');

/** Preço próprio da TechStore (decisão do dono, 17/12/2026): sem loja, URL ou origem externa. */
export const precoProprioSchema = z.object({
  pix: z.number().positive().refine((v) => Math.abs(Math.round(v * 100) - v * 100) < 1e-6, 'preço com no máximo 2 casas'),
  definidoEm: dataISO,
}).strict();

export const specsSchema = z.discriminatedUnion('categoria', [
  z.object({
    categoria: z.literal('processadores'), socket, arquitetura: z.string().min(1), nucleos: natural,
    nucleosEficiencia: z.number().int().nonnegative(), threads: natural, baseGHz: z.number().positive(), boostGHz: z.number().positive(),
    cacheMB: natural, tdpW: nullableNatural, graficoIntegrado: z.string().min(1).nullable(),
  }).strict().refine((s) => s.nucleosEficiencia < s.nucleos && s.threads >= s.nucleos && s.boostGHz >= s.baseGHz, 'núcleos/threads/clocks incoerentes'),
  z.object({ categoria: z.literal('placas-mae'), socket, chipset: z.string().min(1), formato: z.enum(['ATX', 'mATX', 'ITX']), memoria: memoriaDDR, wifi: z.boolean().nullable() }).strict(),
  z.object({ categoria: z.literal('memoria-ram'), tipo: memoriaDDR, capacidadeGB: natural, modulos: natural, velocidadeMTs: natural, cl: natural }).strict(),
  z.object({ categoria: z.literal('placas-de-video'), chip: z.string().min(1), vramGB: natural, tipoMemoria: z.string().min(1), tgpW: nullableNatural, comprimentoMm: nullableNatural, fonteRecomendadaW: nullableNatural }).strict(),
  z.object({ categoria: z.literal('armazenamento'), capacidadeGB: natural, interface: z.string().min(1), leituraMBs: nullableNatural, gravacaoMBs: nullableNatural }).strict(),
  z.object({ categoria: z.literal('fontes'), potenciaW: natural, eficiencia: z.string().min(1), modular: z.enum(['full', 'semi', 'nao']).nullable(), conector12V2x6: z.boolean().nullable() }).strict(),
  z.object({ categoria: z.literal('coolers'), tipo: z.enum(['air', 'aio']), radiadorMm: nullableNatural, alturaMm: nullableNatural }).strict(),
  z.object({ categoria: z.literal('gabinetes'), formato: z.string().min(1), gpuMaxMm: nullableNatural, coolerMaxMm: nullableNatural, fansInclusos: z.number().int().nonnegative().nullable() }).strict(),
]);

/** Hosts que são lojas/agregadores: nunca entram em fontesSpecs (a TechStore não usa dado de loja). */
export const HOSTS_LOJA = ['kabum.com.br', 'terabyteshop.com.br', 'pichau.com.br', 'meupc.net', 'mercadolivre.com.br', 'amazon.com.br'];
export function fonteOficial(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return !HOSTS_LOJA.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Specs sensíveis de peso para a compatibilidade: só com página oficial do fabricante em fontesSpecs. Com `dimensoes`, inclui alturas de cooler e espaços do gabinete (erro no validate estrito). */
export function specsDependentesDeFonte(s: z.infer<typeof specsSchema>, dimensoes = false): string[] {
  switch (s.categoria) {
    case 'processadores': return s.tdpW !== null ? ['tdpW'] : [];
    case 'placas-de-video':
      return (['tgpW', 'comprimentoMm', 'fonteRecomendadaW'] as const).filter((k) => s[k] !== null);
    case 'coolers': return dimensoes && s.alturaMm !== null ? ['alturaMm'] : [];
    case 'gabinetes': return dimensoes ? (['gpuMaxMm', 'coolerMaxMm'] as const).filter((k) => s[k] !== null) : [];
    default: return [];
  }
}

export const produtoSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'id em kebab-case ASCII'),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'slug em kebab-case ASCII'),
  categoria: z.enum(CATEGORIAS as unknown as [Categoria, ...Categoria[]]),
  marca: z.string().min(1),
  modelo: z.string().min(1),
  codigoFabricante: z.string().min(1).optional(),
  specs: specsSchema,
  indice: z.number().positive(),
  preco: precoProprioSchema,
  imagens: z.array(z.object({
    src: z.string().startsWith('/art/'),
    alt: z.string().min(1),
    credito: z.string().optional(),
    licenca: z.string().optional(),
  }).strict()).min(1),
  fontesSpecs: z.array(urlHttp),
}).strict().superRefine((p, ctx) => {
  if (p.specs.categoria !== p.categoria) {
    ctx.addIssue({ code: 'custom', path: ['specs', 'categoria'], message: `specs.categoria (${p.specs.categoria}) difere de categoria (${p.categoria})` });
  }
  p.fontesSpecs.forEach((u, i) => {
    if (!fonteOficial(u)) ctx.addIssue({ code: 'custom', path: ['fontesSpecs', i], message: `página de loja não é fonte de spec: ${u}` });
  });
  const sensiveis = specsDependentesDeFonte(p.specs);
  if (sensiveis.length && !p.fontesSpecs.some(fonteOficial)) {
    ctx.addIssue({ code: 'custom', path: ['fontesSpecs'], message: `${sensiveis.join(', ')} preenchido sem URL oficial (fabricante) em fontesSpecs` });
  }
});

export const produtosSchema = z.array(produtoSchema);

export type ProdutoValidado = z.infer<typeof produtoSchema>;
// Garante, em tempo de tipo, que o schema continua compatível com o contrato do lead.
export type _Compat = ProdutoValidado extends Produto ? true : never;
