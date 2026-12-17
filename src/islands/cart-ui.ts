// Ilhas globais do carrinho (todas as páginas da loja): <cart-add>, <cart-count>, <cart-drawer>.
import { adicionar, definirQtd, remover, totalDeUnidades } from '../lib/cart/store.ts';
import { aoMudar, anunciar, carregar, carregarMapa, salvar } from '../lib/cart/browser.ts';
import { totalDoCarrinho } from '../lib/cart/totais.ts';
import type { MapaCarrinho } from '../lib/cart/totais.ts';
import { formatBRL } from '../lib/catalog/preco.ts';
import { h, icone } from './dom.ts';
import { botaoRemover, precoDaLinha, stepper } from './cart-render.ts';
import { url } from '../lib/url.ts';

const plural = (n: number) => (n === 1 ? '1 item' : `${n} itens`);

class CartAdd extends HTMLElement {
  private timer = 0;
  private ver: HTMLAnchorElement | null = null;

  connectedCallback() {
    this.addEventListener('click', (e) => {
      const btn = (e.target as Element).closest('button');
      if (!btn || btn.disabled) return;
      const id = this.dataset.id;
      if (!id) return;
      const itens = adicionar(carregar(), id);
      salvar(itens);
      anunciar(`${this.dataset.nome ?? 'Produto'} adicionado ao carrinho. Carrinho com ${plural(totalDeUnidades(itens))}.`);
      this.feedback(btn);
    });
  }

  /** Retorno no próprio botão por ~2 s, com link "ver carrinho" (sem abrir o drawer a cada clique). */
  private feedback(btn: HTMLButtonElement) {
    const label = btn.querySelector('.btn__label');
    const texto = label?.firstChild;
    if (!texto || texto.nodeType !== Node.TEXT_NODE) return;
    const original = this.dataset.rotulo ??= texto.nodeValue ?? '';
    texto.nodeValue = 'Adicionado ✓';
    if (!this.ver) {
      this.ver = h('a', { class: 'cart-add__ver', href: url('/carrinho'), 'data-cart-open': '' }, 'ver carrinho');
      this.append(this.ver);
    }
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      texto.nodeValue = original;
      if (this.ver && document.activeElement !== this.ver) { this.ver.remove(); this.ver = null; }
    }, 2000);
  }
}

class CartCount extends HTMLElement {
  private off?: () => void;
  connectedCallback() {
    const atualizar = () => { this.textContent = String(totalDeUnidades(carregar())); };
    atualizar();
    this.off = aoMudar(atualizar);
  }
  disconnectedCallback() { this.off?.(); }
}

class CartDrawer extends HTMLElement {
  private dialog!: HTMLDialogElement;
  private corpo!: HTMLElement;
  private rodape!: HTMLElement;
  private mapa: MapaCarrinho | null = null;
  private erro = false;
  private opener: HTMLElement | null = null;

  connectedCallback() {
    this.dialog = this.querySelector('dialog')!;
    this.corpo = this.querySelector('[data-cart-corpo]')!;
    this.rodape = this.querySelector('[data-cart-rodape]')!;
    document.addEventListener('click', (e) => {
      const a = (e.target as Element).closest('[data-cart-open]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      this.opener = a as HTMLElement;
      this.abrir();
    });
    this.querySelectorAll('[data-cart-close]').forEach((b) => b.addEventListener('click', () => this.dialog.close()));
    // clique no fundo (backdrop) fecha
    this.dialog.addEventListener('click', (e) => { if (e.target === this.dialog) this.dialog.close(); });
    // Safari não foca links ao clicar: devolver o foco ao gatilho ao fechar (WCAG 2.4.3)
    this.dialog.addEventListener('close', () => { this.opener?.focus(); this.opener = null; });
    aoMudar(() => { if (this.dialog.open) this.render(); });
  }

  private async abrir() {
    this.dialog.showModal();
    this.render();
    if (!this.mapa) {
      try { this.mapa = await carregarMapa(); this.erro = false; } catch { this.erro = true; }
      this.render();
    }
  }

  private render() {
    const itens = carregar();
    this.corpo.replaceChildren();
    this.rodape.replaceChildren();
    this.corpo.setAttribute('aria-busy', String(!this.mapa && !this.erro));
    if (itens.length === 0) {
      this.corpo.append(h('p', { class: 'cart-vazio' }, 'Seu carrinho está vazio.'), h('p', { class: 'cart-vazio-dica' }, 'Adicione peças pelas listagens ou monte um PC completo em Monte seu PC.'));
      return;
    }
    if (this.erro) { this.corpo.append(h('p', { class: 'cart-vazio' }, 'Não foi possível carregar os preços. Recarregue a página.')); return; }
    if (!this.mapa) { this.corpo.append(h('p', { class: 'cart-vazio' }, 'Carregando preços…')); return; }

    const mt = totalDoCarrinho(itens, this.mapa);
    const acoes = {
      mudar: (id: string, qtd: number) => { salvar(definirQtd(carregar(), id, qtd)); },
      remover: (id: string) => {
        const nome = this.mapa?.[id]?.nome ?? 'Item';
        salvar(remover(carregar(), id));
        anunciar(`${nome} removido do carrinho.`);
      },
    };
    const lista = h('ul', { class: 'cart-lista', role: 'list' });
    for (const l of mt.linhas) {
      lista.append(h('li', { class: 'cart-item cart-item--ico' },
        icone(l.produto.categoria),
        h('div', { class: 'cart-item__corpo' },
          h('a', { class: 'cart-item__nome', href: url(`/produto/${l.produto.slug}`) }, l.produto.nome),
          precoDaLinha(l),
          h('div', { class: 'cart-item__acoes' }, stepper(l, acoes), botaoRemover(l, acoes)),
        ),
      ));
    }
    this.corpo.append(lista);
    this.rodape.append(
      h('p', { class: 'cart-total-rotulo caption' }, 'Total no PIX'),
      h('p', { class: 'cart-total num' }, formatBRL(mt.total)),
      ...(mt.prazo ? [h('p', { class: 'cart-fonte num' }, `ou ${formatBRL(mt.prazo.total)} em ${mt.prazo.parcelas}× de ${formatBRL(mt.prazo.valorParcela)} sem juros`)] : []),
      ...(mt.descartados ? [h('p', { class: 'cart-aviso' }, `Fora do total (saíram do catálogo): ${plural(mt.descartados)}.`)] : []),
    );
  }
}

customElements.define('cart-add', CartAdd);
customElements.define('cart-count', CartCount);
customElements.define('cart-drawer', CartDrawer);
