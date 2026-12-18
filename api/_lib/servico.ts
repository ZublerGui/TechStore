// Monta o Servico do Contatos com o Redis (Upstash, via Vercel Marketplace) e o bot do Telegram.
// Env: KV_REST_API_URL/KV_REST_API_TOKEN (ou UPSTASH_REDIS_REST_*) e TELEGRAM_BOT_TOKEN.
import { Redis } from '@upstash/redis';
import { Servico } from '../../src/lib/contatos/servico.ts';
import type { Armazem } from '../../src/lib/contatos/servico.ts';
import { criarTelegram } from '../../src/lib/contatos/telegram.ts';

export function armazemRedis(r: Redis): Armazem {
  return {
    async get(k) { return (await r.get<string>(k)) ?? null; },
    async set(k, v, ex) { await (ex ? r.set(k, v, { ex }) : r.set(k, v)); },
    async del(...k) { if (k.length) await r.del(...k); },
    async incr(k, ex) {
      const n = await r.incr(k);
      if (n === 1 && ex) await r.expire(k, ex);
      return n;
    },
    async hget(k, f) { return (await r.hget<string>(k, f)) ?? null; },
    async hset(k, f, v) { await r.hset(k, { [f]: v }); },
    async hdel(k, ...f) { if (f.length) await r.hdel(k, ...f); },
    async hgetall(k) {
      // sem desserialização automática o Upstash devolve [campo, valor, campo, valor…]
      const v = (await r.hgetall(k)) as unknown;
      if (Array.isArray(v)) {
        const o: Record<string, string> = {};
        for (let i = 0; i + 1 < v.length; i += 2) o[String(v[i])] = String(v[i + 1]);
        return o;
      }
      return (v as Record<string, string> | null) ?? {};
    },
    async hlen(k) { return r.hlen(k); },
  };
}

let servico: Servico | null = null;

export function obterServico(): Servico {
  if (servico) return servico;
  const url = process.env['KV_REST_API_URL'] ?? process.env['UPSTASH_REDIS_REST_URL'];
  const token = process.env['KV_REST_API_TOKEN'] ?? process.env['UPSTASH_REDIS_REST_TOKEN'];
  const bot = process.env['TELEGRAM_BOT_TOKEN'];
  if (!url || !token || !bot) throw new Error('Contatos sem configuração: faltam Redis ou TELEGRAM_BOT_TOKEN.');
  // valores ficam como texto (o serviço faz o JSON)
  servico = new Servico(armazemRedis(new Redis({ url, token, automaticDeserialization: false })), criarTelegram(bot));
  return servico;
}
