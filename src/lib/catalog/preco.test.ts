import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBRL, formatData, idadeDoPreco, precoDesatualizado, menorPreco, fraseConsulta, origemTexto } from './preco.ts';
import type { PrecoLoja } from './types.ts';

const p = (loja: PrecoLoja['loja'], precoPix: number | null, extra: Partial<PrecoLoja> = {}): PrecoLoja => ({
  loja, precoPix, parcelado: null, url: precoPix === null ? null : 'https://exemplo.test/p', verificadoEm: precoPix === null ? null : '2026-12-05',
  origem: precoPix === null ? null : 'loja-navegador', disponibilidade: precoPix === null ? 'nao-encontrado' : 'disponivel', ...extra,
});
const NB = '\u00A0';

test('formatBRL formata em pt-BR e trata null', () => {
  assert.equal(formatBRL(1299.99), `R$${NB}1.299,99`);
  assert.equal(formatBRL(0.5), `R$${NB}0,50`);
  assert.equal(formatBRL(null), 'preço não encontrado');
  assert.equal(formatBRL(undefined), 'preço não encontrado');
  assert.equal(formatBRL(Number.NaN), 'preço não encontrado');
});

test('formatData: AAAA-MM-DD → DD/MM/AAAA', () => {
  assert.equal(formatData('2026-12-05'), '05/12/2026');
  assert.equal(formatData(null), '');
  assert.equal(formatData('lixo'), '');
  assert.equal(fraseConsulta('2026-12-05'), 'preço consultado em 05/12/2026');
  assert.equal(fraseConsulta(null), '');
});

test('idadeDoPreco e selo de mais de 7 dias', () => {
  assert.equal(idadeDoPreco('2026-12-05', '2026-12-05'), 0);
  assert.equal(idadeDoPreco('2026-12-05', '2026-12-12'), 7);
  assert.equal(idadeDoPreco('2026-10-14', '2026-12-05'), 52);
  assert.equal(idadeDoPreco('2026-12-10', '2026-12-05'), 0, 'nunca negativo');
  assert.equal(idadeDoPreco(null, '2026-12-05'), null);
  assert.equal(precoDesatualizado('2026-12-05', '2026-12-12'), false, '7 dias ainda é fresco');
  assert.equal(precoDesatualizado('2026-12-05', '2026-12-13'), true, '8 dias é desatualizado');
  assert.equal(precoDesatualizado(null, '2026-12-13'), false);
  assert.equal(idadeDoPreco('2026-02-27', '2026-03-01'), 2, 'virada de mês');
});

test('origemTexto', () => {
  assert.equal(origemTexto('agregador-meupc'), 'via meupc.net');
  assert.equal(origemTexto(null), '');
});

test('menorPreco ignora null, esgotado, indisponível e pré-venda', () => {
  const r = menorPreco({ precos: [
    p('KaBuM', 100, { disponibilidade: 'pre-venda' }),
    p('Terabyte', 90, { disponibilidade: 'esgotado' }),
    p('Pichau', 150),
  ] });
  assert.equal(r?.loja, 'Pichau');
});

test('menorPreco devolve null sem candidato', () => {
  assert.equal(menorPreco({ precos: [p('KaBuM', null), p('Terabyte', null), p('Pichau', null)] }), null);
  assert.equal(menorPreco({ precos: [p('KaBuM', 10, { disponibilidade: 'esgotado' })] }), null);
});

test('menorPreco: empate vence a verificação mais recente, depois a ordem das lojas', () => {
  const recente = menorPreco({ precos: [
    p('KaBuM', 100, { verificadoEm: '2026-12-01' }),
    p('Terabyte', 100, { verificadoEm: '2026-12-05' }),
  ] });
  assert.equal(recente?.loja, 'Terabyte');
  const ordem = menorPreco({ precos: [p('Pichau', 100), p('Terabyte', 100), p('KaBuM', 100)] });
  assert.equal(ordem?.loja, 'KaBuM');
});

test('menorPreco escolhe o menor valor', () => {
  const r = menorPreco({ precos: [p('KaBuM', 2289.99), p('Terabyte', 2999.99), p('Pichau', 2289.98)] });
  assert.equal(r?.loja, 'Pichau');
});
