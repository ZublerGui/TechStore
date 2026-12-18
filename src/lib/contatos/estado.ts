// Estado do Contatos: conta, contatos, conversas e checklist de compra por contato. Funções puras, sem DOM.
// A fonte da verdade fica no servidor (api/contatos.ts + Redis); as mensagens chegam ao contato pelo bot do Telegram
// da TechStore e as respostas dele voltam pelo webhook (api/telegram.ts). O navegador guarda só uma cópia em cache
// (CHAVE_CACHE) e a chave de acesso da conta (CHAVE_CONTA).
import { CATEGORIAS } from '../catalog/types.ts';
import type { Categoria } from '../catalog/types.ts';

export const CHAVE_CACHE = 'techstore:contatos:v2';
export const CHAVE_CONTA = 'techstore:contatos:conta:v1';
/** Versão antiga (só no navegador, com WhatsApp): apagada na primeira visita. */
export const CHAVE_ANTIGA = 'techstore:contatos:v1';
export const NOME_MAX = 60;
export const NOME_CONTA_MAX = 40;
export const TEXTO_MAX = 2000;
export const CONTATOS_MAX = 40;
export const MENSAGENS_MAX = 400;

export type Papel = 'vendedor' | 'loja' | 'tecnico' | 'amigo';
export const PAPEIS: readonly Papel[] = ['vendedor', 'loja', 'tecnico', 'amigo'];
export const ROTULO_PAPEL: Record<Papel, string> = {
  vendedor: 'Vendedor',
  loja: 'Loja',
  tecnico: 'Técnico',
  amigo: 'Amigo',
};

/** convidado: ainda não abriu o convite · conectado: conversa pelo Telegram · saiu: bloqueou o bot ou usou /sair. */
export type StatusContato = 'convidado' | 'conectado' | 'saiu';
/** O número que o contato confirmou no Telegram bate com o cadastrado? null = ainda não confirmou. */
export type Verificacao = 'sim' | 'nao' | null;

export interface Contato {
  id: string;
  nome: string;
  /** Só dígitos, com o código do país (ver telefone.ts). */
  telefone: string;
  papel: Papel;
  /** Categorias que o contato vende ou que você quer comprar dele. */
  interesses: Categoria[];
  /** ISO 8601. */
  criadoEm: string;
  /** Código do convite (link t.me/<bot>?start=<convite>); some depois de usado. */
  convite: string | null;
  status: StatusContato;
  verificado: Verificacao;
  /** Nome do contato no Telegram (o que ele mesmo usa). */
  tgNome?: string;
  /** Número que ele confirmou no Telegram, quando diferente do cadastrado. */
  telefoneTg?: string;
}

export type Autor = 'eu' | 'contato';
export type TipoMensagem = 'texto' | 'produto' | 'proposta' | 'lista' | 'resposta' | 'foto' | 'video' | 'sistema';
export const TIPOS: readonly TipoMensagem[] = ['texto', 'produto', 'proposta', 'lista', 'resposta', 'foto', 'video', 'sistema'];
/** Só para mensagens suas: fila = contato ainda não conectado (sai quando ele abrir o convite). */
export type Entrega = 'fila' | 'enviada' | 'falhou';

export interface Mensagem {
  id: string;
  contatoId: string;
  autor: Autor;
  tipo: TipoMensagem;
  /** Texto exibido no site e enviado ao Telegram. */
  texto: string;
  /** ISO 8601. */
  em: string;
  entrega?: Entrega;
  /** `produto` e `proposta`: a peça. */
  produtoId?: string;
  /** `proposta`: valor no PIX, em reais. */
  valor?: number;
  /** `lista` (carrinho ou Monte seu PC): ids das peças. */
  itens?: string[];
  /** `lista`: "Carrinho" ou "Monte seu PC". */
  titulo?: string;
  /** `resposta`: id da proposta respondida e se foi aceita. */
  respostaA?: string;
  aceite?: boolean;
}

export interface Conta {
  /** Como você aparece para os contatos no Telegram. */
  nome: string;
}

