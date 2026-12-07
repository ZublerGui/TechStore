// <pc-builder>: "Monte seu PC" passo a passo. Plataforma → 8 etapas de peças → resumo.
// A cada etapa só aparecem as peças compatíveis com as anteriores (src/lib/monte/regras.ts); o resumo ao lado
// soma o menor preço no PIX de cada peça (com loja, link e data) e manda tudo para o carrinho.
import { adicionar } from '../lib/cart/store.ts';
import { anunciar, carregar, carregarMapa, salvar } from '../lib/cart/browser.ts';
import { formatBRL, menorPreco } from '../lib/catalog/preco.ts';
import type { Produto } from '../lib/catalog/types.ts';
import { checarSelecao, rotuloStatus, TEXTO_NAO_VERIFICAVEL } from '../lib/compat/index.ts';
import type { ResultadoCompat } from '../lib/compat/index.ts';
import {
  ETAPAS_PECAS,
  escolhasVazias,
  lerEscolhas,
  opcoesDaEtapa,
  proximaPendente,
  revalidar,
  selecaoDe,
  SOCKETS,
  totalDaMontagem,
} from '../lib/monte/regras.ts';
import type { Escolhas, Opcao, Peca, Plataforma } from '../lib/monte/regras.ts';
import { resumoSpecs } from '../components/shop/specs.ts';
import { url } from '../lib/url.ts';
import { h, icone } from './dom.ts';
import { fontePreco, semPreco } from './cart-render.ts';

const CHAVE = 'techstore:monte:v1';
/** Etapa 0 = plataforma; 1..8 = ETAPAS_PECAS; 9 = resumo. */
const RESUMO = ETAPAS_PECAS.length + 1;
const TITULOS = ['Plataforma', ...ETAPAS_PECAS.map((e) => e.titulo), 'Resumo'];
const PLATAFORMAS: { id: Plataforma; nome: string; desc: string }[] = [
  { id: 'amd', nome: 'AMD', desc: `Processadores Ryzen · soquetes ${SOCKETS.amd.join(' e ')}` },
  { id: 'intel', nome: 'Intel', desc: `Processadores Core · soquetes ${SOCKETS.intel.join(' e ')}` },
];

