// <contatos-app>: conversas de compra de hardware dentro do site (página /contatos).
// Lista de contatos → conversa → painel da compra (peças, propostas x preço TechStore, compatibilidade, alertas de
// golpe e checklist). As mensagens saem pelo bot do Telegram da TechStore e as respostas do contato (texto, fotos,
// vídeos, botões da proposta) voltam para cá: o site consulta a API a cada poucos segundos enquanto está aberto.
// Nada redireciona para outro app; o contato só abre, uma vez, o convite do bot.
import { carregar as carregarCarrinho, carregarMapa, salvar as salvarCarrinho } from '../lib/cart/browser.ts';
import { adicionar as adicionarAoCarrinho } from '../lib/cart/store.ts';
import type { MapaCarrinho, ProdutoCarrinho } from '../lib/cart/totais.ts';
import { ROTULO_CATEGORIA, normalizar } from '../lib/catalog/consulta.ts';
import { formatBRL } from '../lib/catalog/preco.ts';
import { CATEGORIAS } from '../lib/catalog/types.ts';
import type { Categoria, Produto } from '../lib/catalog/types.ts';
import { checarSelecao, rotuloStatus, selecaoDeProdutos, statusGeral } from '../lib/compat/index.ts';
import { ClienteContatos, criarConta, ErroApi, linkConvite } from '../lib/contatos/cliente.ts';
import {
  CHAVE_ANTIGA,
  CHAVE_CACHE,
  CHAVE_CONTA,
  contatoPorTelefone,
  contatosOrdenados,
  conversaDe,
  estadoVazio,
  lerEstado,
  naoLidas,
  NOME_CONTA_MAX,
  NOME_MAX,
  PAPEIS,
  ROTULO_PAPEL,
  serializarEstado,
  TEXTO_MAX,
  ultimaMensagem,
} from '../lib/contatos/estado.ts';
import type { Contato, Estado, Mensagem, Papel } from '../lib/contatos/estado.ts';
import {
  alertasDoContato,
  avaliarProposta,
  CHECKLIST_COMPRA,
  lerValor,
  pecasEmNegociacao,
  perguntasRapidas,
  ROTULO_FAIXA,
  textoLista,
  textoProduto,
  textoProposta,
} from '../lib/contatos/negociacao.ts';
import type { Alerta } from '../lib/contatos/negociacao.ts';
import { formatarTelefone, normalizarTelefone } from '../lib/contatos/telefone.ts';
import { lerEscolhas } from '../lib/monte/regras.ts';
import { resumoSpecs } from '../components/shop/specs.ts';
import { url } from '../lib/url.ts';
import { h, icone } from './dom.ts';

const CHAVE_MONTE = 'techstore:monte:v1';
const CHAVE_VISTO = 'techstore:contatos:visto:v1';
const SYNC_MS = 3000;
const SYNC_ERRO_MS = 15000;
type Ferramenta = 'peca' | 'proposta' | null;
type Vista = 'lista' | 'conversa';

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const dia = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
const iniciais = (nome: string) =>
  (nome.match(/\p{L}[\p{L}\p{N}]*/gu) ?? []).slice(0, 2).map((p) => p.charAt(0).toUpperCase()).join('') || '?';
const primeiroNome = (nome: string) => nome.split(/\s+/)[0] ?? nome;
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
  lixo: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  enviar: 'M4 12 20 4l-6 16-3-7z',
  alerta: 'M12 3 2 20h20zM12 9v5M12 17v.5',
  copiar: 'M8 8h11v11H8zM5 16V5h11',
  compartilhar: 'M12 4v11M7 9l5-5 5 5M5 14v6h14v-6',
  convite: 'M4 6h16v12H4zM4 7l8 6 8-6',
  ok: 'M5 12.5 10 17l9-10',
  chave: 'M8 15a4 4 0 1 1 3.9-5H21v3h-2v2h-3v-2h-4.1A4 4 0 0 1 8 15z',
};

function botao(rotulo: string, classe: string, fn: (e: MouseEvent) => void, attrs: Record<string, string | boolean | undefined> = {}, icoD?: string): HTMLButtonElement {
  const b = h('button', { type: 'button', class: classe, ...attrs }, icoD ? svg(icoD) : null, h('span', { class: 'btn__label' }, rotulo));
  b.addEventListener('click', fn);
  return b;
}

const lerJson = <T>(chave: string, padrao: T): T => {
  try {
    const v = localStorage.getItem(chave);
    return v ? (JSON.parse(v) as T) : padrao;
  } catch {
    return padrao;
  }
};
const gravar = (chave: string, v: unknown) => {
  try {
    localStorage.setItem(chave, typeof v === 'string' ? v : JSON.stringify(v));
  } catch {
    /* armazenamento cheio/bloqueado: vale só nesta aba */
  }
};

class ContatosApp extends HTMLElement {
  private cliente: ClienteContatos | null = null;
  private token: string | null = null;
  private bot: string | null = null;
  private estado: Estado = estadoVazio();
  private mapa: MapaCarrinho = {};
  private semCatalogo = false;
  private ativo: string | null = null;
  private vista: Vista = 'lista';
  private ferramenta: Ferramenta = null;
  private propostaPeca: string | null = null;
  private buscaContato = '';
  private confirmarRemocao = false;
  private visto: Record<string, string> = {};
  private midias = new Map<string, Promise<string>>();
  private timer: number | undefined;
  private offline = false;
  private ocupado = false;
  /** A 1ª sincronização da página baixa tudo (o cache local pode estar velho com a mesma versão). */
  private sincronizado = false;