export interface Estado {
  v: 2;
  conta: Conta | null;
  contatos: Contato[];
  mensagens: Mensagem[];
  /** contatoId → ids dos itens do checklist marcados. */
  checklist: Record<string, string[]>;
  /** Cresce a cada mudança no servidor (o site só baixa tudo de novo quando muda). */
  versao: number;
}

export const estadoVazio = (): Estado => ({ v: 2, conta: null, contatos: [], mensagens: [], checklist: {}, versao: 0 });

const ehTexto = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const ehIso = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x));
const ehCategoria = (x: unknown): x is Categoria => typeof x === 'string' && (CATEGORIAS as readonly string[]).includes(x);
export const ehPapel = (x: unknown): x is Papel => typeof x === 'string' && (PAPEIS as readonly string[]).includes(x);
const STATUS: readonly StatusContato[] = ['convidado', 'conectado', 'saiu'];
const ENTREGAS: readonly Entrega[] = ['fila', 'enviada', 'falhou'];

export function lerContato(c: Record<string, unknown>): Contato | null {
  if (!ehTexto(c['id']) || !ehTexto(c['nome']) || typeof c['telefone'] !== 'string' || !/^\d{8,15}$/.test(c['telefone'])) return null;
  if (!ehPapel(c['papel']) || !ehIso(c['criadoEm'])) return null;
  const interesses = Array.isArray(c['interesses']) ? [...new Set(c['interesses'].filter(ehCategoria))] : [];
  const status = (STATUS as readonly unknown[]).includes(c['status']) ? (c['status'] as StatusContato) : 'convidado';
  const verificado: Verificacao = c['verificado'] === 'sim' || c['verificado'] === 'nao' ? c['verificado'] : null;
  const out: Contato = {
    id: c['id'],
    nome: c['nome'].slice(0, NOME_MAX),
    telefone: c['telefone'],
    papel: c['papel'],
    interesses,
    criadoEm: c['criadoEm'],
    convite: ehTexto(c['convite']) ? c['convite'] : null,
    status,
    verificado,
  };
  if (ehTexto(c['tgNome'])) out.tgNome = c['tgNome'].slice(0, NOME_MAX);
  if (typeof c['telefoneTg'] === 'string' && /^\d{6,15}$/.test(c['telefoneTg'])) out.telefoneTg = c['telefoneTg'];
  return out;
}

export function lerMensagem(m: Record<string, unknown>, contatos?: ReadonlySet<string>): Mensagem | null {
  if (!ehTexto(m['id']) || !ehTexto(m['contatoId'])) return null;
  if (contatos && !contatos.has(m['contatoId'])) return null;
  if (m['autor'] !== 'eu' && m['autor'] !== 'contato') return null;
  if (typeof m['tipo'] !== 'string' || !(TIPOS as readonly string[]).includes(m['tipo'])) return null;
  if (!ehTexto(m['texto']) || !ehIso(m['em'])) return null;
  const msg: Mensagem = { id: m['id'], contatoId: m['contatoId'], autor: m['autor'], tipo: m['tipo'] as TipoMensagem, texto: m['texto'].slice(0, TEXTO_MAX), em: m['em'] };
  if ((ENTREGAS as readonly unknown[]).includes(m['entrega'])) msg.entrega = m['entrega'] as Entrega;
  if (ehTexto(m['produtoId'])) msg.produtoId = m['produtoId'];
  if (typeof m['valor'] === 'number' && Number.isFinite(m['valor']) && m['valor'] > 0) msg.valor = m['valor'];
  if (Array.isArray(m['itens'])) msg.itens = m['itens'].filter(ehTexto);
  if (ehTexto(m['titulo'])) msg.titulo = m['titulo'];
  if (ehTexto(m['respostaA'])) msg.respostaA = m['respostaA'];
  if (typeof m['aceite'] === 'boolean') msg.aceite = m['aceite'];
  if ((msg.tipo === 'produto' || msg.tipo === 'proposta') && !msg.produtoId) return null;
  if (msg.tipo === 'proposta' && msg.valor === undefined) return null;
  if (msg.tipo === 'lista' && !msg.itens?.length) return null;
  if (msg.tipo === 'resposta' && (!msg.respostaA || msg.aceite === undefined)) return null;
  return msg;
}

