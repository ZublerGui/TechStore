import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dprLimitado, fases, ndcParaTela, progressoParte, suave, vetorExplosao } from './explode.ts';

const quase = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≉ ${b}`);

test('vetor de explosão = (centro da peça − centro do modelo) normalizado', () => {
  const v = vetorExplosao([3, 4, 0], [0, 0, 0], [1, 1, 1]);
  quase(v[0], 0.6);
  quase(v[1], 0.8);
  quase(Math.hypot(...v), 1);
});

test('peso por eixo favorece a pilha em Z', () => {
  const semPeso = vetorExplosao([9, 0, 2], [0, 0, 0], [1, 1, 1]);
  const comPeso = vetorExplosao([9, 0, 2], [0, 0, 0]);
  assert.ok(comPeso[2] > semPeso[2]);
  quase(Math.hypot(...comPeso), 1);
});

test('peça no centro usa o vetor reserva', () => {
  assert.deepEqual(vetorExplosao([1, 1, 1], [1, 1, 1]), [0, 0, 1]);
});

test('suave e progressoParte ficam em [0, 1] e respeitam o atraso', () => {
  assert.equal(suave(-1), 0);
  assert.equal(suave(2), 1);
  quase(suave(0.5), 0.5);
  assert.equal(progressoParte(0.1, 0.2, 0.5), 0);
  assert.equal(progressoParte(0.9, 0.2, 0.5), 1);
  assert.equal(progressoParte(0.3, 0.3, 0), 1);
});

test('fases: começa montada, termina explodida, clímax no meio-fim', () => {
  const ini = fases(0);
  const fim = fases(1);
  assert.equal(ini.explosao, 0);
  assert.equal(ini.climax, 0);
  assert.equal(fim.explosao, 1);
  assert.ok(fases(0.82).climax > 0.95);
  assert.ok(fim.climax < 0.5);
});

test('NDC → pixels', () => {
  assert.deepEqual(ndcParaTela(0, 0, 800, 600), [400, 300]);
  assert.deepEqual(ndcParaTela(-1, 1, 800, 600), [0, 0]);
  assert.deepEqual(ndcParaTela(1, -1, 800, 600), [800, 600]);
});

test('DPR limitado: 1,5 no mobile, 2 no desktop, × fator', () => {
  assert.equal(dprLimitado(3, true), 1.5);
  assert.equal(dprLimitado(3, false), 2);
  assert.equal(dprLimitado(1, false), 1);
  quase(dprLimitado(2, false, 0.8), 1.6);
  assert.equal(dprLimitado(1, false, 0.5), 0.75);
});