  // regiões fixas
  private grade!: HTMLDivElement;
  private ulContatos!: HTMLUListElement;
  private nContatos!: HTMLElement;
  private formNovo!: HTMLFormElement;
  private btnNovo!: HTMLButtonElement;
  private paneConversa!: HTMLElement;
  private panePainel!: HTMLElement;
  private aviso!: HTMLElement;
  private rodapeConta!: HTMLElement;
  private status!: HTMLElement;
  // regiões da conversa ativa
  private log: HTMLOListElement | null = null;
  private texto: HTMLTextAreaElement | null = null;
  private areaFerramenta: HTMLElement | null = null;
  private rapidas: HTMLElement | null = null;
  private logAssinatura = '';

  async connectedCallback() {
    try {
      localStorage.removeItem(CHAVE_ANTIGA);
    } catch {
      /* sem armazenamento */
    }
    this.token = lerJson<{ token?: string }>(CHAVE_CONTA, {}).token ?? null;
    this.visto = lerJson<Record<string, string>>(CHAVE_VISTO, {});
    this.status = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
    try {
      this.mapa = await carregarMapa();
    } catch {
      this.semCatalogo = true;
    }
    if (!this.token) {
      this.renderAtivacao();
      return;
    }
    this.iniciar();
  }

  disconnectedCallback() {
    window.clearTimeout(this.timer);
  }

  // ---- conta -----------------------------------------------------------------------------------

  private renderAtivacao(erroMsg = '') {
    const nome = h('input', { id: 'ct-conta-nome', class: 'control', required: true, maxlength: NOME_CONTA_MAX, autocomplete: 'name', placeholder: 'ex.: Guilherme', 'aria-describedby': 'ct-conta-dica ct-conta-erro' });
    const erro = h('p', { class: 'field__error', id: 'ct-conta-erro', hidden: !erroMsg }, erroMsg);
    const enviar = h('button', { type: 'submit', class: 'btn btn--primario' }, h('span', { class: 'btn__label' }, 'Ativar meus Contatos'));
    const form = h(
      'form',
      { class: 'ct-ativar__form', novalidate: true, 'aria-label': 'Ativar Contatos' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-conta-nome' }, 'Como você quer aparecer para os contatos?'), nome, h('p', { class: 'field__hint', id: 'ct-conta-dica' }, 'É o nome que aparece em cima das suas mensagens.'), erro),
      enviar,
    );
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = nome.value.trim();
      if (!n) {
        nome.setAttribute('aria-invalid', 'true');
        erro.textContent = 'Informe um nome.';
        erro.hidden = false;
        nome.focus();
        return;
      }
      enviar.disabled = true;
      try {
        const r = await criarConta(n);
        this.salvarToken(r.token);
        this.bot = r.bot;
        this.aplicar(r.estado);
        this.iniciar();
        this.avisar('Contatos ativado.');
      } catch (er) {
        enviar.disabled = false;
        this.renderAtivacao(er instanceof Error ? er.message : 'Não foi possível ativar agora.');
      }
    });

