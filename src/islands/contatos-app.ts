// <contatos-app>: contatos e conversas de compra de hardware (página /contatos).
// Lista de contatos (nome + WhatsApp) → conversa → painel da compra (peças em negociação, compatibilidade,
// checklist de compra segura e alertas de golpe). Tudo fica no localStorage desta pessoa; o envio de verdade é pelo
// WhatsApp (link wa.me com a mensagem pronta). As respostas do contato são registradas aqui ("Quem escreveu: Contato")
// para o painel analisar a negociação.
import { carregar as carregarCarrinho, carregarMapa, salvar as salvarCarrinho } from '../lib/cart/browser.ts';
import { adicionar as adicionarAoCarrinho } from '../lib/cart/store.ts';
import type { MapaCarrinho, ProdutoCarrinho } from '../lib/cart/totais.ts';
import { ROTULO_CATEGORIA, normalizar } from '../lib/catalog/consulta.ts';
import { formatBRL } from '../lib/catalog/preco.ts';
import { CATEGORIAS } from '../lib/catalog/types.ts';
import type { Categoria, Produto } from '../lib/catalog/types.ts';
import { checarSelecao, rotuloStatus, selecaoDeProdutos, statusGeral } from '../lib/compat/index.ts';
import {
  adicionarContato,
  adicionarMensagem,
  alternarChecklist,
  CHAVE_CONTATOS,
  contatoPorTelefone,
  contatosOrdenados,
  conversaDe,
  estadoVazio,
  lerEstado,
  NOME_MAX,
  PAPEIS,
  removerContato,
  removerMensagem,
  ROTULO_PAPEL,
  serializarEstado,
  TEXTO_MAX,
  ultimaMensagem,
} from '../lib/contatos/estado.ts';
import type { Autor, Contato, Estado, Mensagem, Papel } from '../lib/contatos/estado.ts';
import {
  avaliarProposta,
  CHECKLIST_COMPRA,
  detectarAlertas,
  lerValor,
  pecasEmNegociacao,
  perguntasRapidas,
  ROTULO_FAIXA,
  textoLista,
  textoProduto,
  textoProposta,
} from '../lib/contatos/negociacao.ts';
import type { Alerta } from '../lib/contatos/negociacao.ts';
import { formatarTelefone, linkWhatsApp, normalizarTelefone } from '../lib/contatos/telefone.ts';
import { lerEscolhas } from '../lib/monte/regras.ts';
import { resumoSpecs } from '../components/shop/specs.ts';
import { url } from '../lib/url.ts';
import { h, icone } from './dom.ts';

const CHAVE_MONTE = 'techstore:monte:v1';
type Ferramenta = 'peca' | 'proposta' | null;
type Vista = 'lista' | 'conversa';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const novoId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
const iniciais = (nome: string) =>
  (nome.match(/\p{L}[\p{L}\p{N}]*/gu) ?? []).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('') || '?';
const linkProduto = (p: ProdutoCarrinho) => `${location.origin}${url(`/produto/${p.slug}`)}`;
const comoProduto = (p: ProdutoCarrinho) => p as unknown as Produto;

function rotuloDia(iso: string): string {
  const d = new Date(iso);
  const hoje = new Date();
  const ontem = new Date(hoje.getTime() - 86_400_000);
  const igual = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  return igual(d, hoje) ? 'Hoje' : igual(d, ontem) ? 'Ontem' : dia.format(d);
}

/** SVG decorativo a partir de um path (ícones de traço, cor = currentColor). */
function svg(d: string, extra = ''): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', '0 0 24 24');
  el.setAttribute('aria-hidden', 'true');
  el.setAttribute('focusable', 'false');
  el.setAttribute('class', `ct-svg ${extra}`.trim());
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  el.append(p);
  return el;
}
const ICO = {
  mais: 'M12 5v14M5 12h14',
  voltar: 'M15 5 8 12l7 7',
  peca: 'M4 7h16v10H4zM8 7V4M12 7V4M16 7V4M8 20v-3M12 20v-3M16 20v-3',
  proposta: 'M4 12h10M10 6l6 6-6 6M19 5v14',
  carrinho: 'M3 4h2.5l2.2 11h10.6L20.5 7H7M9.5 19h.01M17 19h.01',
  monte: 'M6 3h12v18H6zM9 7h6M12 12a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5',
  whats: 'M4 20l1.3-3.9A8 8 0 1 1 8 19z M9 9c0 3 3 6 6 6l1.2-1.4-2-1-1 .8c-1-.4-2.2-1.6-2.6-2.6l.8-1-1-2z',
  lixo: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  enviar: 'M4 12 20 4l-6 16-3-7z',
  alerta: 'M12 3 2 20h20zM12 9v5M12 17v.5',
};

function botao(rotulo: string, classe: string, fn: (e: MouseEvent) => void, attrs: Record<string, string | boolean | undefined> = {}, icoD?: string): HTMLButtonElement {
  const b = h('button', { type: 'button', class: classe, ...attrs }, icoD ? svg(icoD) : null, h('span', { class: 'btn__label' }, rotulo));
  b.addEventListener('click', fn);
  return b;
}

class ContatosApp extends HTMLElement {
  private estado: Estado = estadoVazio();
  private mapa: MapaCarrinho = {};
  private semCatalogo = false;
  private ativo: string | null = null;
  private vista: Vista = 'lista';
  private autor: Autor = 'eu';
  private ferramenta: Ferramenta = null;
  private propostaPeca: string | null = null;
  private buscaContato = '';
  private confirmarRemocao = false;

  // regiões fixas
  private grade!: HTMLDivElement;
  private ulContatos!: HTMLUListElement;
  private nContatos!: HTMLElement;
  private formNovo!: HTMLFormElement;
  private btnNovo!: HTMLButtonElement;
  private paneConversa!: HTMLElement;
  private panePainel!: HTMLElement;
  private status!: HTMLElement;
  // regiões da conversa ativa
  private log: HTMLOListElement | null = null;
  private texto: HTMLTextAreaElement | null = null;
  private areaFerramenta: HTMLElement | null = null;
  private rapidas: HTMLElement | null = null;

