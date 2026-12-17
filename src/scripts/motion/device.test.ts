import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avaliarAparelho } from './device.ts';

const forte = { reduzirMovimento: false, nucleos: 8, memoriaGB: 8 };

test('aparelho capaz → completo', () => {
  assert.deepEqual(avaliarAparelho(forte), { lite: false, motivos: [] });
});

test('cada sinal sozinho rebaixa para lite', () => {
  assert.deepEqual(avaliarAparelho({ ...forte, reduzirMovimento: true }).motivos, ['reduzir-movimento']);
  assert.deepEqual(avaliarAparelho({ ...forte, nucleos: 2 }).motivos, ['poucos-nucleos']);
  assert.deepEqual(avaliarAparelho({ ...forte, memoriaGB: 2 }).motivos, ['pouca-memoria']);
});

test('celular comum anima (16/12/2026): 4 núcleos e 4 GB não rebaixam; 2 GB rebaixa', () => {
  assert.equal(avaliarAparelho({ ...forte, nucleos: 4, memoriaGB: 4 }).lite, false);
  assert.equal(avaliarAparelho({ ...forte, nucleos: 3 }).lite, false);
  assert.equal(avaliarAparelho({ ...forte, memoriaGB: 1 }).lite, true);
  assert.equal(avaliarAparelho({ ...forte, memoriaGB: 0.5 }).lite, true);
});

test('Safari/Firefox (sem deviceMemory): núcleos não confiáveis são ignorados (iOS informa 2)', () => {
  assert.equal(avaliarAparelho({ reduzirMovimento: false, nucleos: 2, memoriaGB: undefined }).lite, false);
  assert.equal(avaliarAparelho({ reduzirMovimento: false, nucleos: undefined, memoriaGB: undefined }).lite, false);
});

test('vários motivos ao mesmo tempo', () => {
  const r = avaliarAparelho({ reduzirMovimento: true, nucleos: 2, memoriaGB: 1 });
  assert.equal(r.lite, true);
  assert.equal(r.motivos.length, 3);
});

test('renderizador por software não conta como GPU (fallback para o poster)', async () => {
  const { ehRenderizadorSoftware } = await import('./device.ts');
  assert.equal(ehRenderizadorSoftware('ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)'), true);
  assert.equal(ehRenderizadorSoftware('llvmpipe (LLVM 15.0.7, 256 bits)'), true);
  assert.equal(ehRenderizadorSoftware('ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11)'), true);
  assert.equal(ehRenderizadorSoftware('Apple GPU'), false);
  assert.equal(ehRenderizadorSoftware('Adreno (TM) 640'), false);
  assert.equal(ehRenderizadorSoftware('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0)'), false);
});
