import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarAparelho } from './device.ts';

const forte = { estreito: false, reduzirMovimento: false, nucleos: 8, memoriaGB: 8 };

test('aparelho capaz → completo', () => {
  assert.deepEqual(avaliarAparelho(forte), { lite: false, motivos: [] });
});

test('cada sinal sozinho rebaixa para lite', () => {
  assert.deepEqual(avaliarAparelho({ ...forte, estreito: true }).motivos, ['estreito']);
  assert.deepEqual(avaliarAparelho({ ...forte, reduzirMovimento: true }).motivos, ['reduzir-movimento']);
  assert.deepEqual(avaliarAparelho({ ...forte, nucleos: 4 }).motivos, ['poucos-nucleos']);
  assert.deepEqual(avaliarAparelho({ ...forte, memoriaGB: 4 }).motivos, ['pouca-memoria']);
});

test('limites: 5 núcleos e 8 GB não rebaixam; 4 e 4 rebaixam', () => {
  assert.equal(avaliarAparelho({ ...forte, nucleos: 5 }).lite, false);
  assert.equal(avaliarAparelho({ ...forte, memoriaGB: 2 }).lite, true);
});

test('sinal ausente (Firefox/Safari sem deviceMemory) não rebaixa', () => {
  assert.equal(avaliarAparelho({ estreito: false, reduzirMovimento: false, nucleos: undefined, memoriaGB: undefined }).lite, false);
});

test('vários motivos ao mesmo tempo', () => {
  const r = avaliarAparelho({ estreito: true, reduzirMovimento: true, nucleos: 2, memoriaGB: 1 });
  assert.equal(r.lite, true);
  assert.equal(r.motivos.length, 4);
});

test('estreito (Fase 3): toque ≤ 768 px ou qualquer aparelho ≤ 599 px; mouse em 600–768 px anima', async () => {
  const { ehEstreito, MQ_ESTREITO } = await import('./device.ts');
  assert.equal(ehEstreito(390, true), true);
  assert.equal(ehEstreito(768, true), true);
  assert.equal(ehEstreito(769, true), false);
  assert.equal(ehEstreito(599, false), true);
  assert.equal(ehEstreito(600, false), false);
  assert.equal(ehEstreito(768, false), false);
  assert.equal(ehEstreito(1024, false), false);
  // a media query cobre os mesmos três casos
  assert.match(MQ_ESTREITO, /\(max-width: 768px\) and \(pointer: coarse\)/);
  assert.match(MQ_ESTREITO, /\(max-width: 768px\) and \(hover: none\)/);
  assert.match(MQ_ESTREITO, /\(max-width: 599px\)/);
});
