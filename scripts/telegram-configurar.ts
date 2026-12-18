// Liga o bot do Telegram ao Contatos: webhook (com segredo), comandos e descrição em pt-BR.
// Uso: vercel env pull .env.local --yes && node --env-file=.env.local scripts/telegram-configurar.ts
// Precisa de TELEGRAM_BOT_TOKEN e TELEGRAM_WEBHOOK_SECRET (os mesmos da Vercel). Roda de novo sem problema.
import { criarTelegram } from '../src/lib/contatos/telegram.ts';

const token = process.env['TELEGRAM_BOT_TOKEN'];
const segredo = process.env['TELEGRAM_WEBHOOK_SECRET'];
const site = process.env['CONTATOS_SITE'] ?? 'https://techstorezubler.vercel.app';
if (!token || !segredo) {
  console.error('Faltam TELEGRAM_BOT_TOKEN e/ou TELEGRAM_WEBHOOK_SECRET no ambiente.');
  process.exit(1);
}

const tg = criarTelegram(token);
const bot = await tg.usuarioBot();
await tg.chamar('setWebhook', {
  url: `${site}/api/telegram`,
  secret_token: segredo,
  allowed_updates: ['message', 'callback_query', 'my_chat_member'],
  drop_pending_updates: false,
});
await tg.chamar('setMyCommands', {
  commands: [
    { command: 'start', description: 'Começar (pelo convite que você recebeu)' },
    { command: 'sair', description: 'Parar de receber mensagens' },
  ],
  language_code: 'pt',
});
await tg.chamar('setMyDescription', {
  description: 'Bot de conversas da TechStore. Alguém quer negociar peças de PC com você: abra o convite que recebeu. O que você responder aqui (texto, fotos e vídeos) vai direto para a conversa no site.',
});
await tg.chamar('setMyShortDescription', { short_description: 'Conversas de compra de peças de PC da TechStore.' });
const info = await tg.chamar<{ url: string; pending_update_count: number; last_error_message?: string }>('getWebhookInfo', {});
console.log(`Bot @${bot} ligado em ${info.url} (pendentes: ${info.pending_update_count}${info.last_error_message ? `, último erro: ${info.last_error_message}` : ''}).`);