    const chave = h('input', { id: 'ct-chave', class: 'control num', autocomplete: 'off', spellcheck: false, 'aria-describedby': 'ct-chave-erro' });
    const erroChave = h('p', { class: 'field__error', id: 'ct-chave-erro', hidden: true });
    const formChave = h(
      'form',
      { class: 'ct-ativar__chave', novalidate: true, 'aria-label': 'Entrar com chave de acesso' },
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-chave' }, 'Chave de acesso'), chave, erroChave),
      h('button', { type: 'submit', class: 'btn btn--ghost btn--sm' }, h('span', { class: 'btn__label' }, 'Entrar')),
    );
    formChave.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = chave.value.trim();
      try {
        const r = await new ClienteContatos(t).estado();
        this.salvarToken(t);
        if (r) { this.bot = r.bot; this.aplicar(r.estado); }
        this.iniciar();
      } catch (er) {
        chave.setAttribute('aria-invalid', 'true');
        erroChave.textContent = er instanceof ErroApi && er.status === 401 ? 'Chave não encontrada.' : er instanceof Error ? er.message : 'Erro.';
        erroChave.hidden = false;
        chave.focus();
      }
    });

    this.replaceChildren(
      h(
        'section',
        { class: 'ct-ativar ct-pane', 'aria-labelledby': 'ct-ativar-t' },
        h('p', { class: 'caption' }, 'Conversa de compra'),
        h('h2', { id: 'ct-ativar-t', class: 'ct-boasvindas__t', tabindex: '-1' }, 'Negocie peças ', h('span', { class: 'keyword' }, 'sem cair em cilada.')),
        h(
          'ol',
          { class: 'ct-passos', role: 'list' },
          h('li', {}, h('span', {}, h('b', {}, 'Adicione o contato'), ' com nome e telefone e mande o convite para ele uma vez.')),
          h('li', {}, h('span', {}, h('b', {}, 'Converse daqui mesmo.'), ' Ele recebe e responde pelo Telegram, com fotos e vídeos; tudo volta para esta tela.')),
          h('li', {}, h('span', {}, h('b', {}, 'Proposta com botões.'), ' Ele aceita, recusa ou faz contraproposta, e cada valor é comparado com o preço TechStore.')),
        ),
        form,
        h('details', { class: 'ct-ativar__mais' }, h('summary', {}, 'Já tenho uma chave de acesso'), formChave),
      ),
      this.status,
    );
    if (erroMsg) nome.focus();
  }

  private salvarToken(t: string) {
    this.token = t;
    gravar(CHAVE_CONTA, { token: t });
  }

  private sairDaConta() {
    try {
      localStorage.removeItem(CHAVE_CONTA);
      localStorage.removeItem(CHAVE_CACHE);
    } catch {
      /* nada */
    }
    window.clearTimeout(this.timer);
    this.token = null;
    this.cliente = null;
    this.estado = estadoVazio();
    this.ativo = null;
    this.renderAtivacao();
  }

  private iniciar() {
    this.cliente = new ClienteContatos(this.token!);
    if (this.estado.versao === 0) this.estado = lerEstado(localStorage.getItem(CHAVE_CACHE));
    this.bot ??= lerJson<{ bot?: string }>(CHAVE_CONTA, {}).bot ?? null;
    this.ativo = contatosOrdenados(this.estado)[0]?.id ?? null;
    this.montarEsqueleto();
    this.renderTudo();
    void this.sincronizar();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.sincronizar();
    });
    window.addEventListener('online', () => void this.sincronizar());
  }

  // ---- sincronização ---------------------------------------------------------------------------

  private async sincronizar() {
    window.clearTimeout(this.timer);
    if (!this.cliente) return;
    let espera = SYNC_MS;
    try {
      const r = await this.cliente.estado(this.sincronizado && this.estado.versao ? this.estado.versao : undefined);
      this.sincronizado = true;
      this.setOffline(false);
      if (r) {
        if (r.bot) { this.bot = r.bot; gravar(CHAVE_CONTA, { token: this.token, bot: r.bot }); }
        this.aplicar(r.estado);
        this.renderTudo(true);
      }
    } catch (e) {
      if (e instanceof ErroApi && e.status === 401) {
        this.sairDaConta();
        this.avisar('A chave deste aparelho não vale mais. Ative de novo.');
        return;
      }
      this.setOffline(true, e instanceof Error ? e.message : undefined);
      espera = SYNC_ERRO_MS;
    }
    if (document.visibilityState === 'visible') this.timer = window.setTimeout(() => void this.sincronizar(), espera);
  }

  private aplicar(e: Estado) {
    this.estado = e;
    gravar(CHAVE_CACHE, serializarEstado(e));
    if (this.ativo && !e.contatos.some((c) => c.id === this.ativo)) this.ativo = null;
    if (this.ativo && this.vista === 'conversa') this.marcarVisto(this.ativo);
  }

  /** Ação no servidor; atualiza a tela com o estado devolvido. Erro → aviso. */
  private async acao(op: string, corpo: Record<string, unknown>): Promise<boolean> {
    if (!this.cliente) return false;
    this.ocupado = true;
    try {
      this.aplicar(await this.cliente.acao(op, corpo));
      this.setOffline(false);
      return true;
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Erro no servidor de mensagens.';
      this.mostrarErro(msg);
      if (e instanceof ErroApi && e.status === 0) this.setOffline(true, msg);
      return false;
    } finally {
      this.ocupado = false;
    }
  }

  private setOffline(off: boolean, msg?: string) {
    this.offline = off;
    if (!this.aviso) return;
    this.aviso.hidden = !off;
    this.aviso.textContent = off ? `${msg ?? 'Sem conexão com o servidor de mensagens.'} Tentando de novo…` : '';
  }

  private mostrarErro(msg: string) {
    this.avisar(msg);
    const alvo = this.paneConversa?.querySelector<HTMLElement>('.ct-erro-envio');
    if (alvo) {
      alvo.textContent = msg;
      alvo.hidden = false;
    }
  }

  private avisar(msg: string) {
    this.status.textContent = '';
    setTimeout(() => { this.status.textContent = msg; }, 30);
  }

  private marcarVisto(cid: string) {
    const ultima = conversaDe(this.estado, cid).at(-1)?.em;
    if (ultima && this.visto[cid] !== ultima) {
      this.visto[cid] = ultima;
      gravar(CHAVE_VISTO, this.visto);
    }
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
    this.rodapeConta = h('div', { class: 'ct-conta' });

    const lista = h(
      'aside',
      { class: 'ct-lista ct-pane', 'aria-labelledby': 'ct-lista-t' },
      h('div', { class: 'ct-lista__topo' }, h('h2', { id: 'ct-lista-t', class: 'ct-pane__t' }, 'Contatos ', this.nContatos), this.btnNovo),
      this.formNovo,
      h('div', { class: 'field ct-busca-campo' }, h('label', { class: 'sr-only', for: 'ct-busca' }, 'Buscar contato'), busca),
      this.ulContatos,
      this.rodapeConta,
    );
    this.paneConversa = h('section', { class: 'ct-conversa ct-pane', 'aria-labelledby': 'ct-conv-t' });
    this.panePainel = h('aside', { class: 'ct-painel ct-pane', 'aria-labelledby': 'ct-painel-t' });
    this.aviso = h('p', { class: 'ct-offline', role: 'alert', hidden: true });
    this.grade = h('div', { class: 'ct-grade', 'data-vista': this.vista }, lista, this.paneConversa, this.panePainel);
    this.replaceChildren(this.aviso, this.grade, this.status);
    this.setOffline(this.offline);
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
        h('label', { class: 'field__label', for: 'ct-tel' }, 'Telefone', h('span', { class: 'field__req', 'aria-hidden': 'true' }, ' *')),
        tel,
        h('p', { class: 'field__hint', id: 'ct-tel-dica' }, 'DDD + número. Outro país: comece com +. Ele confirma o número no Telegram.'),
        erro('ct-tel-erro'),
      ),
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-papel' }, 'Quem é'), h('span', { class: 'select' }, papel)),
      interesses,
      h('div', { class: 'ct-novo__acoes' }, h('button', { type: 'submit', class: 'btn btn--primario btn--sm' }, h('span', { class: 'btn__label' }, 'Salvar contato')), botao('Cancelar', 'btn btn--ghost btn--sm', () => this.alternarFormNovo(false))),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.salvarNovo(form, nome, tel, papel);
    });
    return form;
  }

  private alternarFormNovo(abrir = this.formNovo.hidden) {
    this.formNovo.hidden = !abrir;
    this.btnNovo.setAttribute('aria-expanded', String(abrir));
    if (abrir) {
      this.irPara('lista');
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

  private async salvarNovo(form: HTMLFormElement, nome: HTMLInputElement, tel: HTMLInputElement, papel: HTMLSelectElement) {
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
    const antes = new Set(this.estado.contatos.map((c) => c.id));
    const salvar = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    salvar.disabled = true;
    const ok = await this.acao('contato', { nome: n, telefone: t, papel: papel.value as Papel, interesses });
    salvar.disabled = false;
    if (!ok) {
      this.erro(tel, this.status.textContent || 'Não foi possível salvar. Tente de novo.');
      return;
    }
    const novo = this.estado.contatos.find((c) => !antes.has(c.id));
    this.formNovo.reset();
    this.formNovo.hidden = true;
    this.btnNovo.setAttribute('aria-expanded', 'false');
    this.avisar(`${n} adicionado. Envie o convite para começar a conversa.`);
    if (novo) this.abrirConversa(novo.id);
    else this.renderTudo();
  }

  // ---- navegação -------------------------------------------------------------------------------

  private irPara(v: Vista) {
    this.vista = v;
    this.grade.dataset['vista'] = v;
    this.closest('.ct')?.setAttribute('data-vista', v);
  }

  private abrirConversa(id: string) {
    this.ativo = id;
    this.ferramenta = null;
    this.confirmarRemocao = false;
    this.propostaPeca = null;
    this.irPara('conversa');
    this.marcarVisto(id);
    this.renderTudo();
    this.paneConversa.querySelector<HTMLElement>('#ct-conv-t')?.focus();
  }

  private voltarParaLista() {
    this.irPara('lista');
    this.ulContatos.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
  }

  // ---- render ----------------------------------------------------------------------------------

  /** `doServidor`: atualização vinda da sincronização — não refaz o compositor (preserva o que você digita). */
  private renderTudo(doServidor = false) {
    this.irPara(this.vista);
    this.renderLista();
    this.renderConta();
    if (doServidor && this.log && this.contato && this.paneConversa.dataset['contato'] === this.contato.id) {
      this.renderTopo();
      this.renderLog();
      this.renderRapidas();
      this.atualizarPlaceholder();
    } else {
      this.renderConversa();
    }
    if (!(doServidor && this.panePainel.contains(document.activeElement))) this.renderPainel();
  }

  private renderConta() {
    const nome = this.estado.conta?.nome ?? '';
    const chave = h('input', { class: 'control num ct-conta__chave', readonly: true, value: this.token ?? '', 'aria-label': 'Sua chave de acesso' });
    const copiar = botao('Copiar chave', 'btn btn--ghost btn--sm', () => void this.copiar(this.token ?? '', 'Chave copiada.'), {}, ICO.copiar);
    const mudar = h('input', { id: 'ct-conta-novo', class: 'control', maxlength: NOME_CONTA_MAX, value: nome, autocomplete: 'name' });
    const formNome = h('form', { class: 'ct-conta__form', 'aria-label': 'Mudar meu nome' }, h('label', { class: 'field__label', for: 'ct-conta-novo' }, 'Seu nome para os contatos'), mudar, h('button', { type: 'submit', class: 'btn btn--ghost btn--sm' }, h('span', { class: 'btn__label' }, 'Salvar nome')));
    formNome.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (await this.acao('nome', { nome: mudar.value })) { this.renderTudo(); this.avisar('Nome atualizado.'); }
    });
    const aberto = this.rodapeConta.querySelector('details')?.open ?? false;
    this.rodapeConta.replaceChildren(
      h(
        'details',
        { class: 'ct-conta__det', open: aberto },
        h('summary', {}, svg(ICO.chave), h('span', {}, 'Você aparece como ', h('b', {}, nome || '—'))),
        formNome,
        h('p', { class: 'field__hint' }, 'Para usar em outro aparelho (celular, outro navegador), entre lá com esta chave. Guarde-a: sem ela, a conta não volta.'),
        chave,
        h('div', { class: 'ct-novo__acoes' }, copiar, botao('Sair deste aparelho', 'btn btn--ghost btn--sm', () => this.sairDaConta())),
      ),
    );
  }

  private renderLista() {
    const todos = contatosOrdenados(this.estado);
    this.nContatos.textContent = String(todos.length);
    const termo = normalizar(this.buscaContato);
    const visiveis = termo
      ? todos.filter((c) => {
          const pecas = conversaDe(this.estado, c.id).flatMap((m) => (m.produtoId ? [this.peca(m.produtoId)?.nome ?? m.titulo ?? ''] : []));
          return normalizar([c.nome, c.telefone, c.tgNome ?? '', ROTULO_PAPEL[c.papel], ...c.interesses.map((i) => ROTULO_CATEGORIA[i]), ...pecas].join(' ')).includes(termo);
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
        const risco = alertasDoContato(c, conversa).some((a) => a.nivel === 'alto');
        const novas = c.id === this.ativo && this.vista === 'conversa' ? 0 : naoLidas(this.estado, c.id, this.visto[c.id]);
        const previa = ultima
          ? `${ultima.autor === 'eu' ? 'Você: ' : ''}${ultima.texto.split('\n')[0]}`
          : c.status === 'convidado' ? 'Convite ainda não aberto' : formatarTelefone(c.telefone);
        const b = h(
          'button',
          { type: 'button', class: 'ct-item', 'aria-current': c.id === this.ativo ? 'true' : undefined },
          h('span', { class: 'ct-avatar', 'aria-hidden': 'true' }, iniciais(c.nome), h('span', { class: `ct-avatar__luz ct-avatar__luz--${c.status}` })),
          h(
            'span',
            { class: 'ct-item__corpo' },
            h(
              'span',
              { class: 'ct-item__linha' },
              h('span', { class: 'ct-item__nome' }, c.nome),
              ultima ? h('span', { class: 'ct-item__hora num' }, hora.format(new Date(ultima.em))) : null,
              novas ? h('span', { class: 'ct-item__novas num', 'aria-label': `${novas} ${novas === 1 ? 'mensagem nova' : 'mensagens novas'}` }, String(novas)) : null,
            ),
            h('span', { class: 'ct-item__previa' }, previa),
            h(
              'span',
              { class: 'ct-item__meta caption' },
              this.rotuloStatus(c),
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

  private rotuloStatus(c: Contato): string {
    if (c.status === 'convidado') return 'Convite pendente';
    if (c.status === 'saiu') return 'Saiu da conversa';
    if (c.verificado === 'sim') return 'Número confirmado';
    if (c.verificado === 'nao') return 'Número diferente';
    return 'Conectado';
  }

  private renderConversa() {
    const c = this.contato;
    this.log = null;
    this.texto = null;
    this.areaFerramenta = null;
    this.rapidas = null;
    this.logAssinatura = '';
    delete this.paneConversa.dataset['contato'];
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
            h('li', {}, h('span', {}, h('b', {}, 'Adicione o contato'), ' com nome e telefone: vendedor, loja, técnico ou amigo.')),
            h('li', {}, h('span', {}, h('b', {}, 'Mande o convite uma vez.'), ' Ele abre o bot da TechStore no Telegram e a conversa fica ligada aqui.')),
            h('li', {}, h('span', {}, h('b', {}, 'Anexe peças e faça propostas.'), ' Ele responde com texto, fotos, vídeos ou pelos botões; o painel aponta golpe e checa compatibilidade.')),
          ),
          this.estado.contatos.length === 0 ? botao('Adicionar o primeiro contato', 'btn btn--primario', () => this.alternarFormNovo(true), {}, ICO.mais) : null,
        ),
      );
      return;
    }

    this.paneConversa.dataset['contato'] = c.id;
    const topo = h('header', { class: 'ct-conv__topo' });
    this.log = h('ol', { class: 'ct-log', role: 'log', 'aria-label': `Mensagens com ${c.nome}`, tabindex: '0' });
    this.paneConversa.replaceChildren(topo, this.log, this.montarCompositor(c));
    this.renderTopo();
    this.renderLog();
    this.renderRapidas();
    this.renderFerramenta();
  }

  private renderTopo() {
    const c = this.contato;
    const topo = this.paneConversa.querySelector<HTMLElement>('.ct-conv__topo');
    if (!c || !topo) return;
    const voltar = botao('Contatos', 'btn btn--ghost btn--sm ct-voltar', () => this.voltarParaLista(), {}, ICO.voltar);
    const remover = this.confirmarRemocao
      ? h(
          'span',
          { class: 'ct-confirma' },
          botao('Confirmar remoção', 'btn btn--ghost btn--sm ct-perigo', () => void this.remover(c)),
          botao('Manter', 'btn btn--ghost btn--sm', () => { this.confirmarRemocao = false; this.renderTopo(); this.paneConversa.querySelector<HTMLElement>('.ct-remover')?.focus(); }),
        )
      : botao('Remover', 'btn btn--ghost btn--sm ct-remover', () => {
          this.confirmarRemocao = true;
          this.renderTopo();
          this.paneConversa.querySelector<HTMLElement>('.ct-perigo')?.focus();
        }, { 'aria-label': `Remover ${c.nome}` }, ICO.lixo);

    const selo =
      c.status === 'conectado'
        ? c.verificado === 'sim'
          ? h('span', { class: 'ct-selo ct-selo--ok' }, svg(ICO.ok), 'número confirmado')
          : c.verificado === 'nao'
            ? h('span', { class: 'ct-selo ct-selo--alerta' }, svg(ICO.alerta), `confirmou ${formatarTelefone(c.telefoneTg ?? '')}`)
            : h('span', { class: 'ct-selo' }, 'número ainda não confirmado')
        : h('span', { class: 'ct-selo ct-selo--pendente' }, c.status === 'saiu' ? 'saiu da conversa' : 'convite pendente');

    topo.replaceChildren(
      voltar,
      h('span', { class: 'ct-avatar ct-avatar--g', 'aria-hidden': 'true' }, iniciais(c.nome), h('span', { class: `ct-avatar__luz ct-avatar__luz--${c.status}` })),
      h(
        'div',
        { class: 'ct-conv__id' },
        h('h2', { id: 'ct-conv-t', class: 'ct-conv__nome', tabindex: '-1' }, c.nome),
        h(
          'p',
          { class: 'ct-conv__meta caption' },
          h('span', { class: 'num' }, formatarTelefone(c.telefone)),
          ` · ${ROTULO_PAPEL[c.papel]}`,
          c.tgNome && c.tgNome !== c.nome ? ` · no Telegram: ${c.tgNome}` : '',
        ),
        selo,
      ),
      h('div', { class: 'ct-conv__acoes' }, remover),
    );
  }

  private cardConvite(c: Contato): HTMLElement | null {
    if (c.status === 'conectado') return null;
    if (!c.convite || !this.bot) {
      return h(
        'div',
        { class: 'ct-convite' },
        h('p', { class: 'caption' }, c.status === 'saiu' ? `${primeiroNome(c.nome)} saiu da conversa` : 'Convite'),
        h('p', {}, c.status === 'saiu' ? 'Para voltar a conversar, gere um convite novo e mande para ele.' : 'Gerando o convite…'),
        c.status === 'saiu' ? botao('Gerar convite novo', 'btn btn--primario btn--sm', () => void this.acao('convite', { contatoId: c.id }).then(() => this.renderTudo()), {}, ICO.convite) : null,
      );
    }
    const link = linkConvite(this.bot, c.convite);
    const texto = `Oi, ${primeiroNome(c.nome)}! Para conversarmos sobre peças de PC pela TechStore, abra: ${link}`;
    const share = typeof navigator.share === 'function'
      ? botao('Compartilhar', 'btn btn--ghost btn--sm', () => void navigator.share({ title: 'Convite TechStore', text: texto }).catch(() => undefined), {}, ICO.compartilhar)
      : null;
    return h(
      'div',
      { class: 'ct-convite' },
      h('p', { class: 'caption' }, `Convite para ${primeiroNome(c.nome)}`),
      h('p', {}, 'Mande este link para ele por SMS, e-mail ou como preferir. Quando ele abrir, a conversa liga e o que você escrever até lá sai na hora.'),
      h('input', { class: 'control num ct-convite__link', readonly: true, value: link, 'aria-label': `Link do convite para ${c.nome}` }),
      h('div', { class: 'ct-novo__acoes' }, botao('Copiar convite', 'btn btn--primario btn--sm', () => void this.copiar(texto, 'Convite copiado.'), {}, ICO.copiar), share),
    );
  }

  private async copiar(t: string, ok: string) {
    try {
      await navigator.clipboard.writeText(t);
      this.avisar(ok);
    } catch {
      this.avisar('Não foi possível copiar: selecione o texto e copie.');
    }
  }

  private renderLog() {
    const c = this.contato;
    if (!c || !this.log) return;
    const conversa = conversaDe(this.estado, c.id);
    const assinatura = `${c.status}|${c.convite}|${this.bot}|${conversa.map((m) => `${m.id}:${m.entrega ?? ''}`).join(',')}`;
    if (assinatura === this.logAssinatura) return;
    const noFim = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 80;
    this.logAssinatura = assinatura;
    const itens: HTMLLIElement[] = [];
    const convite = this.cardConvite(c);
    if (convite) itens.push(h('li', { class: 'ct-log__convite' }, convite));
    if (conversa.length === 0) {
      itens.push(h('li', { class: 'ct-log__vazio' }, h('p', {}, `Comece a conversa com ${c.nome}.`), h('p', { class: 'caption' }, 'Use uma pergunta rápida, anexe uma peça ou faça uma proposta.')));
    }
    let diaAtual = '';
    for (const m of conversa) {
      const d = rotuloDia(m.em);
      if (d !== diaAtual) {
        diaAtual = d;
        itens.push(h('li', { class: 'ct-dia caption', 'aria-hidden': 'true' }, d));
      }
      itens.push(m.tipo === 'sistema' ? h('li', { class: 'ct-sistema caption' }, m.texto) : this.bolha(c, m));
    }
    this.log.replaceChildren(...itens);
    if (noFim || !this.log.dataset['montado']) this.log.scrollTop = this.log.scrollHeight;
    this.log.dataset['montado'] = '1';
  }

  private bolha(c: Contato, m: Mensagem): HTMLLIElement {
    const quem = m.autor === 'eu' ? 'Você' : c.nome;
    const corpo: Node[] = [];
    const p = this.peca(m.produtoId);
    if (m.tipo === 'produto' && p) {
      corpo.push(this.cardPeca(p));
    } else if (m.tipo === 'proposta' && m.valor !== undefined) {
      const ref = p?.preco.pix;
      const av = ref ? avaliarProposta(m.valor, ref) : null;
      const resposta = this.estado.mensagens.filter((x) => x.tipo === 'resposta' && x.respostaA === m.id).at(-1);
      corpo.push(
        h(
          'div',
          { class: 'ct-prop' },
          h('p', { class: 'caption' }, m.autor === 'eu' ? 'Sua proposta' : 'Contraproposta'),
          h('p', { class: 'ct-prop__nome' }, p?.nome ?? m.titulo ?? 'Peça'),
          h('p', { class: 'ct-prop__valor num' }, formatBRL(m.valor), h('span', { class: 'ct-prop__pix' }, ' no PIX')),
          ref ? h('p', { class: 'ct-prop__ref num' }, `TechStore (nova): ${formatBRL(ref)}`) : null,
          av ? h('p', { class: `ct-faixa ct-faixa--${av.faixa}` }, h('b', {}, ROTULO_FAIXA[av.faixa]), ` ${av.mensagem}`) : null,
          m.autor === 'eu'
            ? h('p', { class: `ct-prop__estado${resposta ? (resposta.aceite ? ' ct-prop__estado--ok' : ' ct-prop__estado--nao') : ''}` },
                resposta ? (resposta.aceite ? 'Aceita' : 'Recusada') : m.entrega === 'enviada' ? `${primeiroNome(c.nome)} pode aceitar, recusar ou fazer contraproposta` : '')
            : null,
        ),
      );
    } else if (m.tipo === 'resposta') {
      corpo.push(h('p', { class: `ct-resposta ${m.aceite ? 'ct-resposta--ok' : 'ct-resposta--nao'}` }, svg(m.aceite ? ICO.ok : ICO.alerta), m.texto));
    } else if (m.tipo === 'foto' || m.tipo === 'video') {
      corpo.push(this.midia(c, m));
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

    const apagar = botao('Apagar', 'ct-msg__acao', () => void this.apagar(c, m), {
      'aria-label': `Apagar mensagem de ${quem} das ${hora.format(new Date(m.em))}${m.autor === 'eu' ? ' (some também no Telegram dele)' : ''}`,
    });
    const entrega =
      m.autor !== 'eu' || !m.entrega
        ? null
        : m.entrega === 'enviada'
          ? h('span', { class: 'ct-entrega ct-entrega--ok' }, svg(ICO.ok), 'entregue')
          : m.entrega === 'fila'
            ? h('span', { class: 'ct-entrega' }, 'na fila: sai quando ele abrir o convite')
            : h(
                'span',
                { class: 'ct-entrega ct-entrega--falhou' },
                'não entregue',
                c.status === 'conectado' ? botao('Tentar de novo', 'ct-msg__acao', () => void this.acao('reenviar', { contatoId: c.id, mensagemId: m.id }).then(() => this.renderTudo())) : null,
              );

    return h(
      'li',
      { class: `ct-msg ct-msg--${m.autor}`, 'data-tipo': m.tipo },
      h('p', { class: 'sr-only' }, `${quem}:`),
      ...corpo,
      h('p', { class: 'ct-msg__rodape' }, h('time', { class: 'num', datetime: m.em }, hora.format(new Date(m.em))), entrega, apagar),
    );
  }

  private midia(c: Contato, m: Mensagem): HTMLElement {
    const fig = h('figure', { class: 'ct-midia' });
    const legenda = m.texto !== 'Foto' && m.texto !== 'Vídeo' ? h('figcaption', {}, m.texto) : null;
    const carregando = h('p', { class: 'ct-midia__carregando caption' }, m.tipo === 'foto' ? 'Carregando foto…' : 'Carregando vídeo…');
    fig.append(carregando);
    if (legenda) fig.append(legenda);
    if (!this.midias.has(m.id) && this.cliente) this.midias.set(m.id, this.cliente.midia(c.id, m.id));
    this.midias.get(m.id)
      ?.then((src) => {
        const el = m.tipo === 'foto'
          ? h('img', { src, alt: legenda ? `Foto de ${c.nome}: ${m.texto}` : `Foto enviada por ${c.nome}`, loading: 'lazy', decoding: 'async', width: 320, height: 240 })
          : h('video', { src, controls: true, preload: 'metadata', width: 320, height: 240, 'aria-label': `Vídeo enviado por ${c.nome}` });
        carregando.replaceWith(el);
      })
      .catch(() => {
        this.midias.delete(m.id);
        carregando.textContent = 'Não foi possível carregar. Atualize a página para tentar de novo.';
      });
    return fig;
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
    this.texto = h('textarea', { id: 'ct-texto', class: 'control ct-texto', rows: 2, maxlength: TEXTO_MAX, placeholder: this.placeholder(c) });
    this.texto.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        void this.enviarTexto();
      }
    });
    const enviar = h('button', { type: 'submit', class: 'btn btn--primario ct-enviar' }, svg(ICO.enviar), h('span', { class: 'btn__label' }, 'Enviar'));
    const form = h(
      'form',
      { class: 'ct-form', 'aria-label': 'Nova mensagem' },
      h('label', { class: 'sr-only', for: 'ct-texto' }, 'Mensagem'),
      this.texto,
      enviar,
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.enviarTexto();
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
      botao('Carrinho', 'btn btn--ghost btn--sm ct-tool', () => void this.anexarCarrinho(), {}, ICO.carrinho),
      botao('Monte seu PC', 'btn btn--ghost btn--sm ct-tool', () => void this.anexarMonte(), {}, ICO.monte),
    );
    this.areaFerramenta = h('div', { class: 'ct-ferramenta', id: 'ct-ferramenta', hidden: true });
    this.rapidas = h('div', { class: 'ct-rapidas', role: 'group', 'aria-label': 'Perguntas rápidas' });
    const erro = h('p', { class: 'ct-erro-envio', role: 'alert', hidden: true });
    return h('div', { class: 'ct-compor' }, this.rapidas, ferramentas, this.areaFerramenta, erro, form);
  }

  private placeholder(c: Contato): string {
    if (c.status === 'conectado') return 'Escreva uma mensagem';
    return c.status === 'saiu' ? `${primeiroNome(c.nome)} saiu: gere um convite novo` : `Escreva: fica na fila até ${primeiroNome(c.nome)} abrir o convite`;
  }

  private atualizarPlaceholder() {
    const c = this.contato;
    if (c && this.texto) this.texto.placeholder = this.placeholder(c);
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
    const chave = `${cat}`;
    if (this.rapidas.dataset['cat'] === chave) return;
    this.rapidas.dataset['cat'] = chave;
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
        this.ferramenta = null;
        this.renderFerramenta();
        void this.enviar({ tipo: 'produto', produtoId: p.id, titulo: p.nome, texto: textoProduto({ nome: p.nome, pix: p.preco.pix }, 'eu', linkProduto(p)) });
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
    const valor = h('input', { id: 'ct-valor', class: 'control num', inputmode: 'decimal', autocomplete: 'off', placeholder: formatBRL(Math.round(escolhida.preco.pix * 0.85)), 'aria-describedby': 'ct-valor-av ct-valor-dica' });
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
      h('div', { class: 'field' }, h('label', { class: 'field__label', for: 'ct-valor' }, 'Quanto você oferece (PIX)?'), valor),
      avaliacao,
      h('p', { class: 'field__hint', id: 'ct-valor-dica' }, c ? `${primeiroNome(c.nome)} recebe botões para aceitar, recusar ou fazer contraproposta.` : ''),
      h(
        'div',
        { class: 'ct-novo__acoes' },
        h('button', { type: 'submit', class: 'btn btn--primario btn--sm' }, h('span', { class: 'btn__label' }, 'Enviar proposta')),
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
      this.ferramenta = null;
      this.renderFerramenta();
      void this.enviar({ tipo: 'proposta', produtoId: escolhida.id, titulo: escolhida.nome, valor: v, texto: textoProposta({ nome: escolhida.nome, pix: escolhida.preco.pix }, v, 'eu') });
      this.texto?.focus();
    });
    area.replaceChildren(...(atalhos ? [atalhos] : []), form);
  }

  // ---- ações -----------------------------------------------------------------------------------

  private async enviar(dados: Pick<Mensagem, 'tipo' | 'texto'> & Partial<Mensagem>): Promise<boolean> {
    const c = this.contato;
    if (!c) return false;
    const erro = this.paneConversa.querySelector<HTMLElement>('.ct-erro-envio');
    if (erro) erro.hidden = true;
    const ok = await this.acao('mensagem', { contatoId: c.id, ...dados });
    if (ok) {
      this.marcarVisto(c.id);
      this.renderLog();
      this.renderRapidas();
      this.renderPainel();
      this.renderLista();
    }
    return ok;
  }

  private async enviarTexto() {
    const t = this.texto?.value.trim();
    if (!t || !this.texto || this.ocupado) {
      this.texto?.focus();
      return;
    }
    const campo = this.texto;
    campo.value = '';
    if (!(await this.enviar({ tipo: 'texto', texto: t }))) campo.value = t;
    campo.focus();
  }

  private async anexarLista(titulo: string, ids: string[], vazio: string) {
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
    await this.enviar({ tipo: 'lista', titulo, itens: pecas.map((p) => p.id), texto: textoLista(titulo, pecas.map((p) => ({ nome: p.nome, pix: p.preco.pix }))) });
  }

  private anexarCarrinho() {
    return this.anexarLista('Carrinho', carregarCarrinho().map((i) => i.id), 'Seu carrinho está vazio: adicione peças pela loja ou anexe uma peça.');
  }

  private anexarMonte() {
    let ids: string[] = [];
    try {
      ids = Object.values(lerEscolhas(localStorage.getItem(CHAVE_MONTE)).pecas).filter((x): x is string => typeof x === 'string');
    } catch {
      ids = [];
    }
    return this.anexarLista('Monte seu PC', ids, 'Nenhuma montagem salva: escolha as peças no Monte seu PC primeiro.');
  }

  private async apagar(c: Contato, m: Mensagem) {
    if (await this.acao('apagar', { contatoId: c.id, mensagemId: m.id })) {
      this.renderLog();
      this.renderPainel();
      this.renderLista();
      this.avisar('Mensagem apagada.');
      this.texto?.focus();
    }
  }

  private async remover(c: Contato) {
    if (!(await this.acao('remover', { contatoId: c.id }))) return;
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
          h('li', {}, h('b', {}, 'Número confirmado. '), 'O contato confirma o próprio número no Telegram; se não bater com o cadastrado, o painel avisa.'),
          h('li', {}, h('b', {}, 'Alerta de golpe. '), 'Sinal adiantado, conta de outra pessoa, pressa e "sem nota" acendem o alerta.'),
          h('li', {}, h('b', {}, 'Compatibilidade. '), 'Peças anexadas na conversa são checadas entre si: soquete, memória, fonte e gabinete.'),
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
              n.acordo ? h('p', { class: 'ct-neg__linha ct-neg__acordo num' }, h('span', {}, 'Acordo fechado'), h('b', {}, formatBRL(n.acordo.valor))) : null,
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
    const alertas: Alerta[] = alertasDoContato(c, conversa);
    for (const { n, p } of pecas) {
      if (n.ultimaProposta?.autor === 'contato' && avaliarProposta(n.ultimaProposta.valor, p.preco.pix).faixa === 'suspeito') {
        alertas.splice(c.verificado === 'nao' ? 1 : 0, 0, { id: `barato-${p.id}`, nivel: 'alto', titulo: 'Preço bom demais', dica: `${p.nome} por ${formatBRL(n.ultimaProposta.valor)} está muito abaixo do preço de uma nova. Desconfie.` });
      }
    }
    const secAlertas = h('section', { class: 'ct-sec', 'aria-labelledby': 'ct-sec-alertas' }, h('h3', { id: 'ct-sec-alertas', class: 'ct-sec__t caption' }, `Alertas${alertas.length ? ` (${alertas.length})` : ''}`));
    secAlertas.append(
      alertas.length
        ? h('ul', { class: 'ct-alertas', role: 'list' }, ...alertas.map((a) => h('li', { class: `ct-alerta ct-alerta--${a.nivel}` }, svg(ICO.alerta), h('div', {}, h('b', {}, a.titulo), h('p', {}, a.dica)))))
        : h('p', { class: 'ct-sec__vazio' }, 'Nada suspeito nas respostas até agora.'),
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
          input.addEventListener('change', async () => {
            input.disabled = true;
            await this.acao('checklist', { contatoId: c.id, item: item.id, marcado: input.checked });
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
