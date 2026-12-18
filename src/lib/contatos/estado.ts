// Estado do Contatos: contatos, conversas e checklist de compra por contato. Funções puras, sem DOM.
// Fica só no navegador da pessoa (localStorage); nada vai para servidor. O envio de verdade é pelo WhatsApp (wa.me).
import { CATEGORIAS } from '../catalog/types.ts';
import type { Categoria } from '../catalog/types.ts';

export const CHAVE_CONTATOS = 'techstore:contatos:v1';
export const NOME_MAX = 60;
export const TEXTO_MAX = 2000;

export type Papel = 'vendedor' | 'loja' | 'tecnico' | 'amigo';
export const PAPEIS: readonly Papel[] = ['vendedor', 'loja', 'tecnico', 'amigo'];
export const ROTULO_PAPEL: Record<Papel, string> = {
  vendedor: 'Vendedor',
  loja: 'Loja',
  tecnico: 'Técnico',
  amigo: 'Amigo',
};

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
}

export type Autor = 'eu' | 'contato';
export type TipoMensagem = 'texto' | 'produto' | 'proposta' | 'lista';

export interface Mensagem {
  id: string;
  contatoId: string;
  autor: Autor;
  tipo: TipoMensagem;
  /** Texto exibido e enviado pelo WhatsApp. */
  texto: string;
  /** ISO 8601. */
  em: string;
  /** `produto` e `proposta`: a peça. */
  produtoId?: string;
  /** `proposta`: valor oferecido no PIX, em reais. */
  valor?: number;
  /** `lista` (carrinho ou Monte seu PC): ids das peças. */
  itens?: string[];
  /** `lista`: "Carrinho" ou "Monte seu PC". */
  titulo?: string;
}

export interface Estado {
  v: 1;
  contatos: Contato[];
  mensagens: Mensagem[];
  /** contatoId → ids dos itens do checklist marcados. */
  checklist: Record<string, string[]>;
}

export const estadoVazio = (): Estado => ({ v: 1, contatos: [], mensagens: [], checklist: {} });

const ehTexto = (x: unknown): x is string => typeof x === 'string' && x.length > 0;
const ehIso = (x: unknown): x is string => typeof x === 'string' && !Number.isNaN(Date.parse(x));
const ehCategoria = (x: unknown): x is Categoria => typeof x === 'string' && (CATEGORIAS as readonly string[]).includes(x);
const ehPapel = (x: unknown): x is Papel => typeof x === 'string' && (PAPEIS as readonly string[]).includes(x);
const TIPOS: readonly TipoMensagem[] = ['texto', 'produto', 'proposta', 'lista'];

function lerContato(c: Record<string, unknown>): Contato | null {
  if (!ehTexto(c['id']) || !ehTexto(c['nome']) || typeof c['telefone'] !== 'string' || !/^\d{8,15}$/.test(c['telefone'])) return null;
  if (!ehPapel(c['papel']) || !ehIso(c['criadoEm'])) return null;
  const interesses = Array.isArray(c['interesses']) ? [...new Set(c['interesses'].filter(ehCategoria))] : [];
  return { id: c['id'], nome: c['nome'].slice(0, NOME_MAX), telefone: c['telefone'], papel: c['papel'], interesses, criadoEm: c['criadoEm'] };
}

function lerMensagem(m: Record<string, unknown>, contatos: ReadonlySet<string>): Mensagem | null {
  if (!ehTexto(m['id']) || !ehTexto(m['contatoId']) || !contatos.has(m['contatoId'])) return null;
  if (m['autor'] !== 'eu' && m['autor'] !== 'contato') return null;
  if (typeof m['tipo'] !== 'string' || !(TIPOS as readonly string[]).includes(m['tipo'])) return null;
  if (!ehTexto(m['texto']) || !ehIso(m['em'])) return null;
  const msg: Mensagem = { id: m['id'], contatoId: m['contatoId'], autor: m['autor'], tipo: m['tipo'] as TipoMensagem, texto: m['texto'].slice(0, TEXTO_MAX), em: m['em'] };
  if (ehTexto(m['produtoId'])) msg.produtoId = m['produtoId'];
  if (typeof m['valor'] === 'number' && Number.isFinite(m['valor']) && m['valor'] > 0) msg.valor = m['valor'];
  if (Array.isArray(m['itens'])) msg.itens = m['itens'].filter(ehTexto);
  if (ehTexto(m['titulo'])) msg.titulo = m['titulo'];
  if ((msg.tipo === 'produto' || msg.tipo === 'proposta') && !msg.produtoId) return null;
  if (msg.tipo === 'proposta' && msg.valor === undefined) return null;
  if (msg.tipo === 'lista' && !msg.itens?.length) return null;
  return msg;
}

