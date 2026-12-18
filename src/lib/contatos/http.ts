// Rotas HTTP do Contatos (api/contatos.ts): Request → Response, com CORS para as cópias do site
// (GitHub Pages, PC via Tailscale, Vercel e localhost dos testes). O e2e usa esta mesma função com o Servico em memória.
import { ErroServico } from './servico.ts';
import type { Servico } from './servico.ts';

export const ORIGENS_PERMITIDAS: readonly string[] = [
  'https://zublergui.github.io',
  'https://techstorezubler.vercel.app',
  'https://desktop-f8e0jtl.tailf03bb0.ts.net',
  'http://127.0.0.1:8080',
  'http://localhost:4321',
  'http://localhost:4322',
  'http://127.0.0.1:4321',
  'http://127.0.0.1:4322',
];

const CORPO_MAX = 16_384;

function cors(origem: string | null): Record<string, string> {
  const h: Record<string, string> = { vary: 'Origin' };
  if (origem && ORIGENS_PERMITIDAS.includes(origem)) {
    h['access-control-allow-origin'] = origem;
    h['access-control-allow-headers'] = 'authorization, content-type';
    h['access-control-allow-methods'] = 'GET, POST, OPTIONS';
    h['access-control-max-age'] = '86400';
  }
  return h;
}

const json = (status: number, corpo: unknown, h: Record<string, string>) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...h, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export async function tratarContatos(req: Request, servico: Servico): Promise<Response> {
  const h = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const url = new URL(req.url);
  const op = url.searchParams.get('op') ?? '';
  try {
    let corpo: Record<string, unknown> = {};
    if (req.method === 'POST') {
      const bruto = await req.text();
      if (bruto.length > CORPO_MAX) throw new ErroServico(413, 'Mensagem grande demais.');
      try {
        corpo = bruto ? (JSON.parse(bruto) as Record<string, unknown>) : {};
      } catch {
        throw new ErroServico(400, 'Corpo inválido.');
      }
      if (!corpo || typeof corpo !== 'object' || Array.isArray(corpo)) throw new ErroServico(400, 'Corpo inválido.');
    } else if (req.method !== 'GET') {
      throw new ErroServico(405, 'Método não permitido.');
    }

    // criar conta é a única rota sem chave
    if (op === 'conta' && req.method === 'POST') {
      const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
      const { token, ws } = await servico.criarConta(corpo['nome'], ip);
      return json(200, { token, estado: await servico.estado(ws), bot: await servico.usuarioBot().catch(() => null) }, h);
    }

    const auth = req.headers.get('authorization') ?? '';
    const ws = await servico.autenticar(auth.startsWith('Bearer ') ? auth.slice(7).trim() : null);
    if (!ws) throw new ErroServico(401, 'Chave de acesso inválida.');

    if (req.method === 'GET' && op === 'estado') {
      const v = Number(url.searchParams.get('v') ?? NaN);
      if (Number.isFinite(v) && v === (await servico.versao(ws))) return new Response(null, { status: 204, headers: { ...h, 'cache-control': 'no-store' } });
      return json(200, { estado: await servico.estado(ws), bot: await servico.usuarioBot().catch(() => null) }, h);
    }
    if (req.method === 'GET' && op === 'midia') {
      const a = await servico.midia(ws, url.searchParams.get('contato'), url.searchParams.get('id'));
      return new Response(a.bytes, { status: 200, headers: { ...h, 'content-type': a.tipo, 'cache-control': 'private, max-age=86400' } });
    }
    if (req.method !== 'POST') throw new ErroServico(404, 'Rota desconhecida.');

    switch (op) {
      case 'nome':
        await servico.renomear(ws, corpo['nome']);
        break;
      case 'contato':
        await servico.adicionarContato(ws, { nome: corpo['nome'], telefone: corpo['telefone'], papel: corpo['papel'], interesses: corpo['interesses'] });
        break;
      case 'remover':
        await servico.removerContato(ws, corpo['contatoId']);
        break;
      case 'convite':
        await servico.novoConvite(ws, corpo['contatoId']);
        break;
      case 'checklist':
        await servico.marcarChecklist(ws, corpo['contatoId'], corpo['item'], corpo['marcado']);
        break;
      case 'mensagem':
        await servico.enviar(ws, corpo['contatoId'], {
          tipo: corpo['tipo'], texto: corpo['texto'], produtoId: corpo['produtoId'], valor: corpo['valor'], itens: corpo['itens'], titulo: corpo['titulo'],
        });
        break;
      case 'reenviar':
        await servico.reenviar(ws, corpo['contatoId'], corpo['mensagemId']);
        break;
      case 'apagar':
        await servico.apagarMensagem(ws, corpo['contatoId'], corpo['mensagemId']);
        break;
      default:
        throw new ErroServico(404, 'Rota desconhecida.');
    }
    // toda ação devolve o estado novo: o site redesenha sem outra ida ao servidor
    return json(200, { estado: await servico.estado(ws) }, h);
  } catch (erro) {
    if (erro instanceof ErroServico) return json(erro.status, { erro: erro.message }, h);
    console.error('[contatos]', erro);
    return json(500, { erro: 'Erro no servidor de mensagens. Tente de novo.' }, h);
  }
}

/** Webhook do Telegram: confere o segredo (setWebhook secret_token) e sempre responde 200 para não gerar reenvio. */
export async function tratarTelegram(req: Request, servico: Servico, segredo: string): Promise<Response> {
  if (req.method !== 'POST') return new Response('ok');
  if (!segredo || req.headers.get('x-telegram-bot-api-secret-token') !== segredo) return new Response('proibido', { status: 401 });
  try {
    await servico.atualizacao(JSON.parse(await req.text()));
  } catch (erro) {
    console.error('[telegram]', erro);
  }
  return new Response('ok');
}
