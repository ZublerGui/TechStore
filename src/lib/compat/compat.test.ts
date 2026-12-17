import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checarSocket, checarMemoria, checarFonte, checarGpuGabinete, checarCoolerGabinete, checarSelecao, selecaoDeProdutos, statusGeral } from './index.ts';
import type { Produto, Specs } from '../catalog/types.ts';

const mk = (specs: Specs, id = 'x'): Produto => ({ id, slug: id, categoria: specs.categoria, marca: 'M', modelo: id, specs, indice: 100, preco: { pix: 100, definidoEm: '2026-12-17' }, imagens: [], fontesSpecs: [] });
const cpu = (socket: 'AM4' | 'AM5', tdpW: number | null = null) => mk({ categoria: 'processadores', socket, arquitetura: 'Zen 4', nucleos: 6, nucleosEficiencia: 0, threads: 12, baseGHz: 4, boostGHz: 5, cacheMB: 32, tdpW, graficoIntegrado: null }, 'cpu');
const placa = (socket: 'AM4' | 'AM5', memoria: 'DDR4' | 'DDR5') => mk({ categoria: 'placas-mae', socket, chipset: 'X', formato: 'ATX', memoria, wifi: null }, 'placa');
const ram = (tipo: 'DDR4' | 'DDR5') => mk({ categoria: 'memoria-ram', tipo, capacidadeGB: 16, modulos: 1, velocidadeMTs: 3200, cl: 16 }, 'ram');
const gpu = (o: Partial<Extract<Specs, { categoria: 'placas-de-video' }>> = {}) =>
  mk({ categoria: 'placas-de-video', chip: 'X', vramGB: 8, tipoMemoria: 'GDDR7', tgpW: null, comprimentoMm: null, fonteRecomendadaW: null, ...o }, 'gpu');
const fonte = (potenciaW: number) => mk({ categoria: 'fontes', potenciaW, eficiencia: 'Gold', modular: null, conector12V2x6: null }, 'fonte');
const gab = (gpuMaxMm: number | null, coolerMaxMm: number | null) => mk({ categoria: 'gabinetes', formato: 'Mid-Tower', gpuMaxMm, coolerMaxMm, fansInclusos: null }, 'gab');
const air = (alturaMm: number | null) => mk({ categoria: 'coolers', tipo: 'air', radiadorMm: null, alturaMm }, 'air');

test('socket', () => {
  assert.equal(checarSocket(cpu('AM5'), placa('AM5', 'DDR5')).status, 'compativel');
  const x = checarSocket(cpu('AM4'), placa('AM5', 'DDR5'));
  assert.equal(x.status, 'incompativel');
  assert.match(x.mensagem, /AM4.*AM5/);
});

test('memória DDR4/DDR5', () => {
  assert.equal(checarMemoria(placa('AM5', 'DDR5'), ram('DDR5')).status, 'compativel');
  assert.equal(checarMemoria(placa('AM4', 'DDR4'), ram('DDR5')).status, 'incompativel');
});

test('fonte: compatível, incompatível e não verificável', () => {
  assert.equal(checarFonte(gpu({ fonteRecomendadaW: 750 }), fonte(750)).status, 'compativel');
  assert.equal(checarFonte(gpu({ fonteRecomendadaW: 750 }), fonte(650)).status, 'incompativel');
  // (300 + 120) * 1,3 = 546
  assert.equal(checarFonte(gpu({ tgpW: 300 }), fonte(550), cpu('AM5', 120)).status, 'compativel');
  assert.equal(checarFonte(gpu({ tgpW: 300 }), fonte(500), cpu('AM5', 120)).status, 'incompativel');
  // vale a maior exigência
  assert.equal(checarFonte(gpu({ tgpW: 300, fonteRecomendadaW: 750 }), fonte(650), cpu('AM5', 120)).status, 'incompativel');
  // sem dados → nunca "compatível"
  const nv = checarFonte(gpu(), fonte(1000), cpu('AM5', 120));
  assert.equal(nv.status, 'nao-verificavel');
  assert.match(nv.mensagem, /não foi possível checar/);
  assert.equal(checarFonte(gpu({ tgpW: 300 }), fonte(1000), cpu('AM5', null)).status, 'nao-verificavel');
  assert.equal(checarFonte(gpu({ tgpW: 300 }), fonte(1000)).status, 'nao-verificavel');
});

test('GPU × gabinete', () => {
  assert.equal(checarGpuGabinete(gpu({ comprimentoMm: 303 }), gab(410, null)).status, 'compativel');
  assert.equal(checarGpuGabinete(gpu({ comprimentoMm: 410 }), gab(410, null)).status, 'compativel', 'igual cabe');
  assert.equal(checarGpuGabinete(gpu({ comprimentoMm: 411 }), gab(410, null)).status, 'incompativel');
  assert.equal(checarGpuGabinete(gpu({ comprimentoMm: null }), gab(410, null)).status, 'nao-verificavel');
  assert.equal(checarGpuGabinete(gpu({ comprimentoMm: 300 }), gab(null, null)).status, 'nao-verificavel');
});

test('cooler × gabinete', () => {
  assert.equal(checarCoolerGabinete(air(157), gab(null, 170)).status, 'compativel');
  assert.equal(checarCoolerGabinete(air(157), gab(null, 150)).status, 'incompativel');
  assert.equal(checarCoolerGabinete(air(null), gab(null, 170)).status, 'nao-verificavel');
  assert.equal(checarCoolerGabinete(air(157), gab(null, null)).status, 'nao-verificavel');
  const aio = mk({ categoria: 'coolers', tipo: 'aio', radiadorMm: 360, alturaMm: null }, 'aio');
  assert.equal(checarCoolerGabinete(aio, gab(null, 170)).status, 'nao-verificavel');
});

test('categoria errada é erro de programação', () => {
  assert.throws(() => checarSocket(placa('AM5', 'DDR5'), placa('AM5', 'DDR5')));
});

test('checarSelecao só roda regras com os dois lados e statusGeral pega o pior', () => {
  const s = selecaoDeProdutos([cpu('AM4'), placa('AM5', 'DDR5'), ram('DDR5'), gpu({ comprimentoMm: 300 }), gab(400, null)]);
  const rs = checarSelecao(s);
  assert.deepEqual(rs.map((x) => x.regra).sort(), ['gpu-gabinete', 'memoria', 'socket']);
  assert.equal(statusGeral(rs), 'incompativel');
  assert.equal(statusGeral([]), 'nao-verificavel');
  assert.equal(statusGeral(checarSelecao(selecaoDeProdutos([placa('AM5', 'DDR5'), ram('DDR5')]))), 'compativel');
  assert.equal(statusGeral(checarSelecao({ placaDeVideo: gpu(), gabinete: gab(400, null) })), 'nao-verificavel');
});