/** Lê o JSON salvo. Versão diferente ou JSON inválido → estado vazio; itens malformados são descartados. */
export function lerEstado(raw: string | null | undefined): Estado {
  if (!raw) return estadoVazio();
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (o?.['v'] !== 1) return estadoVazio();
    const contatos: Contato[] = [];
    const ids = new Set<string>();
    for (const c of Array.isArray(o['contatos']) ? o['contatos'] : []) {
      const lido = c && typeof c === 'object' ? lerContato(c as Record<string, unknown>) : null;
      if (lido && !ids.has(lido.id)) { ids.add(lido.id); contatos.push(lido); }
    }
    const mensagens: Mensagem[] = [];
    for (const m of Array.isArray(o['mensagens']) ? o['mensagens'] : []) {
      const lida = m && typeof m === 'object' ? lerMensagem(m as Record<string, unknown>, ids) : null;
      if (lida) mensagens.push(lida);
    }
    const checklist: Record<string, string[]> = {};
    const ck = o['checklist'];
    if (ck && typeof ck === 'object') {
      for (const [k, v] of Object.entries(ck as Record<string, unknown>)) {
        if (ids.has(k) && Array.isArray(v)) checklist[k] = [...new Set(v.filter(ehTexto))];
      }
    }
    return { v: 1, contatos, mensagens, checklist };
  } catch {
    return estadoVazio();
  }
}

export const serializarEstado = (e: Estado): string => JSON.stringify(e);

/** Mesmo telefone já cadastrado? (evita contato duplicado) */
export const contatoPorTelefone = (e: Estado, telefone: string): Contato | undefined => e.contatos.find((c) => c.telefone === telefone);

export function adicionarContato(e: Estado, c: Contato): Estado {
  if (e.contatos.some((x) => x.id === c.id || x.telefone === c.telefone)) return e;
  return { ...e, contatos: [...e.contatos, { ...c, nome: c.nome.trim().slice(0, NOME_MAX) }] };
}

export function editarContato(e: Estado, id: string, mudancas: Partial<Omit<Contato, 'id' | 'criadoEm'>>): Estado {
  return { ...e, contatos: e.contatos.map((c) => (c.id === id ? { ...c, ...mudancas, id: c.id, criadoEm: c.criadoEm } : c)) };
}

/** Remove o contato, a conversa e o checklist dele. */
export function removerContato(e: Estado, id: string): Estado {
  const { [id]: _fora, ...checklist } = e.checklist;
  return { v: 1, contatos: e.contatos.filter((c) => c.id !== id), mensagens: e.mensagens.filter((m) => m.contatoId !== id), checklist };
}

export function adicionarMensagem(e: Estado, m: Mensagem): Estado {
  if (!e.contatos.some((c) => c.id === m.contatoId)) return e;
  return { ...e, mensagens: [...e.mensagens, { ...m, texto: m.texto.slice(0, TEXTO_MAX) }] };
}

export function removerMensagem(e: Estado, id: string): Estado {
  return { ...e, mensagens: e.mensagens.filter((m) => m.id !== id) };
}

export function alternarChecklist(e: Estado, contatoId: string, item: string): Estado {
  const atual = e.checklist[contatoId] ?? [];
  const novo = atual.includes(item) ? atual.filter((i) => i !== item) : [...atual, item];
  return { ...e, checklist: { ...e.checklist, [contatoId]: novo } };
}

/** Conversa de um contato, em ordem cronológica. */
export function conversaDe(e: Estado, contatoId: string): Mensagem[] {
  return e.mensagens.filter((m) => m.contatoId === contatoId).sort((a, b) => a.em.localeCompare(b.em));
}

export function ultimaMensagem(e: Estado, contatoId: string): Mensagem | undefined {
  return conversaDe(e, contatoId).at(-1);
}

/** Contatos com conversa mais recente primeiro; sem conversa, pela data de cadastro (mais novo primeiro). */
export function contatosOrdenados(e: Estado): Contato[] {
  const quando = (c: Contato) => ultimaMensagem(e, c.id)?.em ?? c.criadoEm;
  return [...e.contatos].sort((a, b) => quando(b).localeCompare(quando(a)));
}
