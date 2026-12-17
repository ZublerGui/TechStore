// <cart-page>: carrinho completo (itens, total no PIX e no cartão, checklist de compatibilidade).
import { definirQtd, remover } from '../lib/cart/store.ts';
import { aoMudar, anunciar, carregar, carregarMapa, salvar } from '../lib/cart/browser.ts';
import { totalDoCarrinho } from '../lib/cart/totais.ts';
import type { MapaCarrinho } from '../lib/cart/totais.ts';
import { formatBRL } from '../lib/catalog/preco.ts';
import type { Produto } from '../lib/catalog/types.ts';
import { checarSelecao, rotuloStatus, selecaoDeProdutos, statusGeral, TEXTO_NAO_VERIFICAVEL } from '../lib/compat/index.ts';
import { h, icone } from './dom.ts';
import { botaoRemover, precoDaLinha, stepper } from './cart-render.ts';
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
        h('p', { class: 'cp-vazio__titulo' }, 'Seu carrinho está vazio.'),
        h('p', { class: 'cp-vazio__dica' }, 'Adicione peças nas listagens para ver o total e checar a compatibilidade.'),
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
    const mt = totalDoCarrinho(itens, mapa);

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

    // 2. total (preço próprio da TechStore: PIX e cartão em 10×)
    const menor = h('div', { class: 'cp-menor' },
      h('p', { class: 'caption' }, 'Total no PIX'),
      h('p', { class: 'cart-total num' }, formatBRL(mt.total)),
      ...(mt.prazo ? [h('p', { class: 'cp-nota num' }, `ou ${formatBRL(mt.prazo.total)} no cartão em ${mt.prazo.parcelas}× de ${formatBRL(mt.prazo.valorParcela)} sem juros`)] : []),
      h('p', { class: 'cp-nota' }, 'Preços da tabela TechStore, definidos pelo desempenho de cada peça. Frete não incluso.'),
      ...(mt.descartados ? [h('p', { class: 'cart-aviso' }, `Fora do total (saíram do catálogo): ${mt.descartados} ${mt.descartados === 1 ? 'item' : 'itens'}.`)] : []),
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
    );
  }
}

customElements.define('cart-page', CartPage);
