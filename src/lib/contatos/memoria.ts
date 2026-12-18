// Armazem em memória e Telegram falso: para os testes (unitários e e2e) rodarem o Contatos inteiro sem rede.
import type { Armazem } from './servico.ts';
import { ErroTelegram } from './telegram.ts';
import type { Arquivo, Telegram } from './telegram.ts';

export class ArmazemMemoria implements Armazem {
  private s = new Map<string, string>();
  private hs = new Map<string, Map<string, string>>();

  async get(k: string) { return this.s.get(k) ?? null; }
  async set(k: string, v: string) { this.s.set(k, v); }
  async del(...ks: string[]) { for (const k of ks) { this.s.delete(k); this.hs.delete(k); } }
  async incr(k: string) {
    const n = Number(this.s.get(k) ?? 0) + 1;
    this.s.set(k, String(n));
    return n;
  }
  async hget(k: string, f: string) { return this.hs.get(k)?.get(f) ?? null; }
  async hset(k: string, f: string, v: string) {
    if (!this.hs.has(k)) this.hs.set(k, new Map());
    this.hs.get(k)!.set(f, v);
  }
  async hdel(k: string, ...fs: string[]) { for (const f of fs) this.hs.get(k)?.delete(f); }
  async hgetall(k: string) { return Object.fromEntries(this.hs.get(k) ?? []); }
  async hlen(k: string) { return this.hs.get(k)?.size ?? 0; }
}

export interface ChamadaTelegram {
  metodo: string;
  params: Record<string, unknown>;
}

/** Guarda as chamadas; `bloqueados` simula quem bloqueou o bot (403). */
export class TelegramFalso implements Telegram {
  chamadas: ChamadaTelegram[] = [];
  bloqueados = new Set<number>();
  private proximo = 1000;

  async chamar<T>(metodo: string, params: Record<string, unknown>): Promise<T> {
    this.chamadas.push({ metodo, params });
    if (metodo === 'sendMessage' && this.bloqueados.has(params['chat_id'] as number)) throw new ErroTelegram(403, 'Forbidden: bot was blocked by the user');
    if (metodo === 'sendMessage') return { message_id: this.proximo++ } as T;
    return true as T;
  }

  async arquivo(fileId: string): Promise<Arquivo> {
    // PNG 1×1 verde
    const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    if (!fileId) throw new ErroTelegram(404, 'sem arquivo');
    return { bytes: bytes.buffer, tipo: 'image/png' };
  }

  async usuarioBot() { return 'TechStoreContatosBot'; }

  /** Mensagens enviadas a um chat (texto). */
  enviadasPara(chat: number): string[] {
    return this.chamadas.filter((c) => c.metodo === 'sendMessage' && c.params['chat_id'] === chat).map((c) => String(c.params['text']));
  }

  ultimaPara(chat: number): ChamadaTelegram | undefined {
    return this.chamadas.filter((c) => c.metodo === 'sendMessage' && c.params['chat_id'] === chat).at(-1);
  }
}
