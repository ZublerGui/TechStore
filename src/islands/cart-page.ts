// <cart-page>: carrinho completo (itens, totais por loja, menor total, checklist de compatibilidade).
import { definirQtd, remover } from '../lib/cart/store.ts';
import { aoMudar, anunciar, carregar, carregarMapa, salvar } from '../lib/cart/browser.ts';
import { menorTotal, situacaoDoTotal, totaisPorLoja } from '../lib/cart/totais.ts';
import type { MapaCarrinho } from '../lib/cart/totais.ts';
import { formatBRL } from '../lib/catalog/preco.ts';
import { LOJAS } from '../lib/catalog/types.ts';
import type { Produto } from '../lib/catalog/types.ts';
import { checarSelecao, rotuloStatus, selecaoDeProdutos, statusGeral, TEXTO_NAO_VERIFICAVEL } from '../lib/compat/index.ts';
import { h, icone } from './dom.ts';
import { botaoRemover, fontePreco, precoDaLinha, semPreco, stepper } from './cart-render.ts';
import { url } from '../lib/url.ts';

/** O rótulo já diz "não foi possível checar"; a explicação começa depois dos dois-pontos. */
function limparMensagem(m: string): string {
  const t = m.replace(/^não foi possível checar:\s*/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

class CartPage extends HTMLElement {
  private mapa: MapaCarrinho | null = null;
  private erro = false;

  async connectedCallback() {
    this.render();
    aoMudar(() => this.render());
    try { this.mapa = await carregarMapa(); } catch { this.erro = true; }
    this.render();
  }

  private render() {
    const itens = carregar();
    this.setAttribute('aria-busy', String(!this.mapa && !this.erro && itens.length > 0));
    if (itens.length === 0) {
      this.replaceChildren(h('div', { class: 'cp-vazio crop-marks' },
        h('p', { class: 'caption cp-vazio__fig' }, 'FIG. 00.00 — 0 ITENS'),
        h('p', { class: 'cp-vazio__titulo' }, 'Seu carrinho está vazio.'),
        h('p', { class: 'cp-vazio__dica' }, 'Adicione peças nas listagens para comparar o total nas três lojas e checar a compatibilidade.'),
        h('a', { class: 'btn btn--primario btn--md', href: url('/processadores') }, h('span', { class: 'btn__label' }, 'Ver processadores')),
      ));
      return;
    }
    if (this.erro) { this.replaceChildren(h('p', { class: 'cp-vazio__titulo' }, 'Não foi possível carregar os preços. Recarregue a página.')); return; }
    const mapa = this.mapa;
    if (!mapa) { this.replaceChildren(h('p', { class: 'cart-vazio' }, 'Carregando preços…')); return; }

    const acoes = {
      mudar: (id: string, qtd: number) => salvar(definirQtd(carregar(), id, qtd)),
      remover: (id: string) => { const n = mapa[id]?.nome ?? 'Item'; salvar(remover(carregar(), id)); anunciar(`${n} removido do carrinho.`); },
    };
    const mt = menorTotal(itens, mapa);
    const porLoja = totaisPorLoja(itens, mapa);

    // 1. itens
    const lista = h('ul', { class: 'cart-lista', role: 'list' });
    for (const l of mt.linhas) {
      lista.append(h('li', { class: 'cart-item cart-item--ico cp-item' },
        icone(l.produto.categoria),
        h('div', { class: 'cart-item__corpo' },
          h('a', { class: 'cart-item__nome', href: url(`/produto/${l.produto.slug}`) }, l.produto.nome),
          precoDaLinha(l),
          h('div', { class: 'cart-item__acoes' }, stepper(l, acoes), botaoRemover(l, acoes)),
        ),
      ));
    }

    // 2. matriz item × loja
    const cab = h('tr', {}, h('th', { scope: 'col' }, 'Item'), ...LOJAS.map((l) => h('th', { scope: 'col' }, l)));
    const corpo = porLoja[0]!.linhas.map((_, i) => {
      const tds = porLoja.map((t) => {
        const l = t.linhas[i]!;
        return h('td', { 'data-rotulo': t.loja }, l.preco
          ? h('div', {}, h('strong', { class: 'num' }, l.item.qtd > 1 ? `${l.item.qtd} × ${formatBRL(l.preco.precoPix)} = ${formatBRL(l.subtotal)}` : formatBRL(l.preco.precoPix)), h('br'), fontePreco(l.preco, true))
          : semPreco());
      });
      return h('tr', {}, h('th', { scope: 'row' }, porLoja[0]!.linhas[i]!.produto.nome), ...tds);
    });
    const rodape = h('tr', { class: 'cp-total' }, h('th', { scope: 'row' }, 'Total na loja'),
      ...porLoja.map((t) => {
        // nunca exibir R$ 0,00; parcial nunca é somado como se fosse completo
        const st = situacaoDoTotal(t);
        if (st.tipo === 'sem-preco') return h('td', { 'data-rotulo': t.loja }, semPreco(), h('br'), h('span', { class: 'cp-inc' }, 'nenhum item com preço nesta loja'));
        return h('td', { 'data-rotulo': t.loja },
          h('strong', { class: 'num' }, formatBRL(t.total)), h('br'),
          h('span', { class: st.tipo === 'completo' ? 'cp-ok' : 'cp-inc' }, st.tipo === 'completo' ? `completo (${st.de} de ${st.de} itens)` : `incompleto (${st.com} de ${st.de} itens com preço)`));
      }));
    const tabela = h('table', { class: 'cp-tabela' },
      h('caption', { class: 'caption' }, 'Total por loja no PIX (cada preço com loja, link e data da consulta)'),
      h('thead', {}, cab), h('tbody', {}, ...corpo), h('tfoot', {}, rodape));

    // 3. menor total
    const menor = h('div', { class: 'cp-menor' },
      h('p', { class: 'caption' }, 'Menor total possível (cada item na loja mais barata, PIX)'),
      h('p', { class: 'cart-total num' }, formatBRL(mt.total)),
      h('p', { class: 'cp-nota' }, 'Soma dos menores preços de cada item listados acima, podendo misturar lojas. Frete não incluso.'),
      ...(mt.semPreco.length ? [h('p', { class: 'cart-aviso' }, `Fora do total (preço não encontrado): ${mt.semPreco.map((l) => l.produto.nome).join(', ')}.`)] : []),
    );

    // 4. compatibilidade
    const produtos = mt.linhas.map((l) => ({ ...l.produto, imagens: [], fontesSpecs: [] }) as unknown as Produto);
    const resultados = checarSelecao(selecaoDeProdutos(produtos));
    const geral = statusGeral(resultados);
    const checklist = h('ul', { class: 'cp-check', role: 'list' },
      ...resultados.map((r) => h('li', { class: `cp-st cp-st--${r.status}` },
        h('strong', {}, rotuloStatus(r.status)), ` · ${limparMensagem(r.mensagem)}`)),
    );
    const compat = h('section', { class: 'cp-sec', 'aria-labelledby': 'cp-compat' },
      h('h2', { id: 'cp-compat', class: 'cp-h2' }, 'Checklist de compatibilidade'),
      resultados.length
        ? h('p', { class: 'cp-nota' }, `Resultado geral: ${rotuloStatus(geral)}.`)
        : h('p', { class: 'cp-nota' }, `Sem pares de peças para comparar (ex. processador + placa-mãe): ${TEXTO_NAO_VERIFICAVEL}.`),
      checklist,
    );

    const limpar = h('button', { type: 'button', class: 'cart-rm' }, 'Limpar carrinho');
    limpar.addEventListener('click', () => { salvar([]); anunciar('Carrinho esvaziado.'); });

    this.replaceChildren(
      h('div', { class: 'cp-topo' },
        h('section', { class: 'cp-sec', 'aria-labelledby': 'cp-itens' }, h('h2', { id: 'cp-itens', class: 'cp-h2' }, 'Itens'), lista, limpar),
        h('div', { class: 'cp-lateral' }, menor, compat)),
      h('section', { class: 'cp-sec', 'aria-labelledby': 'cp-lojas' }, h('h2', { id: 'cp-lojas', class: 'cp-h2' }, 'Totais por loja'), tabela),
    );
  }
}

customElements.define('cart-page', CartPage);
