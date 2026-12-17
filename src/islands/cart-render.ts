// Renderização do carrinho (drawer e página). Preço próprio da TechStore, no PIX.
import { formatBRL, TEXTO_SEM_PRECO } from '../lib/catalog/preco.ts';
import type { LinhaCarrinho } from '../lib/cart/totais.ts';
import { h } from './dom.ts';

export function semPreco(): HTMLElement {
  return h('span', { class: 'cart-nulo' }, TEXTO_SEM_PRECO);
}

export interface AcoesQtd {
  mudar(id: string, qtd: number): void;
  remover(id: string): void;
}

export function stepper(linha: LinhaCarrinho, acoes: AcoesQtd): HTMLElement {
  const { item, produto } = linha;
  const btn = (txt: string, rotulo: string, fn: () => void, off = false) => {
    const b = h('button', { type: 'button', class: 'cart-qbtn vidro-ctl', 'aria-label': rotulo, disabled: off }, txt);
    b.addEventListener('click', fn);
    return b;
  };
  return h('div', { class: 'cart-qtd', role: 'group', 'aria-label': `Quantidade de ${produto.nome}` },
    btn('−', `Diminuir quantidade de ${produto.nome}`, () => acoes.mudar(item.id, item.qtd - 1), item.qtd <= 1),
    h('output', { class: 'num' }, String(item.qtd)),
    btn('+', `Aumentar quantidade de ${produto.nome}`, () => acoes.mudar(item.id, item.qtd + 1)),
  );
}

export function botaoRemover(linha: LinhaCarrinho, acoes: AcoesQtd): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'cart-rm' }, 'Remover', h('span', { class: 'sr-only' }, ` ${linha.produto.nome} do carrinho`));
  b.addEventListener('click', () => acoes.remover(linha.item.id));
  return b;
}

/** Preço de uma linha: unitário × qtd = subtotal, no PIX. */
export function precoDaLinha(l: LinhaCarrinho): HTMLElement {
  const qtd = l.item.qtd;
  return h('p', { class: 'cart-preco' },
    h('strong', { class: 'num' }, qtd > 1 ? `${qtd} × ${formatBRL(l.unitario)} = ${formatBRL(l.subtotal)}` : formatBRL(l.unitario)),
    h('span', { class: 'cart-fonte' }, ' no PIX'),
  );
}
