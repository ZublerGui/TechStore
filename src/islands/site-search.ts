// <site-search>: busca no índice estático /busca-indice.json (ignora acento e caixa).
import { formatBRL, formatData, precoDesatualizado, TEXTO_SEM_PRECO } from '../lib/catalog/preco.ts';
import { ROTULO_CATEGORIA, normalizar } from '../lib/catalog/consulta.ts';
import type { Categoria } from '../lib/catalog/types.ts';
import { h, icone } from './dom.ts';
import { url } from '../lib/url.ts';

interface Entrada { s: string; n: string; c: Categoria; k: string; p: number | null; l: string | null; d: string | null; e?: 1 }

let indice: Promise<Entrada[]> | null = null;
const carregar = () => (indice ??= fetch(url('/busca-indice.json')).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<Entrada[]>; }).catch((e) => { indice = null; throw e; }));

function buscar(lista: Entrada[], consulta: string): Entrada[] {
  const termos = normalizar(consulta).split(' ').filter(Boolean);
  if (!termos.length) return [];
  const out: { e: Entrada; pts: number; i: number }[] = [];
  lista.forEach((e, i) => {
    const palavras = new Set(e.k.split(' '));
    const nome = normalizar(e.n);
    let pts = 0;
    for (const t of termos) {
      const acha = t.length >= 3 ? e.k.includes(t) : e.k.split(' ').some((w) => w.startsWith(t));
      if (!acha) return;
      pts += palavras.has(t) ? 2 : 1;
      if (nome.startsWith(t)) pts += 1;
    }
    out.push({ e, pts, i });
  });
  return out.sort((a, b) => b.pts - a.pts || a.i - b.i).map((x) => x.e);
}

class SiteSearch extends HTMLElement {
  private input!: HTMLInputElement;
  private status!: HTMLElement;
  private lista!: HTMLElement;
  private vazio!: HTMLElement;
  private timer = 0;

  connectedCallback() {
    this.input = this.querySelector('input[type="search"]')!;
    this.status = this.querySelector('[data-status]')!;
    this.lista = this.querySelector('[data-resultados]')!;
    this.vazio = this.querySelector('[data-vazio]')!;
    const form = this.querySelector('form')!;
    this.input.value = new URLSearchParams(location.search).get('q') ?? '';
    form.addEventListener('submit', (e) => { e.preventDefault(); void this.executar(true); });
    this.input.addEventListener('input', () => { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.executar(true), 120); });
    this.input.addEventListener('focus', () => void carregar().catch(() => {}), { once: true });
    if (this.input.value) void this.executar(false);
  }

  private async executar(gravar: boolean) {
    const q = this.input.value.trim();
    if (gravar) history.replaceState(null, '', q ? `?q=${encodeURIComponent(q)}` : location.pathname);
    this.lista.replaceChildren();
    this.vazio.hidden = true;
    if (!q) { this.status.textContent = ''; return; }
    let dados: Entrada[];
    try { dados = await carregar(); } catch { this.status.textContent = 'Não foi possível carregar o índice de busca. Recarregue a página.'; return; }
    if (this.input.value.trim() !== q) return;
    const res = buscar(dados, q);
    this.status.textContent = res.length ? `${res.length} ${res.length === 1 ? 'resultado' : 'resultados'} para "${q}"` : `Nenhum resultado para "${q}"`;
    this.vazio.hidden = res.length !== 0;
    for (const e of res.slice(0, 60)) {
      const preco = e.p !== null
        ? h('p', { class: 'num bsc__preco' }, h('strong', {}, formatBRL(e.p)), ` · menor preço PIX: ${e.l} · ${e.e ? 'preço estimado' : 'preço consultado'} em ${formatData(e.d)}${e.e ? ' · não confirmado na loja' : ''}`,
          // data do relógio do cliente (site estático): mais de 7 dias → selo
          ...(precoDesatualizado(e.d) ? [' ', h('span', { class: 'cart-selo' }, 'pode estar desatualizado')] : []))
        : h('p', { class: 'num bsc__preco bsc__preco--nulo' }, TEXTO_SEM_PRECO);
      this.lista.append(h('li', { class: 'bsc__item bsc__item--ico' },
        icone(e.c),
        h('div', { class: 'bsc__corpo' },
          h('p', { class: 'caption' }, ROTULO_CATEGORIA[e.c]),
          h('a', { class: 'bsc__nome', href: url(`/produto/${e.s}`) }, e.n),
          preco,
        ),
      ));
    }
  }
}

customElements.define('site-search', SiteSearch);
