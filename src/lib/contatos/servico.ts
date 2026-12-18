// Serviço do Contatos (roda na função da Vercel): contas, contatos, mensagens e a ponte com o bot do Telegram.
// Não depende de Redis nem de rede direto: recebe um Armazem (Redis em produção, memória no teste) e um Telegram.
//
// Fluxo: você cria a conta (nome) → adiciona o contato (nome + telefone) → o site mostra o convite
// t.me/<bot>?start=<código> → o contato abre e vira "conectado" → suas mensagens chegam a ele pelo bot e o que ele
// responde (texto, foto, vídeo, botões da proposta) volta para a conversa no site. Mensagens escritas antes de ele
// conectar ficam na fila e saem na hora em que ele abrir o convite.
import { formatBRL } from '../catalog/preco.ts';
import { CATEGORIAS } from '../catalog/types.ts';
import type { Categoria } from '../catalog/types.ts';
import {
  CHECKLIST_COMPRA,
  lerValor,
  textoProposta,
  textoResposta,
} from './negociacao.ts';
import {
  CONTATOS_MAX,
  ehPapel,
  lerContato,
  lerMensagem,
  MENSAGENS_MAX,
  NOME_CONTA_MAX,
  NOME_MAX,
  TEXTO_MAX,
} from './estado.ts';
import type { Contato, Estado, Mensagem, Papel, TipoMensagem } from './estado.ts';
import { formatarTelefone, mesmoTelefone, normalizarTelefone } from './telefone.ts';
import { ErroTelegram, escaparHtml } from './telegram.ts';
import type { Telegram, TgMensagem, TgUpdate, TgUsuario } from './telegram.ts';

/** Subconjunto de comandos do Redis que o serviço usa (Upstash em produção, Map no teste). */
export interface Armazem {
  get(k: string): Promise<string | null>;
  set(k: string, v: string, exSeg?: number): Promise<void>;
  del(...k: string[]): Promise<void>;
  /** Incrementa; quando o valor vira 1 e há `exSeg`, define a expiração. */
  incr(k: string, exSeg?: number): Promise<number>;
  hget(k: string, campo: string): Promise<string | null>;
  hset(k: string, campo: string, v: string): Promise<void>;
  hdel(k: string, ...campos: string[]): Promise<void>;
  hgetall(k: string): Promise<Record<string, string>>;
  hlen(k: string): Promise<number>;
}

/** Erro com status HTTP e frase pt-BR para a interface. */
export class ErroServico extends Error {
  status: number;
  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
    this.name = 'ErroServico';
  }
}

/** Campos que só o servidor conhece (somem no estado que vai ao navegador). */
type ContatoS = Contato & { chatId?: number };
type MensagemS = Mensagem & { tgMsgId?: number; midia?: string };

export interface EntradaContato {
  nome: unknown;
  telefone: unknown;
  papel?: unknown;
  interesses?: unknown;
}

export interface EntradaMensagem {
  tipo: unknown;
  texto: unknown;
  produtoId?: unknown;
  valor?: unknown;
  itens?: unknown;
  titulo?: unknown;
}

export const LIMITE_ENVIOS_MIN = 20;
export const LIMITE_CONTAS_HORA = 5;
const TTL_ROTA_MSG = 60 * 86_400;
const TTL_ESPERA = 86_400;

// ---- chaves -----------------------------------------------------------------------------------
const K = {
  token: (hash: string) => `ct:tok:${hash}`,
  conta: (ws: string) => `ct:ws:${ws}`,
  contatos: (ws: string) => `ct:ws:${ws}:c`,
  msgs: (ws: string, cid: string) => `ct:ws:${ws}:m:${cid}`,
  checklist: (ws: string) => `ct:ws:${ws}:ck`,
  versao: (ws: string) => `ct:ws:${ws}:v`,
  convite: (codigo: string) => `ct:conv:${codigo}`,
  chat: (chatId: number) => `ct:chat:${chatId}`,
  rotaMsg: (chatId: number, msgId: number) => `ct:tgm:${chatId}:${msgId}`,
  espera: (chatId: number) => `ct:espera:${chatId}`,
  limiteEnvio: (ws: string, min: number) => `ct:rl:${ws}:${min}`,
  limiteConta: (ip: string, hora: number) => `ct:rlip:${ip}:${hora}`,
};
const rota = (ws: string, cid: string) => `${ws}|${cid}`;
const lerRota = (r: string): [string, string] | null => {
  const [ws, cid] = r.split('|');
  return ws && cid ? [ws, cid] : null;
};