  async connectedCallback() {
    this.estado = this.ler();
    this.ativo = contatosOrdenados(this.estado)[0]?.id ?? null;
    this.montarEsqueleto();
    this.renderTudo();
    window.addEventListener('storage', (e) => {
      if (e.key !== CHAVE_CONTATOS && e.key !== null) return;
      this.estado = this.ler();
      if (this.ativo && !this.estado.contatos.some((c) => c.id === this.ativo)) this.ativo = null;
      this.renderTudo();
    });
    try {
      this.mapa = await carregarMapa();
    } catch {
      this.semCatalogo = true;
    }
    this.renderTudo();
  }

  // ---- estado ----------------------------------------------------------------------------------

  private ler(): Estado {
    try {
      return lerEstado(localStorage.getItem(CHAVE_CONTATOS));
    } catch {
      return estadoVazio();
    }
  }

  private mudar(novo: Estado) {
    this.estado = novo;
    try {
      localStorage.setItem(CHAVE_CONTATOS, serializarEstado(novo));
    } catch {
      /* armazenamento cheio/bloqueado: vale só nesta aba */
    }
  }

  private avisar(msg: string) {
    this.status.textContent = '';
    setTimeout(() => { this.status.textContent = msg; }, 30);
  }

  private get contato(): Contato | undefined {
    return this.estado.contatos.find((c) => c.id === this.ativo);
  }

  private peca(id: string | undefined): ProdutoCarrinho | undefined {
    return id ? this.mapa[id] : undefined;
  }

  // ---- esqueleto -------------------------------------------------------------------------------

  private montarEsqueleto() {
    this.nContatos = h('span', { class: 'ct-n num' }, '0');
    this.btnNovo = botao('Novo contato', 'btn btn--primario btn--sm', () => this.alternarFormNovo(), { 'aria-expanded': 'false', 'aria-controls': 'ct-novo' }, ICO.mais);
    this.formNovo = this.montarFormNovo();
    const busca = h('input', { type: 'search', class: 'control ct-busca', id: 'ct-busca', placeholder: 'Buscar por nome, número ou peça', autocomplete: 'off' });
    busca.addEventListener('input', () => { this.buscaContato = busca.value; this.renderLista(); });
    this.ulContatos = h('ul', { class: 'ct-lista__itens', role: 'list' });

    const lista = h(
      'aside',
      { class: 'ct-lista ct-pane', 'aria-labelledby': 'ct-lista-t' },
      h('div', { class: 'ct-lista__topo' }, h('h2', { id: 'ct-lista-t', class: 'ct-pane__t' }, 'Contatos ', this.nContatos), this.btnNovo),
      this.formNovo,
      h('div', { class: 'field ct-busca-campo' }, h('label', { class: 'sr-only', for: 'ct-busca' }, 'Buscar contato'), busca),
      this.ulContatos,
    );
    this.paneConversa = h('section', { class: 'ct-conversa ct-pane', 'aria-labelledby': 'ct-conv-t' });
    this.panePainel = h('aside', { class: 'ct-painel ct-pane', 'aria-labelledby': 'ct-painel-t' });
    this.status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
    this.grade = h('div', { class: 'ct-grade', 'data-vista': this.vista }, lista, this.paneConversa, this.panePainel);
    this.replaceChildren(this.grade, this.status);
  }

