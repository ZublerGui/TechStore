import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ArmazemMemoria, TelegramFalso } from './memoria.ts';
import { ErroServico, LIMITE_ENVIOS_MIN, Servico } from './servico.ts';
import type { TgUpdate } from './telegram.ts';
import { tratarContatos, tratarTelegram } from './http.ts';

const CHAT = 777;
const EU_TG = { id: CHAT, first_name: 'Rafa', last_name: 'Silva' };
let upd = 1;
const texto = (t: string, extra: Record<string, unknown> = {}): TgUpdate => ({
  update_id: upd++,
  message: { message_id: upd, chat: { id: CHAT, type: 'private' }, from: EU_TG, date: 0, text: t, ...extra },
});

async function montar() {
  const db = new ArmazemMemoria();
  const tg = new TelegramFalso();
  let t = Date.parse('2026-12-18T10:00:00.000Z');
  const sv = new Servico(db, tg, { agora: () => new Date((t += 1000)) });
  const { token, ws } = await sv.criarConta('Gui', '1.1.1.1');
  return { db, tg, sv, token, ws };
}

test('conta: chave autentica; chave errada não; nome obrigatório; limite por IP', async () => {
  const { sv, token, ws } = await montar();
  assert.equal(await sv.autenticar(token), ws);
  assert.equal(await sv.autenticar('x'.repeat(43)), null);
  assert.equal(await sv.autenticar(null), null);
  await assert.rejects(sv.criarConta('  ', '2.2.2.2'), ErroServico);
  for (let i = 0; i < 5; i++) await sv.criarConta(`C${i}`, '3.3.3.3');
  await assert.rejects(sv.criarConta('C6', '3.3.3.3'), /Muitas contas/);
  assert.deepEqual((await sv.estado(ws)).conta, { nome: 'Gui' });
});

test('contato: valida, não duplica telefone, gera convite de uso único', async () => {
  const { sv, ws } = await montar();
  await assert.rejects(sv.adicionarContato(ws, { nome: 'Rafa', telefone: '123' }), /Número inválido/);
  await assert.rejects(sv.adicionarContato(ws, { nome: '', telefone: '11987654321' }), /nome/);
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '(11) 98765-4321', papel: 'vendedor', interesses: ['placas-de-video', 'xx'] });
  assert.equal(c.telefone, '5511987654321');
  assert.deepEqual(c.interesses, ['placas-de-video']);
  assert.equal(c.status, 'convidado');
  assert.match(c.convite ?? '', /^[A-Za-z0-9_-]{16}$/);
  await assert.rejects(sv.adicionarContato(ws, { nome: 'Outro', telefone: '11987654321' }), /já é de Rafa/);
  const e = await sv.estado(ws);
  assert.equal(e.contatos.length, 1);
  assert.equal('chatId' in e.contatos[0]!, false);
});

test('fila → convite → entrega: mensagens escritas antes saem quando o contato abre o convite', async () => {
  const { sv, tg, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  const m = await sv.enviar(ws, c.id, { tipo: 'texto', texto: 'Oi! A <RX 9060 XT> está disponível?' });
  assert.equal(m.entrega, 'fila');
  assert.equal(tg.enviadasPara(CHAT).length, 0);

  await sv.atualizacao(texto(`/start ${c.convite}`));
  const e = await sv.estado(ws);
  const k = e.contatos[0]!;
  assert.equal(k.status, 'conectado');
  assert.equal(k.convite, null);
  assert.equal(k.tgNome, 'Rafa Silva');
  assert.equal(e.mensagens.find((x) => x.id === m.id)?.entrega, 'enviada');
  const enviadas = tg.enviadasPara(CHAT);
  assert.match(enviadas[0]!, /Gui quer conversar com você/);
  // texto escapado para HTML, com o nome da conta no topo
  assert.equal(enviadas[1], '<b>Gui</b> <i>· via TechStore</i>\nOi! A &lt;RX 9060 XT&gt; está disponível?');
  assert.ok(e.mensagens.some((x) => x.tipo === 'sistema' && /entrou pelo convite/.test(x.texto)));

  // convite é de uso único
  await sv.atualizacao(texto(`/start ${c.convite}`));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /não vale mais/);
});

