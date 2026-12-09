import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buscar, facetas, faixaDePreco, filtrar, normalizar, ordenar, porCategoria } from './consulta.ts';
import { menorPreco } from './preco.ts';
import { todosProdutos } from './dados.ts';
import type { PrecoLoja, Produto } from './types.ts';

const preco = (loja: PrecoLoja['loja'], v: number | null): PrecoLoja => ({
  loja, precoPix: v, parcelado: null, url: v === null ? null : 'https://exemplo.test', verificadoEm: v === null ? null : '2026-12-05',
  origem: v === null ? null : 'loja-navegador', disponibilidade: v === null ? 'nao-encontrado' : 'disponivel',
});
const cpu = (id: string, marca: string, modelo: string, socket: 'AM4' | 'AM5', nucleos: number, v: number | null): Produto => ({
  id, slug: id, categoria: 'processadores', marca, modelo,
  specs: { categoria: 'processadores', socket, nucleos, threads: nucleos * 2, boostGHz: 5, tdpW: null },
  precos: [preco('KaBuM', v), preco('Terabyte', null), preco('Pichau', null)], imagens: [], fontesSpecs: [],
});
const mb = (id: string, modelo: string, socket: 'AM4' | 'AM5'): Produto => ({
  id, slug: id, categoria: 'placas-mae', marca: 'ASUS', modelo,
  specs: { categoria: 'placas-mae', socket, chipset: 'B650', formato: 'ATX', memoria: 'DDR5', wifi: null },
  precos: [preco('KaBuM', 500), preco('Terabyte', null), preco('Pichau', null)], imagens: [], fontesSpecs: [],
});
const amostra: Produto[] = [
  cpu('a', 'AMD', 'Ryzen 5 7600', 'AM5', 6, 1200),
  cpu('b', 'AMD', 'Ryzen 7 5700X', 'AM4', 8, 900),
  cpu('c', 'Intel', 'Core i5 Pré-venda', 'AM5', 6, null),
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
  assert.deepEqual(filtrar(cpus, { precoMin: 1000, precoMax: 1500 }).map((p) => p.id), ['a']);
  assert.deepEqual(filtrar(cpus, { precoMin: 0 }).map((p) => p.id), ['a', 'b', 'd'], 'sem preço sai quando há faixa');
  assert.deepEqual(filtrar(cpus, { somenteComPreco: true }).map((p) => p.id), ['a', 'b', 'd']);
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

test('ordenar: preço nulo vai para o fim; empate desempata por nome', () => {
  const cpus = porCategoria(amostra, 'processadores');
  assert.deepEqual(ordenar(cpus, 'menor-preco').map((p) => p.id), ['b', 'a', 'd', 'c']);
  assert.deepEqual(ordenar(cpus, 'maior-preco').map((p) => p.id), ['d', 'a', 'b', 'c']);
  assert.deepEqual(ordenar(cpus, 'nome').map((p) => p.id), ['a', 'b', 'd', 'c']);
  assert.deepEqual(cpus.map((p) => p.id), ['a', 'b', 'c', 'd'], 'não muta a entrada');
});

test('faixaDePreco', () => {
  assert.deepEqual(faixaDePreco(amostra, 'processadores'), { min: 900, max: 2400 });
  assert.equal(faixaDePreco(amostra, 'fontes'), null);
});

test('catálogo real: 86 produtos, contagens por categoria do seed, 3 lojas cada', () => {
  const todos = todosProdutos();
  const cont: Record<string, number> = {};
  for (const p of todos) cont[p.categoria] = (cont[p.categoria] ?? 0) + 1;
  assert.deepEqual(cont, {
    processadores: 14, 'placas-mae': 16, 'memoria-ram': 11, 'placas-de-video': 22, armazenamento: 6, fontes: 6, coolers: 7, gabinetes: 4,
  });
  for (const p of todos) assert.equal(p.precos.length, 3, p.id);
});

test('catálogo real: busca sem acento acha "Placa-mãe" e RTX 5070', () => {
  const todos = todosProdutos();
  assert.ok(buscar(todos, 'placa mae asus').length > 0);
  assert.ok(buscar(todos, 'rtx 5070').every((p) => p.categoria === 'placas-de-video'));
  const m = menorPreco(todos.find((p) => p.slug === 'amd-ryzen-7-9800x3d')!);
  assert.equal(m?.precoPix, 2289.99);
});
