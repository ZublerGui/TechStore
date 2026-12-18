// Cliente do navegador para a API do Contatos (api/contatos.ts na Vercel). Todas as cópias do site (GitHub Pages,
// PC, Vercel) falam com a mesma API, então a conta funciona em qualquer uma delas com a mesma chave.
import { lerEstadoObj } from './estado.ts';
import type { Estado } from './estado.ts';

export const API_CONTATOS: string = import.meta.env?.['PUBLIC_CONTATOS_API'] ?? 'https://techstorezubler.vercel.app/api/contatos';

export class ErroApi extends Error {
  status: number;
  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
    this.name = 'ErroApi';
  }
}

export interface RespostaEstado {
  estado: Estado;
  bot: string | null;
}

async function pedir(caminho: string, init: RequestInit, token?: string): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  if (init.body) headers.set('content-type', 'application/json');
  let r: Response;
  try {
    r = await fetch(`${API_CONTATOS}${caminho}`, { ...init, headers, cache: 'no-store' });
  } catch {
    throw new ErroApi(0, 'Sem conexão com o servidor de mensagens.');
  }
  if (!r.ok && r.status !== 204) {
    const j = (await r.json().catch(() => ({}))) as { erro?: string };
    throw new ErroApi(r.status, j.erro ?? 'Erro no servidor de mensagens.');
  }
  return r;
}

const lerResposta = async (r: Response): Promise<RespostaEstado> => {
  const j = (await r.json()) as { estado?: unknown; bot?: unknown };
  return { estado: lerEstadoObj(j.estado), bot: typeof j.bot === 'string' ? j.bot : null };
};

export async function criarConta(nome: string): Promise<RespostaEstado & { token: string }> {
  const r = await pedir('?op=conta', { method: 'POST', body: JSON.stringify({ nome }) });
  const j = (await r.json()) as { token: string; estado: unknown; bot?: unknown };
  return { token: j.token, estado: lerEstadoObj(j.estado), bot: typeof j.bot === 'string' ? j.bot : null };
}

export class ClienteContatos {
  private token: string;

  constructor(token: string) {
    this.token = token;
  }

  /** Estado completo; `null` se não mudou desde a versão `v`. */
  async estado(v?: number): Promise<RespostaEstado | null> {
    const r = await pedir(`?op=estado${v !== undefined ? `&v=${v}` : ''}`, { method: 'GET' }, this.token);
    return r.status === 204 ? null : lerResposta(r);
  }

  /** Ação (contato, mensagem, checklist…): devolve o estado novo. */
  async acao(op: string, corpo: Record<string, unknown>): Promise<Estado> {
    const r = await pedir(`?op=${op}`, { method: 'POST', body: JSON.stringify(corpo) }, this.token);
    return (await lerResposta(r)).estado;
  }

  /** Foto/vídeo do contato como URL local (blob:), já autenticado. */
  async midia(contatoId: string, mensagemId: string): Promise<string> {
    const r = await pedir(`?op=midia&contato=${encodeURIComponent(contatoId)}&id=${encodeURIComponent(mensagemId)}`, { method: 'GET' }, this.token);
    return URL.createObjectURL(await r.blob());
  }
}

/** Link do convite que o contato abre no Telegram. */
export const linkConvite = (bot: string, convite: string): string => `https://t.me/${bot}?start=${convite}`;
