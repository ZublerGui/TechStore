// API do Contatos: conta, contatos, mensagens e fotos/vídeos. Lógica em src/lib/contatos (http.ts e servico.ts).
import { tratarContatos } from '../src/lib/contatos/http.ts';
import { obterServico } from './_lib/servico.ts';

export default {
  async fetch(request: Request): Promise<Response> {
    let servico;
    try {
      servico = obterServico();
    } catch (erro) {
      console.error('[contatos]', erro);
      const origem = request.headers.get('origin');
      return Response.json({ erro: 'Servidor de mensagens ainda não configurado.' }, { status: 503, headers: origem ? { 'access-control-allow-origin': origem, vary: 'Origin' } : {} });
    }
    return tratarContatos(request, servico);
  },
};