  private montarFormNovo(): HTMLFormElement {
    const nome = h('input', { id: 'ct-nome', name: 'nome', class: 'control', required: true, maxlength: NOME_MAX, autocomplete: 'off', 'aria-describedby': 'ct-nome-erro' });
    const tel = h('input', {
      id: 'ct-tel', name: 'telefone', type: 'tel', class: 'control num', required: true, inputmode: 'tel', autocomplete: 'off',
      placeholder: '(11) 98765-4321', 'aria-describedby': 'ct-tel-dica ct-tel-erro',
    });
    const papel = h('select', { id: 'ct-papel', name: 'papel', class: 'control' }, ...PAPEIS.map((p) => h('option', { value: p }, ROTULO_PAPEL[p])));
    const interesses = h(
      'fieldset',
      { class: 'ct-interesses' },
      h('legend', { class: 'field__label' }, 'Peças que ele vende ou que você quer'),
      h('div', { class: 'ct-chips' }, ...CATEGORIAS.map((c) => h('label', { class: 'ct-chip' }, h('input', { type: 'checkbox', name: 'interesses', value: c }), h('span', {}, ROTULO_CATEGORIA[c])))),
    );
    const erro = (id: string) => h('p', { class: 'field__error', id, hidden: true });
    const form = h(
      'form',
      { class: 'ct-novo', id: 'ct-novo', hidden: true, novalidate: true, 'aria-label': 'Novo contato' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-nome' }, 'Nome', h('span', { class: 'field__req', 'aria-hidden': 'true' }, ' *')), nome, erro('ct-nome-erro')),
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'field__label', for: 'ct-tel' }, 'WhatsApp', h('span', { class: 'field__req', 'aria-hidden': 'true' }, ' *')),
        tel,
        h('p', { class: 'field__hint', id: 'ct-tel-dica' }, 'DDD + número. Outro país: comece com +.'),
        erro('ct-tel-erro'),
      ),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-papel' }, 'Quem é'), h('span', { class: 'select' }, papel)),
      interesses,
      h('div', { class: 'ct-novo__acoes' }, h('button', { type: 'submit', class: 'btn btn--primario btn--sm' }, h('span', { class: 'btn__label' }, 'Salvar contato')), botao('Cancelar', 'btn btn--ghost btn--sm', () => this.alternarFormNovo(false))),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.salvarNovo(form, nome, tel, papel);
    });
    return form;
  }

  private alternarFormNovo(abrir = this.formNovo.hidden) {
    this.formNovo.hidden = !abrir;
    this.btnNovo.setAttribute('aria-expanded', String(abrir));
    if (abrir) {
      this.vista = 'lista';
      this.grade.dataset['vista'] = 'lista';
      this.closest('.ct')?.setAttribute('data-vista', 'lista');
      this.formNovo.querySelector<HTMLInputElement>('#ct-nome')?.focus();
    } else {
      this.formNovo.reset();
      this.limparErros();
      this.btnNovo.focus();
    }
  }

  private limparErros() {
    for (const el of this.formNovo.querySelectorAll<HTMLElement>('.field__error')) { el.hidden = true; el.textContent = ''; }
    for (const el of this.formNovo.querySelectorAll('[aria-invalid]')) el.removeAttribute('aria-invalid');
  }

  private erro(campo: HTMLInputElement, msg: string) {
    campo.setAttribute('aria-invalid', 'true');
    const p = this.formNovo.querySelector<HTMLElement>(`#${campo.id}-erro`);
    if (p) { p.textContent = msg; p.hidden = false; }
  }

  private salvarNovo(form: HTMLFormElement, nome: HTMLInputElement, tel: HTMLInputElement, papel: HTMLSelectElement) {
    this.limparErros();
    const n = nome.value.trim();
    const t = normalizarTelefone(tel.value);
    const existente = t ? contatoPorTelefone(this.estado, t) : undefined;
    if (!n) this.erro(nome, 'Informe o nome do contato.');
    if (!t) this.erro(tel, 'Número inválido. Use DDD + número, ex.: (11) 98765-4321.');
    else if (existente) this.erro(tel, `Este número já é de ${existente.nome}.`);
    if (!n || !t || existente) {
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const interesses = [...form.querySelectorAll<HTMLInputElement>('input[name="interesses"]:checked')].map((i) => i.value as Categoria);
    const c: Contato = { id: novoId(), nome: n, telefone: t, papel: papel.value as Papel, interesses, criadoEm: new Date().toISOString() };
    this.mudar(adicionarContato(this.estado, c));
    this.formNovo.reset();
    this.formNovo.hidden = true;
    this.btnNovo.setAttribute('aria-expanded', 'false');
    this.avisar(`${c.nome} adicionado aos contatos.`);
    this.abrirConversa(c.id);
  }

  // ---- navegação -------------------------------------------------------------------------------

  private abrirConversa(id: string) {
    this.ativo = id;
    this.vista = 'conversa';
    this.ferramenta = null;
    this.confirmarRemocao = false;
    this.propostaPeca = null;
    this.renderTudo();
    this.paneConversa.querySelector<HTMLElement>('#ct-conv-t')?.focus();
  }

  private voltarParaLista() {
    this.vista = 'lista';
    this.grade.dataset['vista'] = 'lista';
    this.closest('.ct')?.setAttribute('data-vista', 'lista');
    this.ulContatos.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }

  // ---- render ----------------------------------------------------------------------------------

  private renderTudo() {
    this.grade.dataset['vista'] = this.vista;
    this.closest('.ct')?.setAttribute('data-vista', this.vista);
    this.renderLista();
    this.renderConversa();
    this.renderPainel();
  }

  private renderLista() {
    const todos = contatosOrdenados(this.estado);
    this.nContatos.textContent = String(todos.length);
    const termo = normalizar(this.buscaContato);
    const visiveis = termo
      ? todos.filter((c) => {
          const pecas = conversaDe(this.estado, c.id).flatMap((m) => (m.produtoId ? [this.peca(m.produtoId)?.nome ?? ''] : []));
          return normalizar([c.nome, c.telefone, ROTULO_PAPEL[c.papel], ...c.interesses.map((i) => ROTULO_CATEGORIA[i]), ...pecas].join(' ')).includes(termo);
        })
      : todos;

    if (todos.length === 0) {
      this.ulContatos.replaceChildren(h('li', { class: 'ct-vazio-lista' }, 'Nenhum contato ainda. Adicione o primeiro vendedor, loja ou técnico.'));
      return;
    }
    if (visiveis.length === 0) {
      this.ulContatos.replaceChildren(h('li', { class: 'ct-vazio-lista' }, 'Nenhum contato encontrado.'));
      return;
    }
    this.ulContatos.replaceChildren(
      ...visiveis.map((c) => {
        const ultima = ultimaMensagem(this.estado, c.id);
        const conversa = conversaDe(this.estado, c.id);
        const feitos = (this.estado.checklist[c.id] ?? []).filter((i) => CHECKLIST_COMPRA.some((x) => x.id === i)).length;
        const risco = detectarAlertas(conversa).some((a) => a.nivel === 'alto');
        const b = h(
          'button',
          { type: 'button', class: 'ct-item', 'aria-current': c.id === this.ativo ? 'true' : undefined },
          h('span', { class: 'ct-avatar', 'aria-hidden': 'true' }, iniciais(c.nome)),
          h(
            'span',
            { class: 'ct-item__corpo' },
            h('span', { class: 'ct-item__linha' }, h('span', { class: 'ct-item__nome' }, c.nome), ultima ? h('span', { class: 'ct-item__hora num' }, hora.format(new Date(ultima.em))) : null),
            h('span', { class: 'ct-item__previa' }, ultima ? `${ultima.autor === 'eu' ? 'Você: ' : ''}${ultima.texto.split('\n')[0]}` : formatarTelefone(c.telefone)),
            h(
              'span',
              { class: 'ct-item__meta caption' },
              ROTULO_PAPEL[c.papel],
              h('span', { class: 'ct-item__ck num' }, ` · ${feitos}/${CHECKLIST_COMPRA.length} verificações`),
              risco ? h('span', { class: 'ct-item__risco' }, svg(ICO.alerta), ' risco') : null,
            ),
          ),
        );
        b.addEventListener('click', () => this.abrirConversa(c.id));
        return h('li', {}, b);
      }),
    );
  }

  private renderConversa() {
    const c = this.contato;
    this.log = null;
    this.texto = null;
    this.areaFerramenta = null;
    this.rapidas = null;
    if (!c) {
      this.paneConversa.replaceChildren(
        h(
          'div',
          { class: 'ct-boasvindas' },
          h('p', { class: 'caption' }, 'Conversa de compra'),
          h('h2', { id: 'ct-conv-t', class: 'ct-boasvindas__t', tabindex: '-1' }, 'Negocie peças ', h('span', { class: 'keyword' }, 'sem cair em cilada.')),
          h(
            'ol',
            { class: 'ct-passos', role: 'list' },
            h('li', {}, h('span', {}, h('b', {}, 'Adicione o contato'), ' com nome e WhatsApp: vendedor, loja, técnico ou amigo.')),
            h('li', {}, h('span', {}, h('b', {}, 'Anexe peças, o carrinho ou o seu Monte seu PC'), ' e faça propostas: cada valor é comparado com o preço TechStore.')),
            h('li', {}, h('span', {}, h('b', {}, 'Envie pelo WhatsApp'), ' com a mensagem pronta e registre as respostas: o painel aponta golpe, checa compatibilidade e guarda o checklist.')),
          ),
          this.estado.contatos.length === 0 ? botao('Adicionar o primeiro contato', 'btn btn--primario', () => this.alternarFormNovo(true), {}, ICO.mais) : null,
        ),
      );
      return;
    }

    const voltar = botao('Contatos', 'btn btn--ghost btn--sm ct-voltar', () => this.voltarParaLista(), {}, ICO.voltar);
    const remover = this.confirmarRemocao
      ? h(
          'span',
          { class: 'ct-confirma' },
          botao('Confirmar remoção', 'btn btn--ghost btn--sm ct-perigo', () => this.remover(c)),
          botao('Manter', 'btn btn--ghost btn--sm', () => { this.confirmarRemocao = false; this.renderConversa(); this.paneConversa.querySelector<HTMLElement>('.ct-remover')?.focus(); }),
        )
      : botao('Remover', 'btn btn--ghost btn--sm ct-remover', () => {
          this.confirmarRemocao = true;
          this.renderConversa();
          this.paneConversa.querySelector<HTMLElement>('.ct-perigo')?.focus();
        }, { 'aria-label': `Remover ${c.nome}` }, ICO.lixo);

    const topo = h(
      'header',
      { class: 'ct-conv__topo' },
      voltar,
      h('span', { class: 'ct-avatar ct-avatar--g', 'aria-hidden': 'true' }, iniciais(c.nome)),
      h(
        'div',
        { class: 'ct-conv__id' },
        h('h2', { id: 'ct-conv-t', class: 'ct-conv__nome', tabindex: '-1' }, c.nome),
        h(
          'p',
          { class: 'ct-conv__meta caption' },
          h('span', { class: 'num' }, formatarTelefone(c.telefone)),
          ` · ${ROTULO_PAPEL[c.papel]}`,
          c.interesses.length ? ` · ${c.interesses.map((i) => ROTULO_CATEGORIA[i]).join(', ')}` : '',
        ),
      ),
      h(
        'div',
        { class: 'ct-conv__acoes' },
        h(
          'a',
          { class: 'btn btn--ghost btn--sm ct-whats', href: linkWhatsApp(c.telefone), target: '_blank', rel: 'noopener' },
          svg(ICO.whats),
          h('span', { class: 'btn__label' }, 'WhatsApp'),
          h('span', { class: 'sr-only' }, ' (abre em nova aba)'),
        ),
        remover,
      ),
    );

    this.log = h('ol', { class: 'ct-log', role: 'log', 'aria-label': `Mensagens com ${c.nome}`, tabindex: '0' });
    this.paneConversa.replaceChildren(topo, this.log, this.montarCompositor(c));
    this.renderLog();
    this.renderRapidas();
    this.renderFerramenta();
  }

  private renderLog() {
    const c = this.contato;
    if (!c || !this.log) return;
    const conversa = conversaDe(this.estado, c.id);
    if (conversa.length === 0) {
      this.log.replaceChildren(
        h('li', { class: 'ct-log__vazio' }, h('p', {}, `Comece a conversa com ${c.nome}.`), h('p', { class: 'caption' }, 'Use uma pergunta rápida, anexe uma peça ou faça uma proposta.')),
      );
      return;
    }
    const itens: HTMLLIElement[] = [];
    let diaAtual = '';
    for (const m of conversa) {
      const d = rotuloDia(m.em);
      if (d !== diaAtual) {
        diaAtual = d;
        itens.push(h('li', { class: 'ct-dia caption', 'aria-hidden': 'true' }, d));
      }
      itens.push(this.bolha(c, m));
    }
    this.log.replaceChildren(...itens);
    this.log.scrollTop = this.log.scrollHeight;
  }

  private bolha(c: Contato, m: Mensagem): HTMLLIElement {
    const quem = m.autor === 'eu' ? 'Você' : c.nome;
    const corpo: Node[] = [];
    const p = this.peca(m.produtoId);
    if (m.tipo === 'produto' && p) {
      corpo.push(this.cardPeca(p));
    } else if (m.tipo === 'proposta' && p && m.valor !== undefined) {
      const av = avaliarProposta(m.valor, p.preco.pix);
      corpo.push(
        h(
          'div',
          { class: 'ct-prop' },
          h('p', { class: 'caption' }, m.autor === 'eu' ? 'Sua proposta' : 'Proposta do contato'),
          h('p', { class: 'ct-prop__nome' }, p.nome),
          h('p', { class: 'ct-prop__valor num' }, formatBRL(m.valor), h('span', { class: 'ct-prop__pix' }, ' no PIX')),
          h('p', { class: 'ct-prop__ref num' }, `TechStore (nova): ${formatBRL(p.preco.pix)}`),
          h('p', { class: `ct-faixa ct-faixa--${av.faixa}` }, h('b', {}, ROTULO_FAIXA[av.faixa]), ` ${av.mensagem}`),
        ),
      );
    } else if (m.tipo === 'lista' && m.itens?.length) {
      const pecas = m.itens.map((id) => this.peca(id)).filter((x): x is ProdutoCarrinho => !!x);
      const total = pecas.reduce((s, x) => s + x.preco.pix, 0);
      const compat = checarSelecao(selecaoDeProdutos(pecas.map(comoProduto)));
      corpo.push(
        h(
          'div',
          { class: 'ct-listamsg' },
          h('p', { class: 'caption' }, m.titulo ?? 'Lista de peças'),
          h('ul', { role: 'list' }, ...pecas.map((x) => h('li', {}, h('span', {}, x.nome), h('span', { class: 'num' }, formatBRL(x.preco.pix))))),
          h('p', { class: 'ct-listamsg__total num' }, h('span', {}, 'Total TechStore'), h('b', {}, formatBRL(total))),
          compat.length ? h('p', { class: `ct-compat-linha ct-st--${statusGeral(compat)}` }, `Compatibilidade: ${rotuloStatus(statusGeral(compat))}`) : null,
        ),
      );
    } else {
      corpo.push(h('p', { class: 'ct-msg__texto' }, m.texto));
    }

    const apagar = botao('Apagar', 'ct-msg__acao', () => {
      this.mudar(removerMensagem(this.estado, m.id));
      this.renderLog();
      this.renderPainel();
      this.renderLista();
      this.avisar('Mensagem apagada.');
      this.texto?.focus();
    }, { 'aria-label': `Apagar mensagem de ${quem} das ${hora.format(new Date(m.em))}` });

    return h(
      'li',
      { class: `ct-msg ct-msg--${m.autor}` },
      h('p', { class: 'sr-only' }, `${quem}:`),
      ...corpo,
      h(
        'p',
        { class: 'ct-msg__rodape' },
        h('time', { class: 'num', datetime: m.em }, hora.format(new Date(m.em))),
        m.autor === 'eu'
          ? h('a', { class: 'ct-msg__acao', href: linkWhatsApp(c.telefone, m.texto), target: '_blank', rel: 'noopener' }, 'Enviar no WhatsApp', h('span', { class: 'sr-only' }, ' (abre em nova aba)'))
          : null,
        apagar,
      ),
    );
  }

  private cardPeca(p: ProdutoCarrinho): HTMLElement {
    const specs = resumoSpecs(comoProduto(p)).map((s) => `${s.rotulo} ${s.valor}`).join(' · ');
    return h(
      'div',
      { class: 'ct-peca' },
      icone(p.categoria),
      h(
        'div',
        { class: 'ct-peca__corpo' },
        h('p', { class: 'caption' }, ROTULO_CATEGORIA[p.categoria]),
        h('a', { class: 'ct-peca__nome', href: url(`/produto/${p.slug}`) }, p.nome),
        specs ? h('p', { class: 'ct-peca__specs' }, specs) : null,
        h('p', { class: 'ct-peca__preco num' }, h('span', {}, 'TechStore no PIX'), h('b', {}, formatBRL(p.preco.pix))),
      ),
    );
  }

  // ---- compositor ------------------------------------------------------------------------------

  private montarCompositor(c: Contato): HTMLElement {
    const autor = h(
      'fieldset',
      { class: 'ct-autor' },
      h('legend', { class: 'sr-only' }, 'Quem escreveu'),
      ...(['eu', 'contato'] as const).map((a) => {
        const input = h('input', { type: 'radio', name: 'ct-autor', value: a, checked: this.autor === a });
        input.addEventListener('change', () => {
          this.autor = a;
          this.atualizarModoAutor();
        });
        return h('label', { class: 'ct-autor__op' }, input, h('span', {}, a === 'eu' ? 'Eu' : c.nome.split(/\s+/)[0] ?? 'Contato'));
      }),
    );

    this.texto = h('textarea', { id: 'ct-texto', class: 'control ct-texto', rows: 2, maxlength: TEXTO_MAX, placeholder: 'Escreva uma mensagem' });
    this.texto.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        this.enviarTexto(false);
      }
    });
    const enviar = h('button', { type: 'submit', class: 'btn btn--primario ct-enviar' }, svg(ICO.enviar), h('span', { class: 'btn__label' }, 'Enviar'));
    const zap = botao('Enviar e abrir WhatsApp', 'btn btn--ghost ct-enviar-zap', () => this.enviarTexto(true), {}, ICO.whats);
    const form = h(
      'form',
      { class: 'ct-form', 'aria-label': 'Nova mensagem' },
      autor,
      h('label', { class: 'sr-only', for: 'ct-texto' }, 'Mensagem'),
      this.texto,
      h('div', { class: 'ct-form__botoes' }, enviar, zap),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.enviarTexto(false);
    });

    const ferramenta = (rotulo: string, f: Exclude<Ferramenta, null>, ico: string) => {
      const b = botao(rotulo, 'btn btn--ghost btn--sm ct-tool', () => {
        this.ferramenta = this.ferramenta === f ? null : f;
        if (this.ferramenta === 'proposta') {
          // abre já na última peça citada na conversa (ou na busca, se não houver)
          this.propostaPeca = pecasEmNegociacao(conversaDe(this.estado, c.id)).filter((x) => this.peca(x.produtoId)).at(-1)?.produtoId ?? null;
        }
        this.renderFerramenta();
        this.areaFerramenta?.querySelector<HTMLElement>('input')?.focus();
      }, { 'aria-pressed': 'false', 'data-ferramenta': f, 'aria-controls': 'ct-ferramenta' }, ico);
      if (this.semCatalogo) b.disabled = true;
      return b;
    };
    const ferramentas = h(
      'div',
      { class: 'ct-tools', role: 'group', 'aria-label': 'Anexar' },
      ferramenta('Peça', 'peca', ICO.peca),
      ferramenta('Proposta', 'proposta', ICO.proposta),
      botao('Carrinho', 'btn btn--ghost btn--sm ct-tool', () => this.anexarCarrinho(), {}, ICO.carrinho),
      botao('Monte seu PC', 'btn btn--ghost btn--sm ct-tool', () => this.anexarMonte(), {}, ICO.monte),
    );
    this.areaFerramenta = h('div', { class: 'ct-ferramenta', id: 'ct-ferramenta', hidden: true });
    this.rapidas = h('div', { class: 'ct-rapidas', role: 'group', 'aria-label': 'Perguntas rápidas' });
    const compositor = h('div', { class: 'ct-compor' }, this.rapidas, ferramentas, this.areaFerramenta, form);
    queueMicrotask(() => this.atualizarModoAutor());
    return compositor;
  }

  private atualizarModoAutor() {
    const c = this.contato;
    if (!c || !this.texto) return;
    const eu = this.autor === 'eu';
    this.texto.placeholder = eu ? 'Escreva uma mensagem' : `Cole aqui o que ${c.nome.split(/\s+/)[0]} respondeu`;
    this.paneConversa.querySelector<HTMLElement>('.ct-enviar-zap')?.toggleAttribute('hidden', !eu);
    this.paneConversa.querySelector('.ct-enviar .btn__label')!.textContent = eu ? 'Enviar' : 'Registrar resposta';
    this.paneConversa.querySelector('.ct-compor')?.setAttribute('data-autor', this.autor);
    if (this.ferramenta) this.renderFerramenta();
  }

  /** Categoria em foco: a da última peça citada na conversa; sem peça, o primeiro interesse do contato. */
  private categoriaEmFoco(): Categoria | null {
    const c = this.contato;
    if (!c) return null;
    const ultima = pecasEmNegociacao(conversaDe(this.estado, c.id)).at(-1);
    return this.peca(ultima?.produtoId)?.categoria ?? c.interesses[0] ?? null;
  }

  private renderRapidas() {
    if (!this.rapidas) return;
    const cat = this.categoriaEmFoco();
    this.rapidas.replaceChildren(
      ...perguntasRapidas(cat).map((q) =>
        botao(q, 'ct-rapida', () => {
          if (!this.texto) return;
          this.texto.value = this.texto.value.trim() ? `${this.texto.value.trim()}\n${q}` : q;
          this.texto.focus();
        }),
      ),
    );
  }

  private renderFerramenta() {
    const area = this.areaFerramenta;
    if (!area) return;
    for (const b of this.paneConversa.querySelectorAll<HTMLElement>('[data-ferramenta]')) b.setAttribute('aria-pressed', String(b.dataset['ferramenta'] === this.ferramenta));
    area.hidden = this.ferramenta === null;
    if (this.ferramenta === null) { area.replaceChildren(); return; }

    const resultados = h('ul', { class: 'ct-resultados', role: 'list' });
    const busca = h('input', { type: 'search', id: 'ct-busca-peca', class: 'control', placeholder: 'ex.: RX 9060, Ryzen 7, B650', autocomplete: 'off' });
    const escolher = (p: ProdutoCarrinho) => {
      if (this.ferramenta === 'peca') {
        this.enviar({ tipo: 'produto', produtoId: p.id, texto: textoProduto({ nome: p.nome, pix: p.preco.pix }, this.autor, linkProduto(p)) });
        this.ferramenta = null;
        this.renderFerramenta();
        this.texto?.focus();
      } else {
        this.propostaPeca = p.id;
        this.renderFerramenta();
        this.areaFerramenta?.querySelector<HTMLInputElement>('#ct-valor')?.focus();
      }
    };
    const filtrar = () => {
      const termos = normalizar(busca.value).split(' ').filter(Boolean);
      const todas = Object.values(this.mapa);
      const base = termos.length
        ? todas.filter((p) => { const k = normalizar(`${p.nome} ${ROTULO_CATEGORIA[p.categoria]}`); return termos.every((t) => k.includes(t)); })
        : todas.filter((p) => { const cat = this.categoriaEmFoco(); return cat ? p.categoria === cat : true; });
      const lista = base.sort((a, b) => b.indice - a.indice).slice(0, 6);
      resultados.replaceChildren(
        ...(lista.length
          ? lista.map((p) => {
              const b = h(
                'button',
                { type: 'button', class: 'ct-resultado' },
                icone(p.categoria),
                h('span', { class: 'ct-resultado__nome' }, p.nome),
                h('span', { class: 'ct-resultado__preco num' }, formatBRL(p.preco.pix)),
              );
              b.addEventListener('click', () => escolher(p));
              return h('li', {}, b);
            })
          : [h('li', { class: 'ct-vazio-lista' }, 'Nenhuma peça encontrada.')]),
      );
    };
    busca.addEventListener('input', filtrar);
    const campoBusca = h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-busca-peca' }, this.ferramenta === 'peca' ? 'Qual peça?' : 'Peça da proposta'), busca);

    if (this.ferramenta === 'peca') {
      area.replaceChildren(campoBusca, resultados);
      filtrar();
      return;
    }

    // proposta: peça (as da conversa primeiro) + valor, com a avaliação ao vivo
    const c = this.contato;
    const negociadas = c ? pecasEmNegociacao(conversaDe(this.estado, c.id)).map((x) => this.peca(x.produtoId)).filter((x): x is ProdutoCarrinho => !!x) : [];
    const escolhida = this.peca(this.propostaPeca ?? undefined);
    const atalhos = negociadas.length
      ? h(
          'div',
          { class: 'ct-chips', role: 'group', 'aria-label': 'Peças desta conversa' },
          ...negociadas.map((p) => botao(p.nome, 'ct-rapida', () => escolher(p), { 'aria-pressed': String(p.id === this.propostaPeca) })),
        )
      : null;
    if (!escolhida) {
      area.replaceChildren(atalhos ?? '', campoBusca, resultados);
      filtrar();
      return;
    }
    const valor = h('input', { id: 'ct-valor', class: 'control num', inputmode: 'decimal', autocomplete: 'off', placeholder: formatBRL(Math.round(escolhida.preco.pix * 0.85)), 'aria-describedby': 'ct-valor-av' });
    const avaliacao = h('p', { class: 'ct-faixa', id: 'ct-valor-av', 'aria-live': 'polite' }, `Referência TechStore (nova): ${formatBRL(escolhida.preco.pix)} no PIX.`);
    valor.addEventListener('input', () => {
      const v = lerValor(valor.value);
      if (v === null) {
        avaliacao.className = 'ct-faixa';
        avaliacao.textContent = `Referência TechStore (nova): ${formatBRL(escolhida.preco.pix)} no PIX.`;
        return;
      }
      const av = avaliarProposta(v, escolhida.preco.pix);
      avaliacao.className = `ct-faixa ct-faixa--${av.faixa}`;
      avaliacao.replaceChildren(h('b', {}, ROTULO_FAIXA[av.faixa]), ` ${av.mensagem}`);
    });
    const form = h(
      'form',
      { class: 'ct-propform', 'aria-label': 'Nova proposta' },
      h('p', { class: 'ct-propform__peca' }, h('span', { class: 'caption' }, 'Peça'), h('b', {}, escolhida.nome)),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-valor' }, this.autor === 'eu' ? 'Quanto você oferece (PIX)?' : 'Quanto o contato pediu (PIX)?'), valor),
      avaliacao,
      h(
        'div',
        { class: 'ct-novo__acoes' },
        h('button', { type: 'submit', class: 'btn btn--primario btn--sm' }, h('span', { class: 'btn__label' }, this.autor === 'eu' ? 'Enviar proposta' : 'Registrar proposta')),
        botao('Trocar peça', 'btn btn--ghost btn--sm', () => { this.propostaPeca = null; this.ferramenta = 'proposta'; this.renderFerramenta(); this.areaFerramenta?.querySelector<HTMLElement>('input')?.focus(); }),
      ),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = lerValor(valor.value);
      if (v === null) {
        valor.setAttribute('aria-invalid', 'true');
        avaliacao.className = 'ct-faixa ct-faixa--suspeito';
        avaliacao.textContent = 'Informe um valor, ex.: 2.350,00.';
        valor.focus();
        return;
      }
      this.enviar({ tipo: 'proposta', produtoId: escolhida.id, valor: v, texto: textoProposta({ nome: escolhida.nome, pix: escolhida.preco.pix }, v, this.autor) });
      this.ferramenta = null;
      this.renderFerramenta();
      this.texto?.focus();
    });
    area.replaceChildren(...(atalhos ? [atalhos] : []), form);
  }

  // ---- ações -----------------------------------------------------------------------------------

  private enviar(dados: Pick<Mensagem, 'tipo' | 'texto'> & Partial<Mensagem>, abrirWhats = false) {
    const c = this.contato;
    if (!c) return;
    const m: Mensagem = { ...dados, id: novoId(), contatoId: c.id, autor: this.autor, em: new Date().toISOString() };
    this.mudar(adicionarMensagem(this.estado, m));
    if (abrirWhats && m.autor === 'eu') window.open(linkWhatsApp(c.telefone, m.texto), '_blank', 'noopener');
    this.renderLog();
    this.renderRapidas();
    this.renderPainel();
    this.renderLista();
  }

  private enviarTexto(abrirWhats: boolean) {
    const t = this.texto?.value.trim();
    if (!t || !this.texto) {
      this.texto?.focus();
      return;
    }
    this.enviar({ tipo: 'texto', texto: t }, abrirWhats);
    this.texto.value = '';
    this.texto.focus();
  }

  private anexarLista(titulo: string, ids: string[], vazio: string) {
    const pecas = ids.map((id) => this.peca(id)).filter((x): x is ProdutoCarrinho => !!x);
    if (pecas.length === 0) {
      this.avisar(vazio);
      const area = this.areaFerramenta;
      if (area) {
        this.ferramenta = null;
        this.renderFerramenta();
        area.hidden = false;
        area.replaceChildren(h('p', { class: 'ct-aviso' }, vazio));
      }
      return;
    }
    this.enviar({ tipo: 'lista', titulo, itens: pecas.map((p) => p.id), texto: textoLista(titulo, pecas.map((p) => ({ nome: p.nome, pix: p.preco.pix }))) });
  }

  private anexarCarrinho() {
    this.anexarLista('Carrinho', carregarCarrinho().map((i) => i.id), 'Seu carrinho está vazio: adicione peças pela loja ou anexe uma peça.');
  }

  private anexarMonte() {
    let ids: string[] = [];
    try {
      ids = Object.values(lerEscolhas(localStorage.getItem(CHAVE_MONTE)).pecas).filter((x): x is string => typeof x === 'string');
    } catch {
      ids = [];
    }
    this.anexarLista('Monte seu PC', ids, 'Nenhuma montagem salva: escolha as peças no Monte seu PC primeiro.');
  }

  private remover(c: Contato) {
    this.mudar(removerContato(this.estado, c.id));
    this.ativo = contatosOrdenados(this.estado)[0]?.id ?? null;
    this.vista = 'lista';
    this.confirmarRemocao = false;
    this.renderTudo();
    this.avisar(`${c.nome} removido, com a conversa.`);
    this.btnNovo.focus();
  }

  // ---- painel da compra ------------------------------------------------------------------------

  private renderPainel() {
    const c = this.contato;
    const titulo = h('h2', { id: 'ct-painel-t', class: 'ct-pane__t' }, 'Painel da compra');
    if (!c) {
      this.panePainel.replaceChildren(
        titulo,
        h(
          'ul',
          { class: 'ct-dicas', role: 'list' },
          h('li', {}, h('b', {}, 'Proposta x preço TechStore. '), 'Todo valor negociado é comparado com o preço da mesma peça nova na loja.'),
          h('li', {}, h('b', {}, 'Alerta de golpe. '), 'Sinal adiantado, conta de outra pessoa, pressa e "sem nota" acendem o alerta.'),
          h('li', {}, h('b', {}, 'Compatibilidade. '), 'Peças anexadas na conversa são checadas entre si: soquete, memória, fonte e gabinete.'),
          h('li', {}, h('b', {}, 'Privado. '), 'Contatos e conversas ficam só neste navegador.'),
        ),
      );
      return;
    }
    const conversa = conversaDe(this.estado, c.id);
    const negociadas = pecasEmNegociacao(conversa);
    const pecas = negociadas.map((n) => ({ n, p: this.peca(n.produtoId) })).filter((x): x is { n: typeof x.n; p: ProdutoCarrinho } => !!x.p);

    // peças em negociação
    const secPecas = h('section', { class: 'ct-sec', 'aria-labelledby': 'ct-sec-pecas' }, h('h3', { id: 'ct-sec-pecas', class: 'ct-sec__t caption' }, 'Peças em negociação'));
    if (pecas.length === 0) {
      secPecas.append(h('p', { class: 'ct-sec__vazio' }, 'Anexe uma peça ou faça uma proposta para comparar com o preço TechStore.'));
    } else {
      secPecas.append(
        h(
          'ul',
          { class: 'ct-neg', role: 'list' },
          ...pecas.map(({ n, p }) => {
            const prop = n.ultimaProposta;
            const av = prop ? avaliarProposta(prop.valor, p.preco.pix) : null;
            const comprar = botao('Comprar nova', 'btn btn--ghost btn--sm', () => {
              salvarCarrinho(adicionarAoCarrinho(carregarCarrinho(), p.id));
              this.avisar(`${p.nome} foi para o carrinho.`);
              comprar.querySelector('.btn__label')!.textContent = 'No carrinho ✓';
            }, { 'aria-label': `Comprar ${p.nome} nova na TechStore` });
            return h(
              'li',
              { class: 'ct-neg__item' },
              h('a', { class: 'ct-neg__nome', href: url(`/produto/${p.slug}`) }, p.nome),
              h('p', { class: 'ct-neg__linha num' }, h('span', {}, 'TechStore'), h('b', {}, formatBRL(p.preco.pix))),
              prop && av
                ? h(
                    'p',
                    { class: 'ct-neg__linha num' },
                    h('span', {}, prop.autor === 'eu' ? 'Sua proposta' : 'Pedido dele'),
                    h('b', { class: `ct-faixa--${av.faixa}` }, `${formatBRL(prop.valor)} · ${ROTULO_FAIXA[av.faixa]}`),
                  )
                : null,
              comprar,
            );
          }),
        ),
      );
    }

    // compatibilidade
    const secCompat = h('section', { class: 'ct-sec', 'aria-labelledby': 'ct-sec-compat' }, h('h3', { id: 'ct-sec-compat', class: 'ct-sec__t caption' }, 'Compatibilidade'));
    const resultados = checarSelecao(selecaoDeProdutos(pecas.map(({ p }) => comoProduto(p))));
    if (resultados.length === 0) {
      secCompat.append(h('p', { class: 'ct-sec__vazio' }, 'Com 2 peças que se encaixam (ex.: processador e placa-mãe) a compatibilidade é checada aqui.'));
    } else {
      const geral = statusGeral(resultados);
      secCompat.append(
        h('p', { class: `ct-compat-geral ct-st--${geral}` }, rotuloStatus(geral)),
        h('ul', { class: 'ct-compat', role: 'list' }, ...resultados.map((r) => h('li', { class: `ct-st--${r.status}` }, h('b', {}, `${rotuloStatus(r.status)}: `), r.mensagem))),
      );
    }

    // alertas
    const alertas: Alerta[] = [...detectarAlertas(conversa)];
    for (const { n, p } of pecas) {
      if (n.ultimaProposta?.autor === 'contato' && avaliarProposta(n.ultimaProposta.valor, p.preco.pix).faixa === 'suspeito') {
        alertas.unshift({ id: `barato-${p.id}`, nivel: 'alto', titulo: 'Preço bom demais', dica: `${p.nome} por ${formatBRL(n.ultimaProposta.valor)} está muito abaixo do preço de uma nova. Desconfie.` });
      }
    }
    const secAlertas = h('section', { class: 'ct-sec', 'aria-labelledby': 'ct-sec-alertas' }, h('h3', { id: 'ct-sec-alertas', class: 'ct-sec__t caption' }, `Alertas${alertas.length ? ` (${alertas.length})` : ''}`));
    secAlertas.append(
      alertas.length
        ? h('ul', { class: 'ct-alertas', role: 'list' }, ...alertas.map((a) => h('li', { class: `ct-alerta ct-alerta--${a.nivel}` }, svg(ICO.alerta), h('div', {}, h('b', {}, a.titulo), h('p', {}, a.dica)))))
        : h('p', { class: 'ct-sec__vazio' }, 'Nada suspeito nas respostas registradas até agora.'),
    );

    // checklist
    const feitos = new Set(this.estado.checklist[c.id] ?? []);
    const n = CHECKLIST_COMPRA.filter((i) => feitos.has(i.id)).length;
    const barra = h('span', { class: 'ct-progresso__barra' });
    barra.style.setProperty('--p', String(n / CHECKLIST_COMPRA.length));
    const secCk = h(
      'section',
      { class: 'ct-sec', 'aria-labelledby': 'ct-sec-ck' },
      h('h3', { id: 'ct-sec-ck', class: 'ct-sec__t caption' }, 'Checklist de compra segura ', h('span', { class: 'num' }, `${n}/${CHECKLIST_COMPRA.length}`)),
      h('span', { class: 'ct-progresso', 'aria-hidden': 'true' }, barra),
      h(
        'ul',
        { class: 'ct-ck', role: 'list' },
        ...CHECKLIST_COMPRA.map((item) => {
          const input = h('input', { type: 'checkbox', id: `ct-ck-${item.id}`, checked: feitos.has(item.id), 'aria-describedby': `ct-ck-${item.id}-d` });
          input.addEventListener('change', () => {
            this.mudar(alternarChecklist(this.estado, c.id, item.id));
            this.renderPainel();
            this.renderLista();
            this.panePainel.querySelector<HTMLInputElement>(`#ct-ck-${item.id}`)?.focus();
          });
          return h(
            'li',
            {},
            h('label', { class: 'ct-ck__item', for: `ct-ck-${item.id}` }, input, h('span', { class: 'ct-ck__box', 'aria-hidden': 'true' }), h('span', {}, item.rotulo)),
            h('p', { class: 'ct-ck__dica', id: `ct-ck-${item.id}-d` }, item.dica),
          );
        }),
      ),
    );

    this.panePainel.replaceChildren(titulo, secAlertas, secPecas, secCompat, secCk);
  }
}

customElements.define('contatos-app', ContatosApp);
