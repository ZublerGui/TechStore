// Camada de navegador do carrinho: localStorage + eventos + dados de preço. Só roda no cliente.
import { CART_KEY, lerItens, serializarItens } from './store.ts';
import type { ItemCarrinho } from './store.ts';
import type { MapaCarrinho } from './totais.ts';
import { url } from '../url.ts';

const EVENTO = 'techstore:cart';

export function carregar(): ItemCarrinho[] {
  try {
    return lerItens(localStorage.getItem(CART_KEY));
  } catch {
    return [];
  }
}

export function salvar(itens: readonly ItemCarrinho[]): void {
  try {
    localStorage.setItem(CART_KEY, serializarItens(itens));
  } catch {
    /* armazenamento indisponível: o estado vive só nesta aba */
  }
  window.dispatchEvent(new CustomEvent(EVENTO));
}

/** Chama `fn` quando o carrinho muda nesta aba ou em outra. Devolve a função de cancelamento. */
export function aoMudar(fn: () => void): () => void {
  const local = () => fn();
  const outra = (e: StorageEvent) => { if (e.key === CART_KEY || e.key === null) fn(); };
  window.addEventListener(EVENTO, local);
  window.addEventListener('storage', outra);
  return () => { window.removeEventListener(EVENTO, local); window.removeEventListener('storage', outra); };
}

let mapa: Promise<MapaCarrinho> | null = null;
export function carregarMapa(): Promise<MapaCarrinho> {
  mapa ??= fetch(url('/carrinho-dados.json'))
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<MapaCarrinho>; })
    .catch((e) => { mapa = null; throw e; });
  return mapa;
}

/** Anuncia para leitores de tela na região aria-live do layout. */
export function anunciar(msg: string): void {
  const el = document.getElementById('cart-live');
  if (!el) return;
  el.textContent = '';
  // troca assíncrona garante que a mesma frase seja lida de novo
  setTimeout(() => { el.textContent = msg; }, 30);
}
