import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatarTelefone, mesmoTelefone, normalizarTelefone } from './telefone.ts';
import { contatosOrdenados, conversaDe, estadoVazio, lerEstado, naoLidas, serializarEstado, ultimaMensagem } from './estado.ts';
import type { Contato, Estado, Mensagem } from './estado.ts';
import { alertasDoContato, avaliarProposta, detectarAlertas, lerValor, pecasEmNegociacao, perguntasRapidas, textoLista, textoProposta, textoResposta } from './negociacao.ts';

const contato = (id: string, telefone: string, criadoEm = '2026-12-18T10:00:00.000Z'): Contato => ({
  id, nome: `Contato ${id}`, telefone, papel: 'vendedor', interesses: ['placas-de-video'], criadoEm, convite: null, status: 'conectado', verificado: null,
});
const msg = (id: string, contatoId: string, em: string, extra: Partial<Mensagem> = {}): Mensagem => ({
  id, contatoId, autor: 'eu', tipo: 'texto', texto: `mensagem ${id}`, em, ...extra,
});
const estado = (contatos: Contato[], mensagens: Mensagem[] = [], checklist: Record<string, string[]> = {}): Estado => ({
  v: 2, conta: { nome: 'Gui' }, contatos, mensagens, checklist, versao: 3,
});