const nome = (p: Peca) => `${p.marca} ${p.modelo}`;
const semRotulo = (m: string) => {
  const t = m.replace(/^não foi possível checar:\s*/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function botao(rotulo: string | Node, classe: string, fn: () => void, extra: Record<string, string | boolean> = {}): HTMLButtonElement {
  const b = h('button', { type: 'button', class: classe, ...extra }, typeof rotulo === 'string' ? h('span', { class: 'btn__label' }, rotulo) : rotulo);
  b.addEventListener('click', fn);
  return b;
}

class PcBuilder extends HTMLElement {
  private pecas: Peca[] = [];
  private porId = new Map<string, Peca>();
  private escolhas: Escolhas = escolhasVazias();
  private etapa = 0;
  private focarTitulo = false;

  async connectedCallback() {
    try {
      const mapa = await carregarMapa();
      this.pecas = Object.values(mapa) as Peca[];
      this.porId = new Map(this.pecas.map((p) => [p.id, p]));
    } catch {
      this.replaceChildren(h('p', { class: 'mpc-erro' }, 'Não foi possível carregar as peças. Recarregue a página.'));
      return;
    }
    try {
      this.escolhas = revalidar(lerEscolhas(localStorage.getItem(CHAVE)), this.porId);
    } catch {
      this.escolhas = escolhasVazias();
    }
    this.etapa = this.escolhas.plataforma ? this.etapaPendente() : 0;
    this.render();
  }

  private etapaPendente(): number {
    const i = proximaPendente(this.escolhas.pecas);
    return i < 0 ? RESUMO : i + 1;
  }

  private guardar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(this.escolhas));
    } catch {
      /* sem armazenamento: a montagem vive só nesta aba */
    }
  }

  private irPara(etapa: number) {
    this.etapa = Math.max(0, Math.min(RESUMO, etapa));
    this.focarTitulo = true;
    this.render();
  }

  private escolherPlataforma(p: Plataforma) {
    const mudou = this.escolhas.plataforma !== p;
    this.escolhas = revalidar({ plataforma: p, pecas: mudou ? {} : this.escolhas.pecas }, this.porId);
    this.guardar();
    this.irPara(1);
  }

  private escolher(i: number, id: string | null) {
    const c = ETAPAS_PECAS[i]!.categoria;
    this.escolhas = revalidar({ ...this.escolhas, pecas: { ...this.escolhas.pecas, [c]: id } }, this.porId);
    this.guardar();
    anunciar(id ? `${nome(this.porId.get(id)!)} escolhido para ${ETAPAS_PECAS[i]!.titulo}.` : `${ETAPAS_PECAS[i]!.titulo}: etapa pulada.`);
    this.irPara(this.etapaPendente());
  }

  private recomecar() {
    this.escolhas = escolhasVazias();
    this.guardar();
    anunciar('Montagem apagada. Comece pela plataforma.');
    this.irPara(0);
  }

  private mandarParaCarrinho() {
    let itens = carregar();
    let n = 0;
    for (const e of ETAPAS_PECAS) {
      const id = this.escolhas.pecas[e.categoria];
      if (!id) continue;
      itens = adicionar(itens, id, 1);
      n++;
    }
    if (!n) return;
    salvar(itens);
    anunciar(`${n} ${n === 1 ? 'peça adicionada' : 'peças adicionadas'} ao carrinho.`);
    this.querySelector('[data-carrinho-ok]')?.removeAttribute('hidden');
  }

  // ── render ──────────────────────────────────────────────────────────────────────────────
  private render() {
    const corpo = this.etapa === 0 ? this.painelPlataforma() : this.etapa === RESUMO ? this.painelResumo() : this.painelPecas(this.etapa - 1);
    this.replaceChildren(this.trilha(), h('div', { class: 'mpc-corpo' }, corpo, this.lateral()));
    if (this.focarTitulo) {
      this.focarTitulo = false;
      this.querySelector<HTMLElement>('[data-titulo-etapa]')?.focus();
    }
  }

  /** Trilha de etapas: as já liberadas viram botões (dá para voltar e trocar). */
  private trilha(): HTMLElement {
    const liberada = (i: number) => i === 0 || (this.escolhas.plataforma !== null && (i <= this.etapaPendente() || i === RESUMO));
    return h('nav', { class: 'mpc-trilha', 'aria-label': 'Etapas da montagem' },
      h('ol', { role: 'list' },
        ...TITULOS.map((t, i) => {
          const feita = i === 0 ? this.escolhas.plataforma !== null : i < RESUMO && ETAPAS_PECAS[i - 1]!.categoria in this.escolhas.pecas;
          const atual = i === this.etapa;
          const conteudo = [h('span', { class: 'mpc-trilha__n num', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')), h('span', {}, t)];
          const cls = `mpc-trilha__item${atual ? ' is-atual' : ''}${feita ? ' is-feita' : ''}`;
          const item = liberada(i) && !atual
            ? botao(h('span', { class: 'mpc-trilha__rot' }, ...conteudo), 'mpc-trilha__btn', () => this.irPara(i))
            : h('span', { class: 'mpc-trilha__btn', 'aria-current': atual ? 'step' : false, 'aria-disabled': atual ? false : 'true' }, h('span', { class: 'mpc-trilha__rot' }, ...conteudo));
          if (feita) item.append(h('span', { class: 'sr-only' }, ' (feita)'));
          return h('li', { class: cls }, item);
        }),
      ),
    );
  }

  private cabecalho(titulo: string, texto?: string): HTMLElement {
    return h('header', { class: 'mpc-cab' },
      h('p', { class: 'mpc-cab__etapa caption num' }, `Etapa ${this.etapa + 1} de ${TITULOS.length}`),
      h('h2', { class: 'mpc-cab__titulo', tabindex: '-1', 'data-titulo-etapa': true }, titulo),
      texto ? h('p', { class: 'mpc-cab__texto' }, texto) : null,
    );
  }

  private painelPlataforma(): HTMLElement {
    return h('section', { class: 'mpc-painel' },
      this.cabecalho('Escolha a plataforma', 'A plataforma define o soquete do processador e, com ele, as placas-mãe que servem.'),
      h('ul', { class: 'mpc-plataformas', role: 'list' },
        ...PLATAFORMAS.map((p) => {
          const ativa = this.escolhas.plataforma === p.id;
          return h('li', {},
            botao(h('span', { class: 'mpc-plat' }, h('span', { class: 'mpc-plat__nome' }, p.nome), h('span', { class: 'mpc-plat__desc' }, p.desc), ativa ? h('span', { class: 'mpc-plat__ok caption' }, 'escolhida') : null),
              `mpc-plat__btn${ativa ? ' is-ativa' : ''}`, () => this.escolherPlataforma(p.id), { 'aria-pressed': ativa ? 'true' : 'false' }));
        }),
      ),
    );
  }

  private painelPecas(i: number): HTMLElement {
    const e = ETAPAS_PECAS[i]!;
    const { opcoes, ocultas } = opcoesDaEtapa(e.categoria, this.pecas, this.escolhas, this.porId);
    const escolhida = this.escolhas.pecas[e.categoria];
    const filtro = i === 0
      ? `Processadores ${this.escolhas.plataforma === 'amd' ? 'AMD' : 'Intel'}, do menor para o maior preço no PIX.`
      : `${opcoes.length} ${opcoes.length === 1 ? 'opção compatível' : 'opções compatíveis'} com as peças anteriores, do menor para o maior preço no PIX.${ocultas ? ` ${ocultas} ${ocultas === 1 ? 'ficou oculta' : 'ficaram ocultas'} por incompatibilidade.` : ''}`;
    const acoes = h('div', { class: 'mpc-acoes' },
      botao('Voltar', 'btn btn--ghost btn--sm', () => this.irPara(this.etapa - 1)),
      e.opcional ? botao(escolhida === null ? 'Etapa pulada' : 'Pular esta etapa', 'btn btn--ghost btn--sm', () => this.escolher(i, null), { 'aria-pressed': escolhida === null ? 'true' : 'false' }) : null,
    );
    const lista = opcoes.length
      ? h('ul', { class: 'mpc-lista', role: 'list' }, ...opcoes.map((o) => this.opcao(i, o, o.peca.id === escolhida)))
      : h('p', { class: 'mpc-vazio' }, 'Nenhuma peça compatível com as escolhas anteriores. Volte e troque uma peça.');
    return h('section', { class: 'mpc-painel' }, this.cabecalho(e.titulo, filtro), acoes, lista);
  }

  private opcao(i: number, o: Opcao, ativa: boolean): HTMLElement {
    const p = o.peca;
    const specs = resumoSpecs(p as Produto);
    const preco = o.menor
      ? h('div', { class: 'mpc-preco' },
        h('p', { class: 'mpc-preco__rot' }, 'Menor preço no PIX: ', h('strong', {}, o.menor.loja)),
        h('p', { class: 'mpc-preco__valor num' }, formatBRL(o.menor.precoPix)),
        fontePreco(o.menor))
      : h('div', { class: 'mpc-preco' }, semPreco());
    const aviso = o.status === 'nao-verificavel'
      ? h('p', { class: 'mpc-aviso cp-st cp-st--nao-verificavel' }, h('strong', {}, TEXTO_NAO_VERIFICAVEL), ` · ${o.avisos.filter((a) => a.status === 'nao-verificavel').map((a) => semRotulo(a.mensagem)).join(' ')}`)
      : o.status === 'compativel'
        ? h('p', { class: 'mpc-ok' }, '✓ compatível com as peças anteriores')
        : null;
    return h('li', { class: `mpc-op${ativa ? ' is-ativa' : ''}` },
      icone(p.categoria),
      h('div', { class: 'mpc-op__info' },
        h('p', { class: 'caption' }, p.marca),
        h('h3', { class: 'mpc-op__nome' }, h('a', { href: url(`/produto/${p.slug}`) }, p.modelo)),
        specs.length ? h('p', { class: 'mpc-op__specs num' }, specs.map((s) => `${s.rotulo} ${s.valor}`).join(' · ')) : null,
        aviso),
      preco,
      botao(ativa ? 'Escolhido ✓' : 'Escolher', `btn ${ativa ? 'btn--ghost' : 'btn--primario'} btn--md mpc-op__btn`, () => this.escolher(i, p.id),
        { 'aria-pressed': ativa ? 'true' : 'false', 'aria-label': `${ativa ? 'Escolhido' : 'Escolher'}: ${nome(p)}` }),
    );
  }

  private compat(): ResultadoCompat[] {
    return checarSelecao(selecaoDe(this.escolhas.pecas, this.porId));
  }

  private painelResumo(): HTMLElement {
    const faltam = ETAPAS_PECAS.filter((e) => !(e.categoria in this.escolhas.pecas));
    const r = this.compat();
    return h('section', { class: 'mpc-painel' },
      this.cabecalho('Resumo da montagem', faltam.length ? `Ainda faltam: ${faltam.map((e) => e.titulo).join(', ')}.` : 'Todas as etapas resolvidas. Confira a compatibilidade e mande as peças para o carrinho.'),
      h('div', { class: 'mpc-acoes' }, botao('Voltar', 'btn btn--ghost btn--sm', () => this.irPara(this.etapaPendente() === RESUMO ? ETAPAS_PECAS.length : this.etapaPendente()))),
      h('h3', { class: 'mpc-sub' }, 'Compatibilidade'),
      r.length
        ? h('ul', { class: 'cp-check', role: 'list' }, ...r.map((x) => h('li', { class: `cp-st cp-st--${x.status}` }, h('strong', {}, rotuloStatus(x.status)), ` · ${semRotulo(x.mensagem)}`)))
        : h('p', { class: 'mpc-cab__texto' }, `Escolha pelo menos duas peças que dependem uma da outra: ${TEXTO_NAO_VERIFICAVEL} ainda.`),
    );
  }

  private lateral(): HTMLElement {
    const t = totalDaMontagem(this.escolhas.pecas, this.porId);
    const escolhidas = ETAPAS_PECAS.filter((e) => this.escolhas.pecas[e.categoria]).length;
    const linhas = ETAPAS_PECAS.map((e, i) => {
      const id = this.escolhas.pecas[e.categoria];
      const p = id ? this.porId.get(id) : undefined;
      const m = p ? menorPreco(p) : null;
      const valor = p ? (m ? h('span', { class: 'num' }, formatBRL(m.precoPix)) : semPreco()) : h('span', { class: 'mpc-res__vazio' }, id === null ? 'pulada' : '—');
      return h('li', { class: 'mpc-res__linha' },
        h('span', { class: 'mpc-res__cat caption' }, e.titulo),
        p ? botao(h('span', {}, nome(p), h('span', { class: 'sr-only' }, ` (trocar ${e.titulo})`)), 'mpc-res__nome', () => this.irPara(i + 1)) : h('span', { class: 'mpc-res__nome is-vazio' }, ''),
        valor,
        p && m ? h('span', { class: 'mpc-res__fonte' }, fontePreco(m)) : null);
    });
    const r = this.compat();
    const incompat = r.some((x) => x.status === 'incompativel');
    return h('aside', { class: 'mpc-res', 'aria-labelledby': 'mpc-res-t' },
      h('h2', { id: 'mpc-res-t', class: 'mpc-res__titulo' }, 'Sua configuração'),
      this.escolhas.plataforma ? h('p', { class: 'caption' }, `Plataforma: ${this.escolhas.plataforma === 'amd' ? 'AMD' : 'Intel'}`) : null,
      h('ul', { class: 'mpc-res__lista', role: 'list' }, ...linhas),
      h('div', { class: 'mpc-res__total' },
        h('p', { class: 'mpc-res__rot' }, 'Total no PIX (menor preço de cada peça)'),
        h('p', { class: 'mpc-res__valor num' }, t.comPreco ? formatBRL(t.valor) : '—'),
        t.semPreco.length ? h('p', { class: 'mpc-res__nota' }, `Sem preço: ${t.semPreco.map(nome).join(', ')} (preço não encontrado; fora do total).`) : null,
        incompat ? h('p', { class: 'mpc-res__nota cp-st cp-st--incompativel' }, h('strong', {}, 'incompatível'), ' · veja o resumo') : null),
      botao('Adicionar peças ao carrinho', 'btn btn--primario btn--md btn--bloco', () => this.mandarParaCarrinho(), escolhidas ? {} : { disabled: true }),
      h('p', { class: 'mpc-res__ok', hidden: true, 'data-carrinho-ok': true }, 'Peças no carrinho. ', h('a', { href: url('/carrinho'), class: 'cart-link' }, 'Ver carrinho')),
      this.etapa !== RESUMO ? botao('Ver resumo', 'btn btn--ghost btn--sm', () => this.irPara(RESUMO), this.escolhas.plataforma ? {} : { disabled: true }) : null,
      botao('Recomeçar', 'mpc-res__limpar', () => this.recomecar()),
    );
  }
}

if (!customElements.get('pc-builder')) customElements.define('pc-builder', PcBuilder);
