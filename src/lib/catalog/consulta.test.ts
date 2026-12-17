import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscar, facetas, faixaDePreco, filtrar, normalizar, ordenar, porCategoria } from './consulta.ts';
import { todosProdutos } from './dados.ts';
import type { Produto } from './types.ts';

const preco = (pix: number) => ({ pix, definidoEm: '2026-12-17' });
const cpu = (id: string, marca: string, modelo: string, socket: 'AM4' | 'AM5', nucleos: number, v: number): Produto => ({
  id, slug: id, categoria: 'processadores', marca, modelo,
  specs: { categoria: 'processadores', socket, arquitetura: 'Zen 4', nucleos, nucleosEficiencia: 0, threads: nucleos * 2, baseGHz: 4, boostGHz: 5, cacheMB: 32, tdpW: null, graficoIntegrado: null },
  indice: v / 10, preco: preco(v), imagens: [], fontesSpecs: [],
});
const mb = (id: string, modelo: string, socket: 'AM4' | 'AM5'): Produto => ({
  id, slug: id, categoria: 'placas-mae', marca: 'ASUS', modelo,
  specs: { categoria: 'placas-mae', socket, chipset: 'B650', formato: 'ATX', memoria: 'DDR5', wifi: null },
  indice: 83, preco: preco(500), imagens: [], fontesSpecs: [],
});
const amostra: Produto[] = [
  cpu('a', 'AMD', 'Ryzen 5 7600', 'AM5', 6, 1200),
  cpu('b', 'AMD', 'Ryzen 7 5700X', 'AM4', 8, 900),
  cpu('c', 'Intel', 'Core i5 Pré-venda', 'AM5', 6, 1200),
  cpu('d', 'AMD', 'Ryzen 9 9900X', 'AM5', 12, 2400),
  mb('e', 'Prime São Paulo', 'AM5'),
];

test('normalizar remove acentos e caixa', () => {
  assert.equal(normalizar('  Placa-MÃE  Série Ç '), 'placa mae serie c');
});

test('porCategoria', () => {
  assert.equal(porCategoria(amostra, 'processadores').length, 4);
  assert.equal(porCategoria(amostra, 'placas-mae').length, 1);
  assert.equal(porCategoria(amostra, 'fontes').length, 0);
});

test('buscar ignora acento e caixa; todos os termos precisam casar', () => {
  assert.deepEqual(buscar(amostra, 'PLACA MAE').map((p) => p.id), ['e']);
  assert.deepEqual(buscar(amostra, 'sao paulo').map((p) => p.id), ['e']);
  assert.deepEqual(buscar(amostra, 'pre-venda').map((p) => p.id), ['c']);
  assert.deepEqual(buscar(amostra, 'ryzen 9').map((p) => p.id), ['d']);
  assert.deepEqual(buscar(amostra, 'ryzen xyz'), []);
  assert.deepEqual(buscar(amostra, '   '), []);
  assert.equal(buscar(amostra, 'amd', 2).length, 2);
});

test('filtrar: OU na faceta, E entre facetas, faixa de preço', () => {
  const cpus = porCategoria(amostra, 'processadores');
  assert.deepEqual(filtrar(cpus, { facetas: { socket: ['AM4'] } }).map((p) => p.id), ['b']);
  assert.deepEqual(filtrar(cpus, { facetas: { socket: ['AM4', 'AM5'], marca: ['AMD'] } }).map((p) => p.id), ['a', 'b', 'd']);
  assert.deepEqual(filtrar(cpus, { facetas: { nucleos: ['6'] } }).map((p) => p.id), ['a', 'c']);
  assert.deepEqual(filtrar(cpus, { precoMin: 1000, precoMax: 1500 }).map((p) => p.id), ['a', 'c']);
  assert.deepEqual(filtrar(cpus, { precoMax: 1000 }).map((p) => p.id), ['b']);
  assert.equal(filtrar(cpus, {}).length, 4);
  assert.equal(filtrar(cpus, { facetas: { socket: [] } }).length, 4, 'faceta vazia não filtra');
});

test('facetas: contagem disjuntiva e valor ativo', () => {
  const fs = facetas(amostra, 'processadores', { facetas: { socket: ['AM4'], marca: ['AMD'] } });
  const socket = fs.find((f) => f.chave === 'socket')!;
  // a contagem de "socket" ignora o próprio filtro de socket, mas respeita marca=AMD
  assert.deepEqual(socket.valores.map((v) => [v.valor, v.contagem, v.ativo]), [['AM4', 1, true], ['AM5', 2, false]]);
  const marca = fs.find((f) => f.chave === 'marca')!;
  // marca respeita socket=AM4: só a AMD b
  assert.deepEqual(marca.valores.map((v) => [v.valor, v.contagem]), [['AMD', 1], ['Intel', 0]]);
  const nucleos = fs.find((f) => f.chave === 'nucleos')!;
  assert.deepEqual(nucleos.valores.map((v) => v.valor), ['6', '8', '12'], 'ordem numérica');
});

test('ordenar: por preço; empate desempata por nome', () => {
  const cpus = porCategoria(amostra, 'processadores');
  assert.deepEqual(ordenar(cpus, 'menor-preco').map((p) => p.id), ['b', 'a', 'c', 'd']);
  assert.deepEqual(ordenar(cpus, 'maior-preco').map((p) => p.id), ['d', 'a', 'c', 'b']);
  assert.deepEqual(ordenar(cpus, 'nome').map((p) => p.id), ['a', 'b', 'd', 'c']);
  assert.deepEqual(cpus.map((p) => p.id), ['a', 'b', 'c', 'd'], 'não muta a entrada');
});

test('faixaDePreco', () => {
  assert.deepEqual(faixaDePreco(amostra, 'processadores'), { min: 900, max: 2400 });
  assert.equal(faixaDePreco(amostra, 'fontes'), null);
});

test('catálogo real: contagens por categoria e preço próprio em todos', () => {
  const todos = todosProdutos();
  const cont: Record<string, number> = {};
  for (const p of todos) cont[p.categoria] = (cont[p.categoria] ?? 0) + 1;
  assert.deepEqual(cont, {
    processadores: 86, 'placas-mae': 18, 'memoria-ram': 10, 'placas-de-video': 36, armazenamento: 8, fontes: 7, coolers: 7, gabinetes: 4,
  });
  for (const p of todos) assert.ok(p.preco.pix > 0 && p.preco.definidoEm === '2026-12-17', p.id);
});

test('catálogo real: busca sem acento acha "Placa-mãe" e RTX 5070', () => {
  const todos = todosProdutos();
  assert.ok(buscar(todos, 'placa mae asus').length > 0);
  assert.ok(buscar(todos, 'rtx 5070').every((p) => p.categoria === 'placas-de-video'));
  assert.equal(buscar(todos, '9800x3d')[0]?.id, 'amd-ryzen-7-9800x3d');
});
