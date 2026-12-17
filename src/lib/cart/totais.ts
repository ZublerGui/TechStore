// Totais do carrinho com o preço próprio da TechStore (decisão do dono, 17/12/2026). Funções puras.
import { parcelamento } from '../catalog/precificacao.ts';
import type { Categoria, PrecoProprio, Specs } from '../catalog/types.ts';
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
  indice: number;
  preco: PrecoProprio;
}
export type MapaCarrinho = Record<string, ProdutoCarrinho>;

export interface LinhaCarrinho {
  item: ItemCarrinho;
  produto: ProdutoCarrinho;
  /** Preço unitário no PIX. */
  unitario: number;
  subtotal: number;
}

export interface TotalCarrinho {
  linhas: LinhaCarrinho[];
  /** Soma no PIX; `null` com o carrinho vazio (nunca R$ 0,00). */
  total: number | null;
  /** Mesmo total no cartão, em 10× sem juros. `null` com o carrinho vazio. */
  prazo: { total: number; parcelas: number; valorParcela: number } | null;
  /** Itens salvos que não existem mais no catálogo (ex. produto retirado): ficam fora do total. */
  descartados: number;
}

const arred = (n: number) => Math.round(n * 100) / 100;

export function totalDoCarrinho(itens: readonly ItemCarrinho[], mapa: MapaCarrinho): TotalCarrinho {
  const linhas = itens
    .filter((i) => mapa[i.id])
    .map<LinhaCarrinho>((item) => {
      const produto = mapa[item.id]!;
      return { item, produto, unitario: produto.preco.pix, subtotal: arred(produto.preco.pix * item.qtd) };
    });
  const total = linhas.length ? arred(linhas.reduce((s, l) => s + l.subtotal, 0)) : null;
  return { linhas, total, prazo: total === null ? null : parcelamento(total), descartados: itens.length - linhas.length };
}