test('resposta do contato: texto, foto e vídeo chegam na conversa; resposta a mensagem específica vai para o contato certo', async () => {
  const { sv, tg, ws, db } = await montar();
  const a = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  await sv.atualizacao(texto(`/start ${a.convite}`));
  await sv.atualizacao(texto('Disponível sim! Me manda um pix de sinal'));
  await sv.atualizacao({ update_id: upd++, message: { message_id: 50, chat: { id: CHAT, type: 'private' }, from: EU_TG, date: 0, photo: [{ file_id: 'p-peq', width: 90, height: 90 }, { file_id: 'p-grande', width: 1280, height: 960 }], caption: 'Etiqueta' } });
  await sv.atualizacao({ update_id: upd++, message: { message_id: 51, chat: { id: CHAT, type: 'private' }, from: EU_TG, date: 0, video: { file_id: 'v1' } } });
  await sv.atualizacao({ update_id: upd++, message: { message_id: 52, chat: { id: CHAT, type: 'private' }, from: EU_TG, date: 0 } }); // figurinha etc.
  const e = await sv.estado(ws);
  const doContato = e.mensagens.filter((m) => m.autor === 'contato' && m.tipo !== 'sistema');
  assert.deepEqual(doContato.map((m) => [m.tipo, m.texto]), [['texto', 'Disponível sim! Me manda um pix de sinal'], ['foto', 'Etiqueta'], ['video', 'Vídeo']]);
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /só texto, fotos e vídeos/);
  const foto = doContato[1]!;
  const arq = await sv.midia(ws, a.id, foto.id);
  assert.equal(arq.tipo, 'image/png');
  await assert.rejects(sv.midia(ws, a.id, doContato[0]!.id), /sem foto/);

  // segunda conta conversa com o mesmo chat: resposta a uma mensagem dela vai para ela
  const outra = await sv.criarConta('Loja X', '9.9.9.9');
  const b = await sv.adicionarContato(outra.ws, { nome: 'Rafa', telefone: '11987654321' });
  await sv.atualizacao(texto(`/start ${b.convite}`));
  const mb = await sv.enviar(outra.ws, b.id, { tipo: 'texto', texto: 'Tem a fonte?' });
  await sv.enviar(ws, a.id, { tipo: 'texto', texto: 'Ok, vou ver' }); // conta 1 fica mais recente
  const tgId = Number(JSON.parse((await db.hget(`ct:ws:${outra.ws}:m:${b.id}`, mb.id))!).tgMsgId);
  await sv.atualizacao(texto('Tenho sim', { reply_to_message: { message_id: tgId } }));
  assert.ok((await sv.estado(outra.ws)).mensagens.some((m) => m.texto === 'Tenho sim'));
  assert.ok(!(await sv.estado(ws)).mensagens.some((m) => m.texto === 'Tenho sim'));
  // sem "responder": continua a conversa mais recente (a da conta 2, que ele acabou de responder)
  await sv.atualizacao(texto('E a placa?'));
  assert.ok((await sv.estado(outra.ws)).mensagens.some((m) => m.texto === 'E a placa?'));
  // você escreve de novo pela conta 1 → a próxima resposta solta volta para ela
  await sv.enviar(ws, a.id, { tipo: 'texto', texto: 'E aí?' });
  await sv.atualizacao(texto('Opa'));
  assert.ok((await sv.estado(ws)).mensagens.some((m) => m.texto === 'Opa'));
});

test('número: confirmado bate (com 9º dígito) ou vira alerta; contato de outra pessoa é recusado', async () => {
  const { sv, tg, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '1187654321' }); // fixo/sem 9
  await sv.atualizacao(texto(`/start ${c.convite}`));
  await sv.atualizacao(texto('', { text: undefined, contact: { phone_number: '+55 11 99999-0000', user_id: 123 } }));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /seu próprio número/);
  await sv.atualizacao(texto('', { text: undefined, contact: { phone_number: '5511987654321', user_id: CHAT } }));
  assert.equal((await sv.estado(ws)).contatos[0]!.verificado, 'sim');
  await sv.atualizacao(texto('', { text: undefined, contact: { phone_number: '5521911112222', user_id: CHAT } }));
  const k = (await sv.estado(ws)).contatos[0]!;
  assert.equal(k.verificado, 'nao');
  assert.equal(k.telefoneTg, '5521911112222');
});