// ---- utilitários ------------------------------------------------------------------------------
function aleatorio(bytes: number): string {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256(t: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const nomeTg = (u: TgUsuario | undefined) => (u ? [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, NOME_MAX) : '');
const ehCategoria = (x: unknown): x is Categoria => typeof x === 'string' && (CATEGORIAS as readonly string[]).includes(x);
const texto = (x: unknown, max: number): string => (typeof x === 'string' ? x.trim().slice(0, max) : '');

export interface OpcoesServico {
  agora?: () => Date;
}

export class Servico {
  private agora: () => Date;
  private db: Armazem;
  private tg: Telegram;

  constructor(db: Armazem, tg: Telegram, opcoes: OpcoesServico = {}) {
    this.db = db;
    this.tg = tg;
    this.agora = opcoes.agora ?? (() => new Date());
  }

  private iso() {
    return this.agora().toISOString();
  }

  // ---- conta ----------------------------------------------------------------------------------

  async criarConta(nomeBruto: unknown, ip: string): Promise<{ token: string; ws: string }> {
    const nome = texto(nomeBruto, NOME_CONTA_MAX);
    if (!nome) throw new ErroServico(400, 'Informe como você quer aparecer para os contatos.');
    const hora = Math.floor(this.agora().getTime() / 3_600_000);
    if ((await this.db.incr(K.limiteConta(ip, hora), 7200)) > LIMITE_CONTAS_HORA) {
      throw new ErroServico(429, 'Muitas contas criadas daqui agora. Tente de novo em uma hora.');
    }
    const ws = aleatorio(12);
    const token = aleatorio(32);
    await this.db.hset(K.conta(ws), 'nome', nome);
    await this.db.hset(K.conta(ws), 'criadoEm', this.iso());
    await this.db.set(K.token(await sha256(token)), ws);
    await this.mexeu(ws);
    return { token, ws };
  }

  /** Token da conta (Authorization: Bearer) → id da conta, ou null. */
  async autenticar(token: string | null): Promise<string | null> {
    if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;
    return this.db.get(K.token(await sha256(token)));
  }

  async renomear(ws: string, nomeBruto: unknown): Promise<void> {
    const nome = texto(nomeBruto, NOME_CONTA_MAX);
    if (!nome) throw new ErroServico(400, 'Informe um nome.');
    await this.db.hset(K.conta(ws), 'nome', nome);
    await this.mexeu(ws);
  }

  async versao(ws: string): Promise<number> {
    return Number((await this.db.get(K.versao(ws))) ?? 0);
  }

  private async mexeu(ws: string) {
    await this.db.incr(K.versao(ws));
  }

  /** Tudo da conta, já sem os campos internos (chatId, ids do Telegram). */
  async estado(ws: string): Promise<Estado> {
    const conta = await this.db.hgetall(K.conta(ws));
    const brutos = await this.db.hgetall(K.contatos(ws));
    const contatos: Contato[] = [];
    const mensagens: Mensagem[] = [];
    for (const raw of Object.values(brutos)) {
      const c = lerContato(JSON.parse(raw) as Record<string, unknown>);
      if (!c) continue;
      contatos.push(c);
      for (const m of Object.values(await this.db.hgetall(K.msgs(ws, c.id)))) {
        const lida = lerMensagem(JSON.parse(m) as Record<string, unknown>);
        if (lida) mensagens.push(lida);
      }
    }
    const checklist: Record<string, string[]> = {};
    for (const [cid, v] of Object.entries(await this.db.hgetall(K.checklist(ws)))) {
      if (brutos[cid]) checklist[cid] = JSON.parse(v) as string[];
    }
    mensagens.sort((a, b) => a.em.localeCompare(b.em));
    return { v: 2, conta: conta['nome'] ? { nome: conta['nome'] } : null, contatos, mensagens, checklist, versao: await this.versao(ws) };
  }

  async usuarioBot(): Promise<string> {
    return this.tg.usuarioBot();
  }

  // ---- contatos -------------------------------------------------------------------------------

  private async contato(ws: string, cid: unknown): Promise<ContatoS> {
    if (typeof cid !== 'string' || !cid) throw new ErroServico(400, 'Contato não informado.');
    const raw = await this.db.hget(K.contatos(ws), cid);
    if (!raw) throw new ErroServico(404, 'Contato não encontrado.');
    return JSON.parse(raw) as ContatoS;
  }

  private async salvarContato(ws: string, c: ContatoS) {
    await this.db.hset(K.contatos(ws), c.id, JSON.stringify(c));
  }

  async adicionarContato(ws: string, e: EntradaContato): Promise<Contato> {
    const nome = texto(e.nome, NOME_MAX);
    const telefone = typeof e.telefone === 'string' ? normalizarTelefone(e.telefone) : null;
    if (!nome) throw new ErroServico(400, 'Informe o nome do contato.');
    if (!telefone) throw new ErroServico(400, 'Número inválido. Use DDD + número, ex.: (11) 98765-4321.');
    const todos = Object.values(await this.db.hgetall(K.contatos(ws))).map((r) => JSON.parse(r) as ContatoS);
    if (todos.length >= CONTATOS_MAX) throw new ErroServico(400, `Limite de ${CONTATOS_MAX} contatos. Remova um para adicionar outro.`);
    const dono = todos.find((c) => c.telefone === telefone);
    if (dono) throw new ErroServico(409, `Este número já é de ${dono.nome}.`);
    const papel: Papel = ehPapel(e.papel) ? e.papel : 'vendedor';
    const interesses = Array.isArray(e.interesses) ? [...new Set(e.interesses.filter(ehCategoria))] : [];
    const c: ContatoS = {
      id: aleatorio(9),
      nome,
      telefone,
      papel,
      interesses,
      criadoEm: this.iso(),
      convite: aleatorio(12),
      status: 'convidado',
      verificado: null,
    };
    await this.salvarContato(ws, c);
    await this.db.set(K.convite(c.convite!), rota(ws, c.id));
    await this.mexeu(ws);
    return c;
  }

  /** Gera um convite novo (o antigo deixa de valer). Serve para quem saiu ou perdeu o link. */
  async novoConvite(ws: string, cid: unknown): Promise<void> {
    const c = await this.contato(ws, cid);
    if (c.convite) await this.db.del(K.convite(c.convite));
    c.convite = aleatorio(12);
    await this.salvarContato(ws, c);
    await this.db.set(K.convite(c.convite), rota(ws, c.id));
    await this.mexeu(ws);
  }

  async removerContato(ws: string, cid: unknown): Promise<void> {
    const c = await this.contato(ws, cid);
    if (c.convite) await this.db.del(K.convite(c.convite));
    if (c.chatId !== undefined) await this.db.hdel(K.chat(c.chatId), rota(ws, c.id));
    await this.db.del(K.msgs(ws, c.id));
    await this.db.hdel(K.checklist(ws), c.id);
    await this.db.hdel(K.contatos(ws), c.id);
    await this.mexeu(ws);
  }

  async marcarChecklist(ws: string, cid: unknown, item: unknown, marcado: unknown): Promise<void> {
    const c = await this.contato(ws, cid);
    if (typeof item !== 'string' || !CHECKLIST_COMPRA.some((i) => i.id === item)) throw new ErroServico(400, 'Item do checklist inválido.');
    const atual = new Set<string>(JSON.parse((await this.db.hget(K.checklist(ws), c.id)) ?? '[]') as string[]);
    if (marcado === true) atual.add(item);
    else atual.delete(item);
    await this.db.hset(K.checklist(ws), c.id, JSON.stringify([...atual]));
    await this.mexeu(ws);
  }

  // ---- mensagens ------------------------------------------------------------------------------

  private async salvarMensagem(ws: string, m: MensagemS) {
    await this.db.hset(K.msgs(ws, m.contatoId), m.id, JSON.stringify(m));
    if ((await this.db.hlen(K.msgs(ws, m.contatoId))) > MENSAGENS_MAX) {
      const todas = Object.values(await this.db.hgetall(K.msgs(ws, m.contatoId))).map((r) => JSON.parse(r) as MensagemS);
      todas.sort((a, b) => a.em.localeCompare(b.em));
      await this.db.hdel(K.msgs(ws, m.contatoId), ...todas.slice(0, todas.length - MENSAGENS_MAX).map((x) => x.id));
    }
  }

  private async mensagem(ws: string, cid: string, mid: unknown): Promise<MensagemS> {
    if (typeof mid !== 'string' || !mid) throw new ErroServico(400, 'Mensagem não informada.');
    const raw = await this.db.hget(K.msgs(ws, cid), mid);
    if (!raw) throw new ErroServico(404, 'Mensagem não encontrada.');
    return JSON.parse(raw) as MensagemS;
  }

  private validarEntrada(e: EntradaMensagem): Pick<Mensagem, 'tipo' | 'texto'> & Partial<Mensagem> {
    const tipos: TipoMensagem[] = ['texto', 'produto', 'proposta', 'lista'];
    const tipo = e.tipo as TipoMensagem;
    if (!tipos.includes(tipo)) throw new ErroServico(400, 'Tipo de mensagem inválido.');
    const t = texto(e.texto, TEXTO_MAX);
    if (!t) throw new ErroServico(400, 'Mensagem vazia.');
    const out: Pick<Mensagem, 'tipo' | 'texto'> & Partial<Mensagem> = { tipo, texto: t };
    const titulo = texto(e.titulo, 120);
    if (titulo) out.titulo = titulo;
    if (tipo === 'produto' || tipo === 'proposta') {
      const pid = texto(e.produtoId, 120);
      if (!pid) throw new ErroServico(400, 'Peça não informada.');
      out.produtoId = pid;
    }
    if (tipo === 'proposta') {
      const v = typeof e.valor === 'number' && Number.isFinite(e.valor) && e.valor > 0 && e.valor < 1_000_000 ? Math.round(e.valor * 100) / 100 : null;
      if (v === null) throw new ErroServico(400, 'Valor da proposta inválido.');
      out.valor = v;
    }
    if (tipo === 'lista') {
      const itens = Array.isArray(e.itens) ? e.itens.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 120).slice(0, 30) : [];
      if (!itens.length) throw new ErroServico(400, 'Lista sem peças.');
      out.itens = itens;
    }
    return out;
  }

  async enviar(ws: string, cid: unknown, e: EntradaMensagem): Promise<Mensagem> {
    const c = await this.contato(ws, cid);
    const dados = this.validarEntrada(e);
    const minuto = Math.floor(this.agora().getTime() / 60_000);
    if ((await this.db.incr(K.limiteEnvio(ws, minuto), 120)) > LIMITE_ENVIOS_MIN) {
      throw new ErroServico(429, 'Muitas mensagens em seguida. Espere um minuto.');
    }
    const m: MensagemS = { ...dados, id: aleatorio(12), contatoId: c.id, autor: 'eu', em: this.iso(), entrega: 'fila' };
    if (c.status === 'conectado' && c.chatId !== undefined) await this.entregar(ws, c, m);
    else if (c.status === 'saiu') m.entrega = 'falhou';
    await this.salvarMensagem(ws, m);
    await this.mexeu(ws);
    return m;
  }

  async reenviar(ws: string, cid: unknown, mid: unknown): Promise<void> {
    const c = await this.contato(ws, cid);
    const m = await this.mensagem(ws, c.id, mid);
    if (m.autor !== 'eu' || m.entrega === 'enviada') return;
    if (c.status !== 'conectado' || c.chatId === undefined) {
      throw new ErroServico(409, c.status === 'saiu' ? `${c.nome} saiu da conversa. Gere um convite novo.` : `${c.nome} ainda não abriu o convite.`);
    }
    await this.entregar(ws, c, m);
    await this.salvarMensagem(ws, m);
    await this.mexeu(ws);
  }

  async apagarMensagem(ws: string, cid: unknown, mid: unknown): Promise<void> {
    const c = await this.contato(ws, cid);
    const m = await this.mensagem(ws, c.id, mid);
    // sua mensagem também some do Telegram do contato (o bot só apaga as dele, até 48 h)
    if (m.autor === 'eu' && m.tgMsgId !== undefined && c.chatId !== undefined) {
      await this.tg.chamar('deleteMessage', { chat_id: c.chatId, message_id: m.tgMsgId }).catch(() => undefined);
    }
    await this.db.hdel(K.msgs(ws, c.id), m.id);
    await this.mexeu(ws);
  }

  /** Foto ou vídeo que o contato mandou (o navegador baixa por aqui, com a chave da conta). */
  async midia(ws: string, cid: unknown, mid: unknown) {
    const c = await this.contato(ws, cid);
    const m = await this.mensagem(ws, c.id, mid);
    if (!m.midia) throw new ErroServico(404, 'Mensagem sem foto ou vídeo.');
    return this.tg.arquivo(m.midia);
  }

  /** Manda a mensagem ao contato pelo bot. Muda `m` (entrega, tgMsgId); quem chama salva. */
  private async entregar(ws: string, c: ContatoS, m: MensagemS): Promise<void> {
    if (c.chatId === undefined) return;
    const conta = await this.db.hget(K.conta(ws), 'nome');
    const html = `<b>${escaparHtml(conta ?? 'Contato')}</b> <i>· via TechStore</i>\n${escaparHtml(m.texto)}`;
    const params: Record<string, unknown> = { chat_id: c.chatId, text: html, parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
    if (m.tipo === 'proposta' && m.autor === 'eu') {
      params['reply_markup'] = {
        inline_keyboard: [
          [
            { text: '✅ Aceitar', callback_data: `a:${m.id}` },
            { text: '❌ Recusar', callback_data: `r:${m.id}` },
          ],
          [{ text: '💬 Fazer contraproposta', callback_data: `c:${m.id}` }],
        ],
      };
    }
    try {
      const r = await this.tg.chamar<{ message_id: number }>('sendMessage', params);
      m.entrega = 'enviada';
      m.tgMsgId = r.message_id;
      await this.db.set(K.rotaMsg(c.chatId, r.message_id), `${rota(ws, c.id)}|${m.id}`, TTL_ROTA_MSG);
      await this.db.hset(K.chat(c.chatId), rota(ws, c.id), this.iso());
    } catch (erro) {
      m.entrega = 'falhou';
      if (erro instanceof ErroTelegram && erro.codigo === 403) await this.marcarSaiu(ws, c, 'bloqueou o bot');
    }
  }

  private async sistema(ws: string, cid: string, textoMsg: string) {
    await this.salvarMensagem(ws, { id: aleatorio(12), contatoId: cid, autor: 'contato', tipo: 'sistema', texto: textoMsg, em: this.iso() });
  }

  private async marcarSaiu(ws: string, c: ContatoS, motivo: string) {
    if (c.status === 'saiu') return;
    c.status = 'saiu';
    if (c.chatId !== undefined) await this.db.hdel(K.chat(c.chatId), rota(ws, c.id));
    await this.salvarContato(ws, c);
    await this.sistema(ws, c.id, `${c.nome} saiu da conversa no Telegram (${motivo}).`);
    await this.mexeu(ws);
  }

  // ---- webhook do Telegram --------------------------------------------------------------------

  async atualizacao(u: TgUpdate): Promise<void> {
    if (u.callback_query) return this.botao(u.callback_query);
    if (u.my_chat_member) {
      if (u.my_chat_member.new_chat_member.status === 'kicked') await this.sairDeTudo(u.my_chat_member.chat.id, 'bloqueou o bot');
      return;
    }
    const msg = u.message;
    if (!msg || msg.chat.type !== 'private') return;
    const chat = msg.chat.id;
    const t = msg.text?.trim() ?? '';

    if (t.startsWith('/start')) return this.comecar(msg, t.slice(6).trim());
    if (t === '/sair') {
      await this.sairDeTudo(chat, 'usou /sair');
      await this.responder(chat, 'Pronto: você não recebe mais mensagens por aqui. Para voltar, abra um convite novo.', { remove_keyboard: true });
      return;
    }
    if (msg.contact) return this.confirmarNumero(msg);

    const espera = await this.db.get(K.espera(chat));
    if (espera && t) return this.contraproposta(chat, t, JSON.parse(espera) as { ws: string; cid: string; produtoId: string; titulo: string });

    const destino = await this.destino(msg);
    if (!destino) {
      await this.responder(chat, 'Você ainda não está em nenhuma conversa. Abra o convite que recebeu para começar.');
      return;
    }
    const [ws, c] = destino;
    const base = { id: aleatorio(12), contatoId: c.id, autor: 'contato' as const, em: this.iso() };
    let m: MensagemS | null = null;
    if (msg.photo?.length) {
      const maior = msg.photo.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a));
      m = { ...base, tipo: 'foto', texto: texto(msg.caption, TEXTO_MAX) || 'Foto', midia: maior.file_id };
    } else if (msg.video) {
      m = { ...base, tipo: 'video', texto: texto(msg.caption, TEXTO_MAX) || 'Vídeo', midia: msg.video.file_id };
    } else if (t && !t.startsWith('/')) {
      m = { ...base, tipo: 'texto', texto: t.slice(0, TEXTO_MAX) };
    }
    if (!m) {
      await this.responder(chat, 'Por enquanto, só texto, fotos e vídeos chegam para a outra pessoa.');
      return;
    }
    await this.salvarMensagem(ws, m);
    await this.db.hset(K.chat(chat), rota(ws, c.id), this.iso());
    await this.mexeu(ws);
  }

  private async responder(chat: number, textoMsg: string, teclado?: Record<string, unknown>) {
    await this.tg.chamar('sendMessage', { chat_id: chat, text: textoMsg, ...(teclado ? { reply_markup: teclado } : {}) }).catch(() => undefined);
  }

  /** Para quem vai a mensagem do contato: resposta a uma mensagem específica; senão, a conversa mais recente. */
  private async destino(msg: TgMensagem): Promise<[string, ContatoS] | null> {
    const chat = msg.chat.id;
    if (msg.reply_to_message) {
      const r = await this.db.get(K.rotaMsg(chat, msg.reply_to_message.message_id));
      const par = r ? lerRota(r) : null;
      if (par) {
        const c = await this.contatoOuNada(par[0], par[1]);
        if (c && c.status === 'conectado' && c.chatId === chat) return [par[0], c];
      }
    }
    const rotas = Object.entries(await this.db.hgetall(K.chat(chat))).sort((a, b) => b[1].localeCompare(a[1]));
    for (const [r] of rotas) {
      const par = lerRota(r);
      const c = par ? await this.contatoOuNada(par[0], par[1]) : null;
      if (par && c && c.status === 'conectado' && c.chatId === chat) return [par[0], c];
    }
    return null;
  }

  private async contatoOuNada(ws: string, cid: string): Promise<ContatoS | null> {
    const raw = await this.db.hget(K.contatos(ws), cid);
    return raw ? (JSON.parse(raw) as ContatoS) : null;
  }

  private async comecar(msg: TgMensagem, codigo: string) {
    const chat = msg.chat.id;
    const r = /^[A-Za-z0-9_-]{8,64}$/.test(codigo) ? await this.db.get(K.convite(codigo)) : null;
    const par = r ? lerRota(r) : null;
    const c = par ? await this.contatoOuNada(par[0], par[1]) : null;
    if (!par || !c) {
      await this.responder(
        chat,
        codigo
          ? 'Este convite não vale mais. Peça um convite novo para quem te chamou.'
          : 'Este é o bot de conversas da TechStore. Para conversar com alguém, abra o convite que você recebeu.',
      );
      return;
    }
    const [ws] = par;
    const conta = (await this.db.hget(K.conta(ws), 'nome')) ?? 'Um contato';
    // convite é de uso único: depois de aberto, ninguém mais entra por ele
    await this.db.del(K.convite(codigo));
    c.convite = null;
    c.status = 'conectado';
    c.chatId = chat;
    c.tgNome = nomeTg(msg.from) || c.nome;
    await this.salvarContato(ws, c);
    await this.db.hset(K.chat(chat), rota(ws, c.id), this.iso());
    await this.sistema(ws, c.id, `${c.nome} entrou pelo convite e conversa pelo Telegram como “${c.tgNome}”.`);

    await this.responder(
      chat,
      [
        `Olá, ${msg.from?.first_name ?? ''}! ${conta} quer conversar com você sobre peças de PC pela TechStore.`.replace(' !', '!'),
        'As mensagens chegam aqui, e o que você responder (texto, fotos ou vídeos) vai direto para a conversa.',
        'Para confirmar que este é o seu número, toque em “Confirmar meu número”.',
        'Para parar de receber mensagens, envie /sair.',
      ].join('\n\n'),
      { keyboard: [[{ text: '📱 Confirmar meu número', request_contact: true }]], resize_keyboard: true, one_time_keyboard: true },
    );

    // o que você escreveu antes de ele entrar sai agora, na ordem
    const fila = Object.values(await this.db.hgetall(K.msgs(ws, c.id)))
      .map((x) => JSON.parse(x) as MensagemS)
      .filter((m) => m.autor === 'eu' && m.entrega !== 'enviada')
      .sort((a, b) => a.em.localeCompare(b.em));
    for (const m of fila) {
      await this.entregar(ws, c, m);
      await this.salvarMensagem(ws, m);
    }
    await this.mexeu(ws);
  }

  private async confirmarNumero(msg: TgMensagem) {
    const chat = msg.chat.id;
    const contato = msg.contact!;
    if (contato.user_id !== msg.from?.id) {
      await this.responder(chat, 'Use o botão “Confirmar meu número” para enviar o seu próprio número.');
      return;
    }
    const numero = contato.phone_number.replace(/\D+/g, '');
    let algum = false;
    for (const r of Object.keys(await this.db.hgetall(K.chat(chat)))) {
      const par = lerRota(r);
      const c = par ? await this.contatoOuNada(par[0], par[1]) : null;
      if (!par || !c || c.chatId !== chat) continue;
      algum = true;
      const bate = mesmoTelefone(c.telefone, numero);
      c.verificado = bate ? 'sim' : 'nao';
      if (bate) delete c.telefoneTg;
      else c.telefoneTg = numero;
      await this.salvarContato(par[0], c);
      await this.sistema(
        par[0],
        c.id,
        bate
          ? `Número confirmado no Telegram: ${formatarTelefone(c.telefone)}.`
          : `Atenção: o número confirmado no Telegram (${formatarTelefone(numero)}) não é o cadastrado (${formatarTelefone(c.telefone)}).`,
      );
      await this.mexeu(par[0]);
    }
    await this.responder(chat, algum ? 'Obrigado! Número enviado.' : 'Abra um convite antes de confirmar o número.', { remove_keyboard: true });
  }

  private async sairDeTudo(chat: number, motivo: string) {
    for (const r of Object.keys(await this.db.hgetall(K.chat(chat)))) {
      const par = lerRota(r);
      const c = par ? await this.contatoOuNada(par[0], par[1]) : null;
      if (par && c && c.chatId === chat) await this.marcarSaiu(par[0], c, motivo);
    }
    await this.db.del(K.chat(chat), K.espera(chat));
  }

  private async botao(q: NonNullable<TgUpdate['callback_query']>) {
    const responder = (t: string) => this.tg.chamar('answerCallbackQuery', { callback_query_id: q.id, text: t }).catch(() => undefined);
    const [acao, mid] = (q.data ?? '').split(':');
    const chat = q.message?.chat.id;
    const r = chat !== undefined && q.message ? await this.db.get(K.rotaMsg(chat, q.message.message_id)) : null;
    const partes = r?.split('|') ?? [];
    const [wsId, cid, alvo] = partes;
    if (!wsId || !cid || !alvo || alvo !== mid || chat === undefined) return void (await responder('Esta proposta não está mais disponível.'));
    const c = await this.contatoOuNada(wsId, cid);
    const raw = c ? await this.db.hget(K.msgs(wsId, cid), alvo) : null;
    if (!c || !raw || c.chatId !== chat) return void (await responder('Esta proposta não está mais disponível.'));
    const proposta = JSON.parse(raw) as MensagemS;
    if (proposta.tipo !== 'proposta' || proposta.valor === undefined) return void (await responder('Esta mensagem não é uma proposta.'));
    const nomePeca = proposta.titulo ?? 'peça';

    if (acao === 'c') {
      await this.db.set(K.espera(chat), JSON.stringify({ ws: wsId, cid, produtoId: proposta.produtoId, titulo: nomePeca }), TTL_ESPERA);
      await responder('Envie o valor.');
      await this.tg
        .chamar('sendMessage', {
          chat_id: chat,
          text: `Quanto você pede pela ${nomePeca}? Responda só com o valor no PIX, ex.: 1.800`,
          reply_markup: { force_reply: true, input_field_placeholder: 'ex.: 1.800' },
        })
        .catch(() => undefined);
      return;
    }
    if (acao !== 'a' && acao !== 'r') return void (await responder('Ação desconhecida.'));
    const ja = Object.values(await this.db.hgetall(K.msgs(wsId, cid))).some((x) => {
      const m = JSON.parse(x) as MensagemS;
      return m.tipo === 'resposta' && m.respostaA === proposta.id;
    });
    if (ja) return void (await responder('Você já respondeu esta proposta.'));
    const aceite = acao === 'a';
    await this.salvarMensagem(wsId, {
      id: aleatorio(12),
      contatoId: cid,
      autor: 'contato',
      tipo: 'resposta',
      texto: textoResposta(aceite, proposta.valor, nomePeca),
      em: this.iso(),
      respostaA: proposta.id,
      aceite,
    });
    await this.db.hset(K.chat(chat), rota(wsId, cid), this.iso());
    await this.mexeu(wsId);
    await this.tg.chamar('editMessageReplyMarkup', { chat_id: chat, message_id: q.message!.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => undefined);
    await responder(aceite ? 'Proposta aceita.' : 'Proposta recusada.');
    await this.responder(chat, aceite ? `Você aceitou ${formatBRL(proposta.valor)} pela ${nomePeca}.` : `Você recusou ${formatBRL(proposta.valor)} pela ${nomePeca}.`);
  }

  private async contraproposta(chat: number, t: string, e: { ws: string; cid: string; produtoId: string; titulo: string }) {
    const valor = lerValor(t);
    if (valor === null) {
      await this.responder(chat, 'Não entendi o valor. Envie só o número, ex.: 1.800');
      return;
    }
    const c = await this.contatoOuNada(e.ws, e.cid);
    await this.db.del(K.espera(chat));
    if (!c || c.chatId !== chat || c.status !== 'conectado') return;
    await this.salvarMensagem(e.ws, {
      id: aleatorio(12),
      contatoId: c.id,
      autor: 'contato',
      tipo: 'proposta',
      texto: textoProposta({ nome: e.titulo, pix: 0 }, valor, 'contato'),
      em: this.iso(),
      produtoId: e.produtoId,
      valor,
      titulo: e.titulo,
    });
    await this.db.hset(K.chat(chat), rota(e.ws, c.id), this.iso());
    await this.mexeu(e.ws);
    await this.responder(chat, `Contraproposta de ${formatBRL(valor)} enviada.`);
  }
}

