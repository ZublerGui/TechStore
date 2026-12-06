// Totais do carrinho. Todo valor vem acompanhado da linha de preço que o originou
// (loja, url, verificadoEm, origem), para a UI poder exibir a fonte (seção 8).
import { elegivel, menorPreco } from '../catalog/preco.ts';
import { LOJAS } from '../catalog/types.ts';
import type { Categoria, Loja, PrecoLoja, Specs } from '../catalog/types.ts';
import type { ItemCarrinho } from './store.ts';

/** Fatia do produto que viaja para o navegador (/carrinho-dados.json). */
export interface ProdutoCarrinho {
  id: string;
  slug: string;
  nome: string;
  marca: string;
  modelo: string;
  categoria: Categoria;
  specs: Specs;
  precos: PrecoLoja[];
}
export type MapaCarrinho = Record<string, ProdutoCarrinho>;

export interface LinhaLoja {
  item: ItemCarrinho;
  produto: ProdutoCarrinho;
  /** `null` = esta loja não tem preço elegível para o item ("preço não encontrado"). */
  preco: (PrecoLoja & { precoPix: number }) | null;
  subtotal: number | null;
}
export interface TotalLoja {
  loja: Loja;
  linhas: LinhaLoja[];
  /** Soma só dos itens com preço; `null` se nenhum item tem preço nesta loja (nunca 0). */
  total: number | null;
  /** `true` se todos os itens têm preço nesta loja. */
  completo: boolean;
  faltando: number;
}

export function totaisPorLoja(itens: readonly ItemCarrinho[], mapa: MapaCarrinho): TotalLoja[] {
  const conhecidos = itens.filter((i) => mapa[i.id]);
  return LOJAS.map((loja) => {
    const linhas = conhecidos.map<LinhaLoja>((item) => {
      const produto = mapa[item.id]!;
      const p = produto.precos.find((x) => x.loja === loja);
      const preco = p && elegivel(p) ? p : null;
      return { item, produto, preco, subtotal: preco ? arred(preco.precoPix * item.qtd) : null };
    });
    const faltando = linhas.filter((l) => l.preco === null).length;
    const total = faltando === linhas.length ? null : arred(linhas.reduce((s, l) => s + (l.subtotal ?? 0), 0));
    return { loja, linhas, total, completo: linhas.length > 0 && faltando === 0, faltando };
  });
}

export interface MenorTotal {
  linhas: LinhaLoja[];
  /** `null` se nenhum item tem preço elegível (nunca 0). */
  total: number | null;
  semPreco: LinhaLoja[];
}

/** Menor total possível: cada item pela loja de menor preço PIX elegível (pode misturar lojas). */
export function menorTotal(itens: readonly ItemCarrinho[], mapa: MapaCarrinho): MenorTotal {
  const linhas = itens
    .filter((i) => mapa[i.id])
    .map<LinhaLoja>((item) => {
      const produto = mapa[item.id]!;
      const preco = menorPreco(produto);
      return { item, produto, preco, subtotal: preco ? arred(preco.precoPix * item.qtd) : null };
    });
  const semPreco = linhas.filter((l) => l.preco === null);
  return {
    linhas,
    total: linhas.length === 0 || semPreco.length === linhas.length ? null : arred(linhas.reduce((s, l) => s + (l.subtotal ?? 0), 0)),
    semPreco,
  };
}

const arred = (n: number) => Math.round(n * 100) / 100;

export type SituacaoTotal =
  | { tipo: 'sem-preco' }
  | { tipo: 'incompleto'; com: number; de: number }
  | { tipo: 'completo'; de: number };

/**
 * Como exibir o total de uma loja. Sem nenhum item com preço → `sem-preco` (a UI mostra "preço não encontrado",
 * nunca R$ 0,00). Com parte dos itens → `incompleto` (total parcial marcado "N de M itens").
 */
export function situacaoDoTotal(t: Pick<TotalLoja, 'linhas'>): SituacaoTotal {
  const de = t.linhas.length;
  const com = t.linhas.filter((l) => l.preco !== null).length;
  if (com === 0) return { tipo: 'sem-preco' };
  return com === de ? { tipo: 'completo', de } : { tipo: 'incompleto', com, de };
}