test('proposta: botões Aceitar/Recusar e contraproposta pelo Telegram', async () => {
  const { sv, tg, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  await sv.atualizacao(texto(`/start ${c.convite}`));
  const p = await sv.enviar(ws, c.id, { tipo: 'proposta', texto: 'Minha proposta', produtoId: 'gpu-x', valor: 2000, titulo: 'RX 9060 XT' });
  const envio = tg.ultimaPara(CHAT)!;
  const teclado = (envio.params['reply_markup'] as { inline_keyboard: { callback_data: string }[][] }).inline_keyboard.flat().map((b) => b.callback_data);
  assert.deepEqual(teclado, [`a:${p.id}`, `r:${p.id}`, `c:${p.id}`]);
  const tgMsg = 1000 + tg.chamadas.filter((x) => x.metodo === 'sendMessage').length - 1;
  const clique = (data: string): TgUpdate => ({ update_id: upd++, callback_query: { id: `q${upd}`, from: EU_TG, data, message: { message_id: tgMsg, chat: { id: CHAT } } } });

  await sv.atualizacao(clique(`a:${p.id}`));
  let e = await sv.estado(ws);
  const resp = e.mensagens.find((m) => m.tipo === 'resposta')!;
  assert.equal(resp.aceite, true);
  assert.equal(resp.respostaA, p.id);
  assert.match(resp.texto, /Aceitou a proposta de R\$\s2\.000,00 pela RX 9060 XT/);
  // segundo clique não duplica
  await sv.atualizacao(clique(`r:${p.id}`));
  e = await sv.estado(ws);
  assert.equal(e.mensagens.filter((m) => m.tipo === 'resposta').length, 1);
  // clique forjado (id de outra mensagem) é recusado
  await sv.atualizacao(clique('a:outra'));
  assert.equal((await sv.estado(ws)).mensagens.filter((m) => m.tipo === 'resposta').length, 1);

  await sv.atualizacao(clique(`c:${p.id}`));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /Quanto você pede pela RX 9060 XT/);
  await sv.atualizacao(texto('uns dois mil'));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /Não entendi o valor/);
  await sv.atualizacao(texto('2.300'));
  e = await sv.estado(ws);
  const contra = e.mensagens.find((m) => m.tipo === 'proposta' && m.autor === 'contato')!;
  assert.equal(contra.valor, 2300);
  assert.equal(contra.produtoId, 'gpu-x');
  // depois da contraproposta, texto volta a ser mensagem normal
  await sv.atualizacao(texto('Fechado?'));
  assert.ok((await sv.estado(ws)).mensagens.some((m) => m.tipo === 'texto' && m.texto === 'Fechado?'));
});

test('bloqueio e /sair: contato vira "saiu", envio falha, convite novo reconecta', async () => {
  const { sv, tg, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  await sv.atualizacao(texto(`/start ${c.convite}`));
  tg.bloqueados.add(CHAT);
  const m = await sv.enviar(ws, c.id, { tipo: 'texto', texto: 'Oi?' });
  assert.equal(m.entrega, 'falhou');
  let e = await sv.estado(ws);
  assert.equal(e.contatos[0]!.status, 'saiu');
  await assert.rejects(sv.reenviar(ws, c.id, m.id), /saiu da conversa/);
  assert.equal((await sv.enviar(ws, c.id, { tipo: 'texto', texto: 'De novo' })).entrega, 'falhou');

  tg.bloqueados.clear();
  await sv.novoConvite(ws, c.id);
  e = await sv.estado(ws);
  await sv.atualizacao(texto(`/start ${e.contatos[0]!.convite}`));
  e = await sv.estado(ws);
  assert.equal(e.contatos[0]!.status, 'conectado');
  // as que falharam saem junto ao reconectar
  assert.ok(e.mensagens.filter((x) => x.autor === 'eu').every((x) => x.entrega === 'enviada'));

  await sv.atualizacao(texto('/sair'));
  assert.equal((await sv.estado(ws)).contatos[0]!.status, 'saiu');
  await sv.atualizacao(texto('ainda aqui?'));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /não está em nenhuma conversa/);
});

