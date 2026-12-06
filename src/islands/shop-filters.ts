// <shop-filters>: filtros facetados e ordenação sobre cards já renderizados no build.
// Estado na URL: ?marca=AMD&marca=Intel&socket=AM5&ate=1500&so-preco=1&ord=maior-preco
// Sem JS a página mostra tudo na ordem "menor preço".
type Ordem = 'menor-preco' | 'maior-preco' | 'nome';
interface Card { el: HTMLElement; f: Record<string, string>; preco: number | null; rank: Record<Ordem, number> }
interface Estado { facetas: Record<string, Set<string>>; ate: number | null; soPreco: boolean; ord: Ordem }

const ORDENS: Ordem[] = ['menor-preco', 'maior-preco', 'nome'];

const atualizarRange = (el: HTMLInputElement) => (window as unknown as { techstoreUI?: { atualizarRange(e: HTMLInputElement): void } }).techstoreUI?.atualizarRange(el);

class ShopFilters extends HTMLElement {
  private form!: HTMLFormElement;
  private lista!: HTMLElement;
  private vazio!: HTMLElement;
  private resumo!: HTMLElement;
  private cards: Card[] = [];
  private faixaMax = 0;
  private ordemAtual: Ordem = 'menor-preco';

  connectedCallback() {
    this.form = this.querySelector('form')!;
    this.lista = this.querySelector('[data-lista]')!;
    this.vazio = this.querySelector('[data-vazio]')!;
    this.resumo = this.querySelector('[data-resumo]')!;
    this.faixaMax = Number(this.dataset.faixaMax) || 0;
    this.cards = [...this.lista.querySelectorAll<HTMLElement>('[data-card]')].map((el) => ({
      el,
      f: JSON.parse(el.dataset.f ?? '{}'),
      preco: el.dataset.preco ? Number(el.dataset.preco) : null,
      rank: { 'menor-preco': Number(el.dataset.rankMenorPreco), 'maior-preco': Number(el.dataset.rankMaiorPreco), nome: Number(el.dataset.rankNome) },
    }));

    // pequenas telas: painel de filtros começa fechado
    if (matchMedia('(max-width: 63.99em)').matches) this.querySelector('details')?.removeAttribute('open');

    this.aplicarUrlAoForm();
    this.form.addEventListener('submit', (e) => { e.preventDefault(); this.atualizar(true); });
    // o select de ordenação fica fora do <form> (só associado por form=): escutar no elemento inteiro
    this.addEventListener('change', () => this.atualizar(true));
    this.addEventListener('input', (e) => { if ((e.target as HTMLInputElement).type === 'range') this.atualizar(true); });
    this.querySelectorAll('[data-limpar]').forEach((b) => b.addEventListener('click', () => this.limpar()));
    window.addEventListener('popstate', () => { this.aplicarUrlAoForm(); this.atualizar(false); });
    this.atualizar(false);
  }

  private aplicarUrlAoForm() {
    const q = new URLSearchParams(location.search);
    for (const el of this.form.elements) {
      if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = q.getAll(el.name).includes(el.value);
    }
    const ate = this.form.elements.namedItem('ate') as HTMLInputElement | null;
    if (ate) { ate.value = q.get('ate') ?? String(this.faixaMax); atualizarRange(ate); }
    const ord = document.getElementById('form-filtros') && (this.querySelector('select[name="ord"]') as HTMLSelectElement | null);
    if (ord) { const v = q.get('ord'); ord.value = ORDENS.includes(v as Ordem) ? v! : 'menor-preco'; }
  }

  private ler(): Estado {
    const facetas: Record<string, Set<string>> = {};
    for (const el of this.form.elements) {
      if (el instanceof HTMLInputElement && el.type === 'checkbox' && el.name !== 'so-preco' && el.checked) (facetas[el.name] ??= new Set()).add(el.value);
    }
    const ate = this.form.elements.namedItem('ate') as HTMLInputElement | null;
    const ordEl = this.querySelector<HTMLSelectElement>('select[name="ord"]');
    const ord = ORDENS.includes(ordEl?.value as Ordem) ? (ordEl!.value as Ordem) : 'menor-preco';
    const so = this.form.elements.namedItem('so-preco') as HTMLInputElement | null;
    const v = ate ? Number(ate.value) : NaN;
    return { facetas, ate: Number.isFinite(v) && v < this.faixaMax ? v : null, soPreco: !!so?.checked, ord };
  }

  private passa(c: Card, s: Estado, ignorar?: string): boolean {
    for (const [chave, aceitos] of Object.entries(s.facetas)) {
      if (chave === ignorar || aceitos.size === 0) continue;
      const v = c.f[chave];
      if (v === undefined || !aceitos.has(v)) return false;
    }
    if (s.soPreco && c.preco === null) return false;
    if (s.ate !== null && (c.preco === null || c.preco > s.ate)) return false;
    return true;
  }

  private atualizar(gravarUrl: boolean) {
    const s = this.ler();
    let visiveis = 0;
    for (const c of this.cards) {
      const ok = this.passa(c, s);
      c.el.hidden = !ok;
      if (ok) visiveis++;
    }
    if (s.ord !== this.ordemAtual) {
      this.ordemAtual = s.ord;
      const ordenados = [...this.cards].sort((a, b) => a.rank[s.ord] - b.rank[s.ord]);
      this.lista.append(...ordenados.map((c) => c.el));
    }
    // contagens disjuntivas
    for (const el of this.form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
      if (el.name === 'so-preco') continue;
      const n = this.cards.filter((c) => c.f[el.name] === el.value && this.passa(c, s, el.name)).length;
      const cont = el.closest('label')?.querySelector('.check__count');
      if (cont?.firstChild) cont.firstChild.nodeValue = String(n);
      const sr = cont?.querySelector('.sr-only');
      if (sr) sr.textContent = n === 1 ? ' produto' : ' produtos';
    }
    this.resumo.textContent = `${visiveis} ${visiveis === 1 ? 'produto' : 'produtos'}`;
    this.lista.hidden = visiveis === 0;
    this.vazio.hidden = visiveis !== 0;
    if (gravarUrl) this.gravar(s);
  }

  private gravar(s: Estado) {
    const q = new URLSearchParams();
    for (const [k, vs] of Object.entries(s.facetas)) for (const v of vs) q.append(k, v);
    if (s.ate !== null) q.set('ate', String(s.ate));
    if (s.soPreco) q.set('so-preco', '1');
    if (s.ord !== 'menor-preco') q.set('ord', s.ord);
    const qs = q.toString();
    history.replaceState(null, '', qs ? `?${qs}` : location.pathname);
  }

  private limpar() {
    for (const el of this.form.elements) if (el instanceof HTMLInputElement && el.type === 'checkbox') el.checked = false;
    const ate = this.form.elements.namedItem('ate') as HTMLInputElement | null;
    if (ate) { ate.value = String(this.faixaMax); atualizarRange(ate); }
    const ord = this.querySelector<HTMLSelectElement>('select[name="ord"]');
    if (ord) ord.value = 'menor-preco';
    this.atualizar(true);
    this.querySelector<HTMLElement>('input, select')?.focus();
  }
}

customElements.define('shop-filters', ShopFilters);
