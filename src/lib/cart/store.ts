// Estado do carrinho: só id e quantidade (nunca preço). Funções puras, sem DOM.
export const CART_KEY = 'techstore:cart:v1';
export const QTD_MAX = 20;

export interface ItemCarrinho { id: string; qtd: number }

/** Lê o JSON salvo. Versão diferente, JSON inválido ou itens malformados → descarta (carrinho vazio). */
export function lerItens(raw: string | null | undefined): ItemCarrinho[] {
  if (!raw) return [];
  try {
    const o = JSON.parse(raw) as { v?: unknown; itens?: unknown };
    if (o?.v !== 1 || !Array.isArray(o.itens)) return [];
    const vistos = new Set<string>();
    const itens: ItemCarrinho[] = [];
    for (const it of o.itens as { id?: unknown; qtd?: unknown }[]) {
      if (typeof it?.id !== 'string' || typeof it.qtd !== 'number' || !Number.isInteger(it.qtd) || it.qtd < 1) continue;
      if (vistos.has(it.id)) continue;
      vistos.add(it.id);
      itens.push({ id: it.id, qtd: Math.min(it.qtd, QTD_MAX) });
    }
    return itens;
  } catch {
    return [];
  }
}

export function serializarItens(itens: readonly ItemCarrinho[]): string {
  return JSON.stringify({ v: 1, itens });
}

export function adicionar(itens: readonly ItemCarrinho[], id: string, qtd = 1): ItemCarrinho[] {
  const existe = itens.some((i) => i.id === id);
  if (!existe) return [...itens, { id, qtd: Math.min(Math.max(1, qtd), QTD_MAX) }];
  return itens.map((i) => (i.id === id ? { id, qtd: Math.min(i.qtd + qtd, QTD_MAX) } : i));
}

/** `qtd < 1` remove o item. */
export function definirQtd(itens: readonly ItemCarrinho[], id: string, qtd: number): ItemCarrinho[] {
  if (!Number.isFinite(qtd) || qtd < 1) return itens.filter((i) => i.id !== id);
  return itens.map((i) => (i.id === id ? { id, qtd: Math.min(Math.floor(qtd), QTD_MAX) } : i));
}

export function remover(itens: readonly ItemCarrinho[], id: string): ItemCarrinho[] {
  return itens.filter((i) => i.id !== id);
}

export function totalDeUnidades(itens: readonly ItemCarrinho[]): number {
  return itens.reduce((n, i) => n + i.qtd, 0);
}
