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

test('cruzam: X cruza, paralelas e pontas encostadas não', async () => {
  const { cruzam } = await import('./explode.ts');
  assert.equal(cruzam([0, 0], [10, 10], [0, 10], [10, 0]), true);
  assert.equal(cruzam([0, 0], [10, 0], [0, 5], [10, 5]), false);
  assert.equal(cruzam([0, 0], [10, 10], [10, 10], [20, 0]), false);
});

test('distribuirEtiquetas: linhas-guia sem cruzamento (etiquetas embaixo, peças em cima)', async () => {
  const { cruzam, distribuirEtiquetas } = await import('./explode.ts');
  // peças projetadas numa faixa de cima, em ordem embaralhada; etiquetas em 2 colunas × 4 linhas embaixo
  const alvos: [number, number][] = [[520, 120], [100, 160], [300, 90], [420, 200], [180, 110], [600, 150], [250, 210], [380, 140]];
  const origem = (_i: number, v: { lado: 'e' | 'd'; linha: number }): [number, number] => [v.lado === 'e' ? 300 : 400, 400 + v.linha * 50];
  const vagas = distribuirEtiquetas(alvos, origem);
  // cada vaga usada uma vez, 4 por coluna
  const chaves = new Set(vagas.map((v) => `${v.lado}${v.linha}`));
  assert.equal(chaves.size, 8);
  assert.equal(vagas.filter((v) => v.lado === 'e').length, 4);
  let cruz = 0;
  for (let a = 0; a < 8; a++) for (let b = a + 1; b < 8; b++) if (cruzam(origem(a, vagas[a]!), alvos[a]!, origem(b, vagas[b]!), alvos[b]!)) cruz++;
  assert.equal(cruz, 0);
});

test('distribuirEtiquetas: sem cruzamento possível na ordem natural, mantém 01–04 | 05–08', async () => {
  const { distribuirEtiquetas } = await import('./explode.ts');
  // peças já em leque: as da esquerda sobem para a esquerda, na mesma ordem das vagas
  const alvos: [number, number][] = [[100, 100], [120, 200], [140, 300], [160, 400], [900, 100], [880, 200], [860, 300], [840, 400]];
  const origem = (_i: number, v: { lado: 'e' | 'd'; linha: number }): [number, number] => [v.lado === 'e' ? 50 : 950, 100 + v.linha * 100];
  const vagas = distribuirEtiquetas(alvos, origem);
  assert.deepEqual(vagas.map((v) => `${v.lado}${v.linha}`), ['e0', 'e1', 'e2', 'e3', 'd0', 'd1', 'd2', 'd3']);
});

test('palco estreito: um só critério (stage via matchMedia e CSS do cap. 01 usam MQ_PALCO_ESTREITO)', async () => {
  const { readFile } = await import('node:fs/promises');
  const { MQ_PALCO_ESTREITO } = await import('../scripts/motion/banda.ts');
  const css = await readFile(new URL('../components/story/Cap01Explosao.astro', import.meta.url), 'utf8');
  const stage = await readFile(new URL('./stage.ts', import.meta.url), 'utf8');
  const explosao = await readFile(new URL('../scripts/motion/explosao.ts', import.meta.url), 'utf8');
  assert.ok(css.includes(`@media ${MQ_PALCO_ESTREITO}`), 'o CSS do palco usa a mesma media query');
  assert.ok(stage.includes('matchMedia(MQ_PALCO_ESTREITO)'), 'a stage decide pela mesma media query');
  assert.ok(explosao.includes('matchMedia(MQ_PALCO_ESTREITO)'), 'a faixa do poster (antes da stage) também');
  // nenhum corte paralelo em px na stage (innerWidth/clientWidth < 800 divergia da barra de rolagem)
  assert.doesNotMatch(stage, /(innerWidth|clientWidth|\bw)\s*<\s*800/);
});
