// Webhook do bot do Telegram (setWebhook com secret_token = TELEGRAM_WEBHOOK_SECRET; ver scripts/telegram-configurar.ts).
import { tratarTelegram } from '../src/lib/contatos/http.ts';
import { obterServico } from './_lib/servico.ts';

export default {
  async fetch(request: Request): Promise<Response> {
    return tratarTelegram(request, obterServico(), process.env['TELEGRAM_WEBHOOK_SECRET'] ?? '');
  },
};
