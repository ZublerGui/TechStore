// Validação do catálogo inteiro (usada por scripts/validate-catalog.ts e pelos testes).
import { indiceCalculado, inversoesDePreco, tabelaDePrecos } from './precificacao.ts';
import { fonteOficial, produtosSchema, specsDependentesDeFonte } from './schema.ts';
import type { Categoria, Produto } from './types.ts';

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

/**
 * Coerência da precificação própria (decisão do dono, 17/12/2026), sobre o catálogo inteiro:
 *  - índice calculado das specs bate com o JSON (categorias com índice calculado);
 *  - preço do JSON = tabela de preços da fórmula (ninguém edita preço à mão);
 *  - nenhum produto mais fraco custa igual ou mais que um mais forte da mesma categoria.
 */
export function coerenciaDePrecos(produtos: readonly Produto[], arquivoDe: (p: Produto) => string = (p) => `${p.categoria}.json`): Problema[] {
  const out: Problema[] = [];
  for (const p of produtos) {
    const calc = indiceCalculado(p.specs);
    if (calc !== null && Math.abs(calc - p.indice) > 0.05) {
      out.push({ arquivo: arquivoDe(p), caminho: `${p.id}.indice`, mensagem: `índice ${p.indice} difere do calculado pelas specs (${calc}); rode node scripts/gerar-catalogo.ts` });
    }
  }
  const tabela = tabelaDePrecos(produtos);
  for (const p of produtos) {
    const esperado = tabela.get(p.id);
    if (esperado !== undefined && Math.abs(esperado - p.preco.pix) > 0.001) {
      out.push({ arquivo: arquivoDe(p), caminho: `${p.id}.preco.pix`, mensagem: `preço ${p.preco.pix} difere da fórmula (${esperado}); rode node scripts/gerar-catalogo.ts` });
    }
  }
  for (const [fraco, forte] of inversoesDePreco(produtos)) {
    const a = produtos.find((p) => p.id === fraco)!;
    out.push({ arquivo: arquivoDe(a), caminho: fraco, mensagem: `custa igual ou mais que ${forte}, que tem índice maior` });
  }
  return out;
}