/** Lê o estado (cache do navegador ou resposta do servidor). Versão diferente ou JSON inválido → vazio. */
export function lerEstado(raw: string | null | undefined): Estado {
  if (!raw) return estadoVazio();
  try {
    return lerEstadoObj(JSON.parse(raw));
  } catch {
    return estadoVazio();
  }
}

export function lerEstadoObj(o: unknown): Estado {
  if (!o || typeof o !== 'object' || (o as Record<string, unknown>)['v'] !== 2) return estadoVazio();
  const r = o as Record<string, unknown>;
  const contatos: Contato[] = [];
  const ids = new Set<string>();
  for (const c of Array.isArray(r['contatos']) ? r['contatos'] : []) {
    const lido = c && typeof c === 'object' ? lerContato(c as Record<string, unknown>) : null;
    if (lido && !ids.has(lido.id)) { ids.add(lido.id); contatos.push(lido); }
  }
  const mensagens: Mensagem[] = [];
  for (const m of Array.isArray(r['mensagens']) ? r['mensagens'] : []) {
    const lida = m && typeof m === 'object' ? lerMensagem(m as Record<string, unknown>, ids) : null;
    if (lida) mensagens.push(lida);
  }
  const checklist: Record<string, string[]> = {};
  const ck = r['checklist'];
  if (ck && typeof ck === 'object') {
    for (const [k, v] of Object.entries(ck as Record<string, unknown>)) {
      if (ids.has(k) && Array.isArray(v)) checklist[k] = [...new Set(v.filter(ehTexto))];
    }
  }
  const conta = r['conta'] && typeof r['conta'] === 'object' && ehTexto((r['conta'] as Record<string, unknown>)['nome'])
    ? { nome: String((r['conta'] as Record<string, unknown>)['nome']).slice(0, NOME_CONTA_MAX) }
    : null;
  const versao = typeof r['versao'] === 'number' && Number.isFinite(r['versao']) ? r['versao'] : 0;
  return { v: 2, conta, contatos, mensagens, checklist, versao };
}

export const serializarEstado = (e: Estado): string => JSON.stringify(e);

/** Mesmo telefone já cadastrado? (evita contato duplicado) */
export const contatoPorTelefone = (e: Pick<Estado, 'contatos'>, telefone: string): Contato | undefined => e.contatos.find((c) => c.telefone === telefone);

/** Conversa de um contato, em ordem cronológica. */
export function conversaDe(e: Pick<Estado, 'mensagens'>, contatoId: string): Mensagem[] {
  return e.mensagens.filter((m) => m.contatoId === contatoId).sort((a, b) => a.em.localeCompare(b.em));
}

export function ultimaMensagem(e: Pick<Estado, 'mensagens'>, contatoId: string): Mensagem | undefined {
  return conversaDe(e, contatoId).filter((m) => m.tipo !== 'sistema').at(-1);
}

/** Contatos com conversa mais recente primeiro; sem conversa, pela data de cadastro (mais novo primeiro). */
export function contatosOrdenados(e: Pick<Estado, 'contatos' | 'mensagens'>): Contato[] {
  const quando = (c: Contato) => ultimaMensagem(e, c.id)?.em ?? c.criadoEm;
  return [...e.contatos].sort((a, b) => quando(b).localeCompare(quando(a)));
}

/** Mensagens do contato que você ainda não viu (depois de `vistoEm`). */
export function naoLidas(e: Pick<Estado, 'mensagens'>, contatoId: string, vistoEm: string | undefined): number {
  return e.mensagens.filter((m) => m.contatoId === contatoId && m.autor === 'contato' && m.tipo !== 'sistema' && (!vistoEm || m.em > vistoEm)).length;
}
