import { test } from 'node:test';
import assert from 'node:assert/strict';
import { todosProdutos } from '../catalog/dados.ts';
import type { Peca } from './regras.ts';
import { ETAPAS_PECAS, lerEscolhas, opcoesDaEtapa, proximaPendente, revalidar, SOCKETS, totalDaMontagem } from './regras.ts';

const pecas: Peca[] = todosProdutos();
const porId = new Map(pecas.map((p) => [p.id, p]));
const socket = (p: Peca) => (p.specs.categoria === 'processadores' || p.specs.categoria === 'placas-mae' ? p.specs.socket : null);

test('as etapas seguem as 8 categorias, cada uma uma vez', () => {
  assert.equal(new Set(ETAPAS_PECAS.map((e) => e.categoria)).size, 8);
});

test('processador: só os soquetes da plataforma escolhida', () => {
  for (const plataforma of ['amd', 'intel'] as const) {
    const { opcoes } = opcoesDaEtapa('processadores', pecas, { plataforma, pecas: {} }, porId);
    assert.ok(opcoes.length > 0);
    for (const o of opcoes) assert.ok(SOCKETS[plataforma].includes(socket(o.peca)!));
  }
});

test('placa-mãe: some a de outro soquete; ordem por menor preço, sem preço por último', () => {
  const cpu = pecas.find((p) => p.specs.categoria === 'processadores')!;
  const { opcoes, ocultas } = opcoesDaEtapa('placas-mae', pecas, { plataforma: null, pecas: { processadores: cpu.id } }, porId);
  for (const o of opcoes) assert.equal(socket(o.peca), socket(cpu));
  assert.equal(opcoes.length + ocultas, pecas.filter((p) => p.categoria === 'placas-mae').length);
  const precos = opcoes.map((o) => o.menor?.precoPix ?? Infinity);
  assert.deepEqual(precos, [...precos].sort((a, b) => a - b));
});

test('trocar o processador por outro soquete desfaz a placa-mãe incompatível', () => {
  const cpus = pecas.filter((p) => p.specs.categoria === 'processadores');
  const a = cpus[0]!;
  const b = cpus.find((p) => socket(p) !== socket(a))!;
  const mb = pecas.find((p) => p.specs.categoria === 'placas-mae' && socket(p) === socket(a))!;
  const r = revalidar({ plataforma: null, pecas: { processadores: b.id, 'placas-mae': mb.id } }, porId);
  assert.equal(r.pecas.processadores, b.id);
  assert.equal('placas-mae' in r.pecas, false);
});

test('pular só vale em etapa opcional; total soma o menor preço e lista quem não tem preço', () => {
  const r = revalidar({ plataforma: null, pecas: { 'placas-de-video': null, processadores: null } }, porId);
  assert.equal(r.pecas['placas-de-video'], null);
  assert.equal('processadores' in r.pecas, false);
  const cpu = pecas.find((p) => p.specs.categoria === 'processadores')!;
  const t = totalDaMontagem({ processadores: cpu.id, 'placas-de-video': null }, porId);
  assert.equal(t.comPreco + t.semPreco.length, 1);
  assert.equal(proximaPendente({ processadores: cpu.id }), 1);
});

test('lerEscolhas ignora lixo', () => {
  assert.deepEqual(lerEscolhas('{"plataforma":"x","pecas":{"processadores":3,"coolers":null}}'), { plataforma: null, pecas: { coolers: null } });
  assert.deepEqual(lerEscolhas('não é json'), { plataforma: null, pecas: {} });
});
