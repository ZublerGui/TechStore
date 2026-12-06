// Validação do catálogo inteiro (usada por scripts/validate-catalog.ts e pelos testes).
import { fonteOficial, produtosSchema, specsDependentesDeFonte } from './schema.ts';
import type { Categoria } from './types.ts';

export interface Problema { arquivo: string; caminho: string; mensagem: string }

/** Valida uma lista de produtos lida de um arquivo. `categoriaEsperada` (opcional) vem do nome do arquivo. */
export function validarProdutos(dados: unknown, arquivo: string, categoriaEsperada?: Categoria): Problema[] {
  const r = produtosSchema.safeParse(dados);
  const problemas: Problema[] = [];
  if (!r.success) {
    for (const i of r.error.issues) {
      const [idx, ...resto] = i.path;
      const rotulo = typeof idx === 'number' && Array.isArray(dados) ? (dados[idx] as { id?: string } | undefined)?.id ?? `#${idx}` : String(idx ?? '');
      problemas.push({ arquivo, caminho: [rotulo, ...resto].join('.'), mensagem: i.message });
    }
    return problemas;
  }
  const ids = new Set<string>();
  const slugs = new Set<string>();
  for (const p of r.data) {
    if (ids.has(p.id)) problemas.push({ arquivo, caminho: p.id, mensagem: 'id duplicado' });
    if (slugs.has(p.slug)) problemas.push({ arquivo, caminho: p.id, mensagem: 'slug duplicado' });
    ids.add(p.id); slugs.add(p.slug);
    if (categoriaEsperada && p.categoria !== categoriaEsperada) {
      problemas.push({ arquivo, caminho: p.id, mensagem: `categoria "${p.categoria}" no arquivo de "${categoriaEsperada}"` });
    }
  }
  return problemas;
}

/** Detecta ids/slugs repetidos entre arquivos. */
export function duplicadosEntreArquivos(porArquivo: Record<string, { id: string; slug: string }[]>): Problema[] {
  const vistos = new Map<string, string>();
  const out: Problema[] = [];
  for (const [arquivo, lista] of Object.entries(porArquivo)) {
    for (const { id, slug } of lista) {
      for (const k of [`id:${id}`, `slug:${slug}`]) {
        const antes = vistos.get(k);
        if (antes && antes !== arquivo) out.push({ arquivo, caminho: id, mensagem: `${k} já existe em ${antes}` });
        vistos.set(k, arquivo);
      }
    }
  }
  return out;
}

/**
 * Avisos (não falham o validate): alturaMm de cooler e gpuMaxMm/coolerMaxMm de gabinete sem URL oficial em fontesSpecs.
 * São erros no modo padrão do validate (use --permissivo para só avisar). Quando o C4 confirmar (ou anular) esses valores, tornar estrito o padrão.
 */
export function avisosProvisorios(dados: unknown, arquivo: string): Problema[] {
  const r = produtosSchema.safeParse(dados);
  if (!r.success) return [];
  return r.data
    .filter((p) => specsDependentesDeFonte(p.specs, true).length > 0 && !p.fontesSpecs.some(fonteOficial))
    .map((p) => ({ arquivo, caminho: p.id, mensagem: `${specsDependentesDeFonte(p.specs, true).join(", ")} provisório: sem página oficial do fabricante em fontesSpecs` }));
}
