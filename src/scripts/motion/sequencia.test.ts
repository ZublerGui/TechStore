import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cobrir, escolherConjunto, etapaAtual, indiceQuadro, quadroDisponivel, urlsQuadros } from './sequencia.ts';

test('conjunto: desktop só quando o palco usa os pixels', () => {
  assert.equal(escolherConjunto(1200, 1), 'd');
  assert.equal(escolherConjunto(800, 1), 'm');
  assert.equal(escolherConjunto(800, 2), 'd');
  assert.equal(escolherConjunto(400, 2), 'm');
  assert.equal(escolherConjunto(400, 3), 'm'); // DPR limitado a 2
});

test('URLs com 3 dígitos, um único formato', () => {
  const u = urlsQuadros('/sequences/montagem', 'm', 'avif', 90);
  assert.equal(u.length, 90);
  assert.equal(u[0], '/sequences/montagem/m/001.avif');
  assert.equal(u[89], '/sequences/montagem/m/090.avif');
  assert.ok(u.every((x) => x.endsWith('.avif')));
});

test('índice do quadro limitado e arredondado', () => {
  assert.equal(indiceQuadro(0, 90), 0);
  assert.equal(indiceQuadro(1, 90), 89);
  assert.equal(indiceQuadro(-0.2, 90), 0);
  assert.equal(indiceQuadro(1.5, 90), 89);
  assert.equal(indiceQuadro(0.5, 91), 45);
});

test('quadro disponível mais próximo', () => {
  const c = [true, false, false, true, false];
  assert.equal(quadroDisponivel(0, c), 0);
  assert.equal(quadroDisponivel(1, c), 0);
  assert.equal(quadroDisponivel(2, c), 3);
  assert.equal(quadroDisponivel(4, c), 3);
  assert.equal(quadroDisponivel(2, [false, false]), -1);
});

test('etapa atual segue as janelas da cena', () => {
  assert.equal(etapaAtual(0), 0);
  assert.equal(etapaAtual(0.27), 2);
  assert.equal(etapaAtual(1), 6);
});

test('cover centraliza e cobre', () => {
  const [x, y, w, h] = cobrir(1280, 720, 1000, 1000);
  assert.ok(w >= 1000 && h >= 1000);
  assert.equal(y, 0);
  assert.ok(x < 0);
});
