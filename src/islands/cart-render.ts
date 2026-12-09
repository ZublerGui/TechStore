// Renderização do carrinho (drawer e página). Preço sempre com loja, link e data da consulta.
import { formatBRL, formatData, origemTexto, precoDesatualizado, TEXTO_SEM_PRECO } from '../lib/catalog/preco.ts';
import type { PrecoLoja } from '../lib/catalog/types.ts';
import type { LinhaLoja } from '../lib/cart/totais.ts';
import { h } from './dom.ts';

/** Linha "Loja · R$ · consultado em DD/MM/AAAA · via X [pode estar desatualizado]". */
export function fontePreco(p: PrecoLoja & { precoPix: number }, compacto = false): HTMLElement {
  // compacto: a loja já aparece no cabeçalho da coluna; o link vira "ver produto"
  const loja = p.url
    ? h('a', { href: p.url, target: '_blank', rel: 'noopener', class: 'cart-link' }, compacto ? 'ver produto ↗' : p.loja, h('span', { class: 'sr-only' }, compacto ? ` na ${p.loja} (abre em nova aba)` : ' (abre em nova aba)'))
    : h('span', {}, compacto ? 'sem link' : p.loja);
  const origem = origemTexto(p.origem);
  const el = h('span', { class: 'cart-fonte num' },
    loja,
    p.origem === 'estimativa' ? ' · preço estimado em ' : ' · preço consultado em ', h('time', { datetime: p.verificadoEm ?? '' }, formatData(p.verificadoEm)),
    origem ? ` · ${origem}` : '',
  );
  if (precoDesatualizado(p.verificadoEm)) el.append(' ', h('span', { class: 'cart-selo' }, 'pode estar desatualizado'));
  return el;
}

export function semPreco(): HTMLElement {
  return h('span', { class: 'cart-nulo' }, TEXTO_SEM_PRECO);
}

export interface AcoesQtd {
  mudar(id: string, qtd: number): void;
  remover(id: string): void;
}

export function stepper(linha: LinhaLoja, acoes: AcoesQtd): HTMLElement {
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

export function botaoRemover(linha: LinhaLoja, acoes: AcoesQtd): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'cart-rm' }, 'Remover', h('span', { class: 'sr-only' }, ` ${linha.produto.nome} do carrinho`));
  b.addEventListener('click', () => acoes.remover(linha.item.id));
  return b;
}

/** Bloco "menor preço" de uma linha: unitário × qtd, com fonte. */
export function precoDaLinha(l: LinhaLoja): HTMLElement {
  if (!l.preco) return h('p', { class: 'cart-preco' }, semPreco());
  const qtd = l.item.qtd;
  return h('p', { class: 'cart-preco' },
    h('strong', { class: 'num' }, qtd > 1 ? `${qtd} × ${formatBRL(l.preco.precoPix)} = ${formatBRL(l.subtotal)}` : formatBRL(l.preco.precoPix)),
    h('br'),
    fontePreco(l.preco),
  );
}