test('telefone: DDD + número ganha o 55; internacional e inválido', () => {
  assert.equal(normalizarTelefone('(11) 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefone('011 98765-4321'), '5511987654321');
  assert.equal(normalizarTelefone('11 3333-4444'), '551133334444');
  assert.equal(normalizarTelefone('+55 21 99999-8888'), '5521999998888');
  assert.equal(normalizarTelefone('5521999998888'), '5521999998888');
  assert.equal(normalizarTelefone('+1 415 555 2671'), '14155552671');
  assert.equal(normalizarTelefone('0044 20 7946 0958'), '442079460958');
  assert.equal(normalizarTelefone('12345'), null);
  assert.equal(normalizarTelefone('+55 11 123'), null);
  assert.equal(normalizarTelefone('abc'), null);
});

test('telefone: formatação e número confirmado no Telegram (com e sem o 9º dígito)', () => {
  assert.equal(formatarTelefone('5511987654321'), '+55 (11) 98765-4321');
  assert.equal(formatarTelefone('551133334444'), '+55 (11) 3333-4444');
  assert.equal(formatarTelefone('14155552671'), '+14155552671');
  assert.equal(mesmoTelefone('5511987654321', '+5511987654321'), true);
  assert.equal(mesmoTelefone('551187654321', '5511987654321'), true);
  assert.equal(mesmoTelefone('5511987654321', '5521987654321'), false);
  assert.equal(mesmoTelefone('5511987654321', '5511987650000'), false);
  assert.equal(mesmoTelefone('14155552671', '14155552671'), true);
  assert.equal(mesmoTelefone('5511987654321', ''), false);
});

test('estado: ida e volta pelo JSON; lixo e versão errada viram estado vazio', () => {
  const e = estado([contato('a', '5511987654321')], [msg('m1', 'a', '2026-12-18T10:01:00.000Z', { entrega: 'fila' })], { a: ['nf'] });
  assert.deepEqual(lerEstado(serializarEstado(e)), e);
  assert.deepEqual(lerEstado('{'), estadoVazio());
  assert.deepEqual(lerEstado(JSON.stringify({ v: 1, contatos: [] })), estadoVazio());
  assert.deepEqual(lerEstado(null), estadoVazio());
});

test('estado: descarta contato malformado e mensagem órfã ou incompleta; campos internos somem', () => {
  const raw = JSON.stringify({
    v: 2,
    contatos: [
      { ...contato('a', '5511987654321'), chatId: 42 },
      { id: 'b', nome: 'B', telefone: 'xx', papel: 'vendedor', criadoEm: '2026-12-18' },
      { ...contato('c', '5511900000000'), papel: 'hacker' },
    ],
    mensagens: [
      { ...msg('m1', 'a', '2026-12-18T10:01:00.000Z'), tgMsgId: 9, midia: 'segredo' },
      msg('m2', 'zzz', '2026-12-18T10:02:00.000Z'),
      msg('m3', 'a', '2026-12-18T10:03:00.000Z', { tipo: 'proposta', produtoId: 'p1' }), // proposta sem valor
      msg('m4', 'a', 'ontem'),
      msg('m5', 'a', '2026-12-18T10:04:00.000Z', { tipo: 'resposta', autor: 'contato' }), // resposta sem proposta
    ],
    checklist: { a: ['nf', 'nf', 3], zzz: ['nf'] },
  });
  const e = lerEstado(raw);
  assert.deepEqual(e.contatos.map((c) => c.id), ['a']);
  assert.equal('chatId' in e.contatos[0]!, false);
  assert.deepEqual(e.mensagens.map((m) => m.id), ['m1']);
  assert.equal('tgMsgId' in e.mensagens[0]!, false);
  assert.equal('midia' in e.mensagens[0]!, false);
  assert.deepEqual(e.checklist, { a: ['nf'] });
});

test('estado: ordem pela última conversa, mensagens de sistema não contam, não lidas', () => {
  const e = estado(
    [contato('a', '5511987654321', '2026-12-18T09:00:00.000Z'), contato('b', '5521999998888', '2026-12-18T09:30:00.000Z')],
    [
      msg('m1', 'a', '2026-12-18T11:00:00.000Z', { autor: 'contato' }),
      msg('m0', 'a', '2026-12-18T10:00:00.000Z'),
      msg('s', 'b', '2026-12-18T12:00:00.000Z', { tipo: 'sistema', autor: 'contato' }),
    ],
  );
  assert.deepEqual(contatosOrdenados(e).map((c) => c.id), ['a', 'b']);
  assert.deepEqual(conversaDe(e, 'a').map((m) => m.id), ['m0', 'm1']);
  assert.equal(ultimaMensagem(e, 'b'), undefined);
  assert.equal(naoLidas(e, 'a', undefined), 1);
  assert.equal(naoLidas(e, 'a', '2026-12-18T11:00:00.000Z'), 0);
  assert.equal(naoLidas(e, 'b', undefined), 0);
});

test('proposta: faixas em relação ao preço TechStore', () => {
  assert.equal(avaliarProposta(1100, 1000).faixa, 'acima');
  assert.equal(avaliarProposta(1050, 1000).faixa, 'na-media');
  assert.equal(avaliarProposta(950, 1000).faixa, 'na-media');
  assert.equal(avaliarProposta(800, 1000).faixa, 'abaixo');
  assert.equal(avaliarProposta(800, 1000).diferencaPct, -20);
  assert.equal(avaliarProposta(500, 1000).faixa, 'suspeito');
  assert.match(avaliarProposta(500, 1000).mensagem, /50% abaixo/);
});

test('valor digitado: formatos brasileiros e internacionais', () => {
  assert.equal(lerValor('1.234,56'), 1234.56);
  assert.equal(lerValor('R$ 2.500'), 2500);
  assert.equal(lerValor('1500'), 1500);
  assert.equal(lerValor('1234.5'), 1234.5);
  assert.equal(lerValor('999,9'), 999.9);
  assert.equal(lerValor('0'), null);
  assert.equal(lerValor('abc'), null);
});

test('alertas: só mensagens do contato, um por tipo, na ordem de gravidade', () => {
  const alertas = detectarAlertas([
    { autor: 'eu', texto: 'Posso pagar um sinal?' },
    { autor: 'contato', texto: 'Tenho outro interessado, só hoje esse preço.' },
    { autor: 'contato', texto: 'Me manda um PIX de reserva antes que eu separo pra você' },
    { autor: 'contato', texto: 'Faz o pix na conta da minha esposa' },
    { autor: 'contato', texto: 'Ela foi usada em mineração mas tá ótima, sem nota' },
  ]);
  assert.deepEqual(alertas.map((a) => a.id), ['adiantado', 'terceiro', 'pressa', 'sem-nota', 'mineracao']);
  assert.deepEqual(detectarAlertas([{ autor: 'contato', texto: 'Está disponível sim, com nota e garantia.' }]), []);
  // mensagem de sistema não dispara alerta; número diferente vem primeiro
  assert.deepEqual(detectarAlertas([{ autor: 'contato', tipo: 'sistema', texto: 'só hoje, sinal antes' }]), []);
  assert.deepEqual(alertasDoContato({ verificado: 'nao' }, [msg('1', 'a', '2026-12-18T10:00:00.000Z', { autor: 'contato', texto: 'só hoje' })]).map((a) => a.id), ['numero', 'pressa']);
  assert.deepEqual(alertasDoContato({ verificado: 'sim' }, []), []);
});

test('negociação: peças citadas e última proposta de cada uma', () => {
  const conversa: Mensagem[] = [
    msg('1', 'a', '2026-12-18T10:00:00.000Z', { tipo: 'produto', produtoId: 'gpu' }),
    msg('2', 'a', '2026-12-18T10:05:00.000Z', { tipo: 'proposta', produtoId: 'gpu', valor: 2000 }),
    msg('3', 'a', '2026-12-18T10:06:00.000Z', { tipo: 'proposta', produtoId: 'gpu', valor: 2200, autor: 'contato' }),
    msg('4', 'a', '2026-12-18T10:07:00.000Z', { tipo: 'lista', itens: ['cpu', 'gpu'], titulo: 'Carrinho' }),
  ];
  const r = pecasEmNegociacao(conversa);
  assert.deepEqual(r.map((p) => p.produtoId), ['gpu', 'cpu']);
  assert.deepEqual(r[0]!.ultimaProposta, { valor: 2200, autor: 'contato', em: '2026-12-18T10:06:00.000Z' });
  assert.equal(r[1]!.ultimaProposta, undefined);
  assert.equal(r[0]!.acordo, undefined);
});

test('negociação: proposta aceita pelos botões vira acordo; recusa desfaz', () => {
  const base: Mensagem[] = [
    msg('p1', 'a', '2026-12-18T10:00:00.000Z', { tipo: 'proposta', produtoId: 'gpu', valor: 2000 }),
    msg('r1', 'a', '2026-12-18T10:01:00.000Z', { tipo: 'resposta', autor: 'contato', respostaA: 'p1', aceite: true }),
  ];
  assert.deepEqual(pecasEmNegociacao(base)[0]!.acordo, { valor: 2000, em: '2026-12-18T10:01:00.000Z' });
  const recusa = [...base, msg('r2', 'a', '2026-12-18T10:02:00.000Z', { tipo: 'resposta', autor: 'contato', respostaA: 'p1', aceite: false })];
  assert.equal(pecasEmNegociacao(recusa)[0]!.acordo, undefined);
  assert.match(textoResposta(true, 2000, 'RX 9060 XT'), /^Aceitou a proposta de R\$\s2\.000,00 pela RX 9060 XT\.$/);
});

test('textos prontos e perguntas por categoria', () => {
  assert.match(textoProposta({ nome: 'RTX X', pix: 3000 }, 2500, 'eu'), /^Minha proposta pela RTX X: R\$\s2\.500,00 no PIX\.\nNova, na TechStore, ela sai por R\$\s3\.000,00\.$/);
  const lista = textoLista('Monte seu PC', [{ nome: 'A', pix: 100 }, { nome: 'B', pix: 50.5 }]);
  assert.match(lista, /^Monte seu PC: 2 peças\n• A — R\$\s100,00\n• B — R\$\s50,50\nTotal TechStore no PIX: R\$\s150,50$/);
  assert.match(textoProposta({ nome: 'RTX X', pix: 0 }, 2500, 'contato'), /^Contraproposta pela RTX X: R\$\s2\.500,00 no PIX\.$/);
  assert.equal(perguntasRapidas('placas-de-video')[0], 'Já foi usada em mineração?');
  assert.equal(perguntasRapidas(null)[0], 'Ainda está disponível?');
});
