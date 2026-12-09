// Schema Zod do catálogo (C1). Espelha `types.ts` e acrescenta as regras de negócio da seção 8.
// Usado por `src/content.config.ts` (collections) e por `scripts/validate-catalog.ts`.
import { z } from 'astro/zod';
import { CATEGORIAS, LOJAS } from './types.ts';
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

export const precoLojaSchema = z.object({
  loja: z.enum(LOJAS as [string, ...string[]]),
  // "R$ 000,00" é placeholder da Terabyte e nunca entra: preço presente é sempre > 0.
  precoPix: z.number().positive().nullable(),
  parcelado: z.object({ parcelas: natural, valorParcela: z.number().positive() }).strict().nullable(),
  url: urlHttp.nullable(),
  verificadoEm: dataISO.nullable(),
  origem: z.enum(['loja-navegador', 'loja-cache', 'agregador-meupc', 'estimativa']).nullable(),
  disponibilidade: z.enum(['disponivel', 'esgotado', 'indisponivel', 'pre-venda', 'nao-encontrado']),
  vendedor: z.string().min(1).optional(),
  observacao: z.string().min(1).optional(),
}).strict().superRefine((p, ctx) => {
  if (p.precoPix !== null) {
    if (!p.url) ctx.addIssue({ code: 'custom', path: ['url'], message: 'preço com valor exige url' });
    if (!p.verificadoEm) ctx.addIssue({ code: 'custom', path: ['verificadoEm'], message: 'preço com valor exige verificadoEm' });
    if (!p.origem) ctx.addIssue({ code: 'custom', path: ['origem'], message: 'preço com valor exige origem' });
    if (p.disponibilidade === 'nao-encontrado') {
      ctx.addIssue({ code: 'custom', path: ['disponibilidade'], message: 'preço com valor não pode ser "nao-encontrado"' });
    }
  }
  if (p.disponibilidade === 'disponivel' && p.precoPix === null) {
    ctx.addIssue({ code: 'custom', path: ['disponibilidade'], message: '"disponivel" exige precoPix' });
  }
});

export const specsSchema = z.discriminatedUnion('categoria', [
  z.object({ categoria: z.literal('processadores'), socket, nucleos: natural, threads: natural, boostGHz: z.number().positive(), tdpW: nullableNatural }).strict(),
  z.object({ categoria: z.literal('placas-mae'), socket, chipset: z.string().min(1), formato: z.enum(['ATX', 'mATX', 'ITX']), memoria: memoriaDDR, wifi: z.boolean().nullable() }).strict(),
  z.object({ categoria: z.literal('memoria-ram'), tipo: memoriaDDR, capacidadeGB: natural, modulos: natural, velocidadeMTs: natural, cl: natural }).strict(),
  z.object({ categoria: z.literal('placas-de-video'), chip: z.string().min(1), vramGB: natural, tipoMemoria: z.string().min(1), tgpW: nullableNatural, comprimentoMm: nullableNatural, fonteRecomendadaW: nullableNatural }).strict(),
  z.object({ categoria: z.literal('armazenamento'), capacidadeGB: natural, interface: z.string().min(1), leituraMBs: nullableNatural, gravacaoMBs: nullableNatural }).strict(),
  z.object({ categoria: z.literal('fontes'), potenciaW: natural, eficiencia: z.string().min(1), modular: z.enum(['full', 'semi', 'nao']).nullable(), conector12V2x6: z.boolean().nullable() }).strict(),
  z.object({ categoria: z.literal('coolers'), tipo: z.enum(['air', 'aio']), radiadorMm: nullableNatural, alturaMm: nullableNatural }).strict(),
  z.object({ categoria: z.literal('gabinetes'), formato: z.string().min(1), gpuMaxMm: nullableNatural, coolerMaxMm: nullableNatural, fansInclusos: z.number().int().nonnegative().nullable() }).strict(),
]);

/** Hosts que são lojas/agregadores: não contam como fonte oficial de spec. */
const HOSTS_LOJA = ['kabum.com.br', 'terabyteshop.com.br', 'pichau.com.br', 'meupc.net'];
export function fonteOficial(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    return !HOSTS_LOJA.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

/** Specs sensíveis de peso para a compatibilidade: só com página oficial do fabricante em fontesSpecs. As dimensões de cooler/gabinete (provisórias da KaBuM até o C4) só geram aviso, ainda não erro. */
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
  precos: z.array(precoLojaSchema),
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
  const lojas = p.precos.map((x) => x.loja);
  const ok = p.precos.length === LOJAS.length && LOJAS.every((l) => lojas.filter((x) => x === l).length === 1);
  if (!ok) {
    ctx.addIssue({ code: 'custom', path: ['precos'], message: `produto deve ter exatamente as 3 lojas (${LOJAS.join(', ')}); veio: [${lojas.join(', ')}]` });
  }
  const sensiveis = specsDependentesDeFonte(p.specs);
  if (sensiveis.length && !p.fontesSpecs.some(fonteOficial)) {
    ctx.addIssue({ code: 'custom', path: ['fontesSpecs'], message: `${sensiveis.join(', ')} preenchido sem URL oficial (fabricante) em fontesSpecs` });
  }
});

export const produtosSchema = z.array(produtoSchema);

export type ProdutoValidado = z.infer<typeof produtoSchema>;
// Garante, em tempo de tipo, que o schema continua compatível com o contrato do lead.
export type _Compat = ProdutoValidado extends Produto ? true : never;
