// Cliente mínimo da Bot API do Telegram (https://core.telegram.org/bots/api), só com fetch.
// O token fica no servidor (env TELEGRAM_BOT_TOKEN); o navegador nunca fala com o Telegram direto.

export class ErroTelegram extends Error {
  codigo: number;
  constructor(codigo: number, mensagem: string) {
    super(mensagem);
    this.codigo = codigo;
    this.name = 'ErroTelegram';
  }
}

export interface Arquivo {
  bytes: ArrayBuffer;
  tipo: string;
}

/** O que o serviço precisa do Telegram (o teste usa uma versão falsa). */
export interface Telegram {
  /** Chama um método da Bot API e devolve `result`. Erro da API → ErroTelegram (403 = o usuário bloqueou o bot). */
  chamar<T = unknown>(metodo: string, params: Record<string, unknown>): Promise<T>;
  /** Baixa um arquivo enviado ao bot (foto/vídeo). */
  arquivo(fileId: string): Promise<Arquivo>;
  /** @username do bot, sem o @ (para o link do convite). */
  usuarioBot(): Promise<string>;
}

const TIPO_POR_EXTENSAO: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
};

export function criarTelegram(token: string, buscar: typeof fetch = fetch): Telegram {
  const base = `https://api.telegram.org/bot${token}`;
  let usuario: string | null = null;

  async function chamar<T>(metodo: string, params: Record<string, unknown>): Promise<T> {
    const r = await buscar(`${base}/${metodo}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
    });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: T; error_code?: number; description?: string };
    if (!j.ok) throw new ErroTelegram(j.error_code ?? r.status, j.description ?? `Telegram ${metodo} falhou`);
    return j.result as T;
  }

  return {
    chamar,
    async arquivo(fileId) {
      const f = await chamar<{ file_path?: string }>('getFile', { file_id: fileId });
      if (!f.file_path) throw new ErroTelegram(404, 'Arquivo indisponível');
      const r = await buscar(`https://api.telegram.org/file/bot${token}/${f.file_path}`);
      if (!r.ok) throw new ErroTelegram(r.status, 'Download do arquivo falhou');
      const ext = f.file_path.split('.').pop()?.toLowerCase() ?? '';
      return { bytes: await r.arrayBuffer(), tipo: TIPO_POR_EXTENSAO[ext] ?? 'application/octet-stream' };
    },
    async usuarioBot() {
      usuario ??= (await chamar<{ username: string }>('getMe', {})).username;
      return usuario;
    },
  };
}

/** Escapa texto para parse_mode HTML do Telegram. */
export const escaparHtml = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Tipos (parciais) dos updates que o webhook trata. */
export interface TgUsuario {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
}

export interface TgMensagem {
  message_id: number;
  chat: { id: number; type: string };
  from?: TgUsuario;
  date: number;
  text?: string;
  caption?: string;
  photo?: { file_id: string; width: number; height: number }[];
  video?: { file_id: string; mime_type?: string };
  contact?: { phone_number: string; user_id?: number };
  reply_to_message?: { message_id: number };
}

export interface TgUpdate {
  update_id: number;
  message?: TgMensagem;
  callback_query?: { id: string; from: TgUsuario; data?: string; message?: { message_id: number; chat: { id: number } } };
  my_chat_member?: { chat: { id: number }; new_chat_member: { status: string } };
}
