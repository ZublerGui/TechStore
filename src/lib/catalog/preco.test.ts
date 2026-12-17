import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatBRL, formatData, frasePrazo, fraseTabela, precoPix } from './preco.ts';

const NB = '\u00A0';

test('formatBRL formata em pt-BR e trata null', () => {
  assert.equal(formatBRL(1299.99), `R$${NB}1.299,99`);
  assert.equal(formatBRL(0.5), `R$${NB}0,50`);
  assert.equal(formatBRL(null), 'preço indisponível');
  assert.equal(formatBRL(undefined), 'preço indisponível');
  assert.equal(formatBRL(Number.NaN), 'preço indisponível');
});

test('formatData: AAAA-MM-DD → DD/MM/AAAA', () => {
  assert.equal(formatData('2026-12-05'), '05/12/2026');
  assert.equal(formatData(null), '');
  assert.equal(formatData('lixo'), '');
});

test('frases de preço próprio: tabela e parcelamento', () => {
  assert.equal(fraseTabela('2026-12-17'), 'tabela TechStore de 17/12/2026');
  assert.equal(fraseTabela(null), '');
  // PIX = preço cheio com 10% de desconto → cheio = PIX ÷ 0,9, em 10× sem juros (parcela arredondada para cima)
  assert.equal(frasePrazo(899.9), `ou R$${NB}999,90 em 10× de R$${NB}99,99 sem juros`);
  assert.equal(precoPix({ preco: { pix: 699.9, definidoEm: '2026-12-17' } }), 699.9);
});