test('remover contato limpa conversa, checklist e rota; apagar mensagem apaga no Telegram', async () => {
  const { sv, tg, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  await sv.atualizacao(texto(`/start ${c.convite}`));
  const m = await sv.enviar(ws, c.id, { tipo: 'texto', texto: 'Oi' });
  await sv.apagarMensagem(ws, c.id, m.id);
  assert.ok(tg.chamadas.some((x) => x.metodo === 'deleteMessage'));
  await sv.marcarChecklist(ws, c.id, 'nf', true);
  await assert.rejects(sv.marcarChecklist(ws, c.id, 'inventado', true), /inválido/);
  assert.deepEqual((await sv.estado(ws)).checklist, { [c.id]: ['nf'] });
  await sv.removerContato(ws, c.id);
  const e = await sv.estado(ws);
  assert.deepEqual([e.contatos.length, e.mensagens.length, Object.keys(e.checklist).length], [0, 0, 0]);
  await sv.atualizacao(texto('alô'));
  assert.match(tg.enviadasPara(CHAT).at(-1)!, /não está em nenhuma conversa/);
});

test('limite de envios por minuto', async () => {
  const { sv, ws } = await montar();
  const c = await sv.adicionarContato(ws, { nome: 'Rafa', telefone: '11987654321' });
  const fixo = new Servico(new ArmazemMemoria(), new TelegramFalso(), { agora: () => new Date('2026-12-18T10:00:00.000Z') });
  const conta = await fixo.criarConta('Gui', 'ip');
  const k = await fixo.adicionarContato(conta.ws, { nome: 'Rafa', telefone: '11987654321' });
  for (let i = 0; i < LIMITE_ENVIOS_MIN; i++) await fixo.enviar(conta.ws, k.id, { tipo: 'texto', texto: `m${i}` });
  await assert.rejects(fixo.enviar(conta.ws, k.id, { tipo: 'texto', texto: 'mais uma' }), /Muitas mensagens/);
  await assert.rejects(sv.enviar(ws, c.id, { tipo: 'proposta', texto: 'x', produtoId: 'p', valor: -1 }), /Valor/);
  await assert.rejects(sv.enviar(ws, c.id, { tipo: 'html', texto: 'x' }), /Tipo/);
});

test('HTTP: CORS só para as origens do site, chave obrigatória, 204 sem mudança, webhook com segredo', async () => {
  const { sv, token, ws } = await montar();
  const base = 'https://techstorezubler.vercel.app/api/contatos';
  const pre = await tratarContatos(new Request(`${base}?op=estado`, { method: 'OPTIONS', headers: { origin: 'https://zublergui.github.io' } }), sv);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), 'https://zublergui.github.io');
  const estranho = await tratarContatos(new Request(`${base}?op=estado`, { method: 'OPTIONS', headers: { origin: 'https://evil.example' } }), sv);
  assert.equal(estranho.headers.get('access-control-allow-origin'), null);

  assert.equal((await tratarContatos(new Request(`${base}?op=estado`), sv)).status, 401);
  const auth = { authorization: `Bearer ${token}` };
  const r = await tratarContatos(new Request(`${base}?op=estado`, { headers: auth }), sv);
  const { estado: e, bot } = (await r.json()) as { estado: { versao: number }; bot: string };
  assert.equal(bot, 'TechStoreContatosBot');
  assert.equal((await tratarContatos(new Request(`${base}?op=estado&v=${e.versao}`, { headers: auth }), sv)).status, 204);

  const add = await tratarContatos(new Request(`${base}?op=contato`, { method: 'POST', headers: auth, body: JSON.stringify({ nome: 'Rafa', telefone: '123' }) }), sv);
  assert.equal(add.status, 400);
  assert.match(((await add.json()) as { erro: string }).erro, /Número inválido/);
  const ok = await tratarContatos(new Request(`${base}?op=contato`, { method: 'POST', headers: auth, body: JSON.stringify({ nome: 'Rafa', telefone: '11987654321' }) }), sv);
  assert.equal(((await ok.json()) as { estado: { contatos: unknown[] } }).estado.contatos.length, 1);
  assert.equal((await tratarContatos(new Request(`${base}?op=mensagem`, { method: 'POST', headers: auth, body: '{' }), sv)).status, 400);

  const hook = 'https://techstorezubler.vercel.app/api/telegram';
  const c = (await sv.estado(ws)).contatos[0]!;
  const corpo = JSON.stringify(texto(`/start ${c.convite}`));
  assert.equal((await tratarTelegram(new Request(hook, { method: 'POST', body: corpo, headers: { 'x-telegram-bot-api-secret-token': 'errado' } }), sv, 'certo')).status, 401);
  assert.equal((await sv.estado(ws)).contatos[0]!.status, 'convidado');
  assert.equal((await tratarTelegram(new Request(hook, { method: 'POST', body: corpo, headers: { 'x-telegram-bot-api-secret-token': 'certo' } }), sv, 'certo')).status, 200);
  assert.equal((await sv.estado(ws)).contatos[0]!.status, 'conectado');
});
