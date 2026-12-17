// Coerência da precificação própria (pedido do dono, 17/12/2026): o preço reflete o que o produto entrega.
// Dentro de cada categoria, produto de índice menor NUNCA custa igual ou mais que um de índice maior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarCatalogo } from '../../../scripts/gerar-catalogo.ts';
import { todosProdutos, produtosDaCategoria } from './dados.ts';
import {
  REGRAS, arredondarPreco, indiceCalculado, indiceProcessador, inversoesDePreco, parcelamento, precoBase, tabelaDePrecos,
} from './precificacao.ts';
import { HOSTS_LOJA } from './schema.ts';
import { CATEGORIAS } from './types.ts';
import type { Categoria, Produto } from './types.ts';

const todos = todosProdutos();
const porId = (id: string): Produto => {
  const p = todos.find((x) => x.id === id);
  assert.ok(p, `produto ${id} deveria existir no catálogo`);
  return p;
};
const pix = (id: string) => porId(id).preco.pix;

test('ordem de preço segue o índice de desempenho em todas as categorias', () => {
  for (const c of CATEGORIAS) {
    const lista = [...produtosDaCategoria(c)].sort((a, b) => a.indice - b.indice);
    assert.ok(lista.length > 0, `${c} vazia`);
    for (let i = 1; i < lista.length; i++) {
      const [a, b] = [lista[i - 1]!, lista[i]!];
      if (a.indice < b.indice) assert.ok(a.preco.pix < b.preco.pix, `${c}: ${a.id} (índice ${a.indice}, R$ ${a.preco.pix}) deveria custar menos que ${b.id} (índice ${b.indice}, R$ ${b.preco.pix})`);
    }
  }
  assert.deepEqual(inversoesDePreco(todos), []);
});

test('exemplos do dono: mais fraco custa menos', () => {
  const pares: [string, string][] = [
    ['amd-ryzen-5-5600', 'amd-ryzen-5-7600x'],
    ['amd-ryzen-5-5500', 'amd-ryzen-5-5600'],
    ['amd-ryzen-7-5700x3d', 'amd-ryzen-7-5800x3d'],
    ['amd-ryzen-7-7800x3d', 'amd-ryzen-7-9800x3d'],
    ['intel-core-i5-12400f', 'intel-core-i5-14400f'],
    ['intel-core-i5-14600kf', 'intel-core-i5-14600k'],
    ['intel-core-i7-14700k', 'intel-core-i9-14900k'],
    ['intel-core-ultra-5-245k', 'intel-core-ultra-7-265k'],
    ['nvidia-geforce-rtx-4060', 'nvidia-geforce-rtx-4070'],
    ['nvidia-geforce-rtx-4060', 'nvidia-geforce-rtx-5060'],
    ['nvidia-geforce-rtx-5070', 'nvidia-geforce-rtx-5070-ti'],
    ['amd-radeon-rx-7600', 'amd-radeon-rx-7800-xt'],
    ['amd-radeon-rx-9060-xt-8gb', 'amd-radeon-rx-9060-xt-16gb'],
    ['intel-arc-b570', 'intel-arc-b580'],
  ];
  for (const [fraco, forte] of pares) {
    assert.ok(porId(fraco).indice < porId(forte).indice, `${fraco} deveria ter índice menor que ${forte}`);
    assert.ok(pix(fraco) < pix(forte), `${fraco} (R$ ${pix(fraco)}) deveria custar menos que ${forte} (R$ ${pix(forte)})`);
  }
});

test('o JSON é exatamente a saída do gerador (ninguém edita preço à mão)', () => {
  const gerado = gerarCatalogo();
  for (const c of CATEGORIAS) assert.deepEqual(produtosDaCategoria(c), gerado[c], `${c}.json difere de scripts/gerar-catalogo.ts`);
  const tabela = tabelaDePrecos(todos);
  for (const p of todos) {
    assert.equal(p.preco.pix, tabela.get(p.id), `${p.id}: preço fora da fórmula`);
    const calc = indiceCalculado(p.specs);
    if (REGRAS[p.categoria].calculado) assert.equal(p.indice, calc, `${p.id}: índice fora da fórmula`);
    else assert.equal(calc, null);
  }
});

test('índice de processador: Ryzen 5 5600 é a referência 100', () => {
  const s = porId('amd-ryzen-5-5600').specs;
  assert.equal(s.categoria, 'processadores');
  if (s.categoria === 'processadores') assert.equal(Math.round(indiceProcessador(s) * 10) / 10, 100);
  assert.equal(pix('amd-ryzen-5-5600'), 699.9);
});

test('fórmulas: exponencial dobra a cada D pontos; linear soma por ponto', () => {
  const f = REGRAS['placas-de-video'].forma;
  assert.equal(f.tipo, 'exponencial');
  if (f.tipo === 'exponencial') {
    assert.equal(precoBase('placas-de-video', f.indiceRef), f.precoRef);
    assert.ok(Math.abs(precoBase('placas-de-video', f.indiceRef + f.dobraACada) - 2 * f.precoRef) < 1e-6);
  }
  const l = REGRAS['memoria-ram'].forma;
  assert.equal(l.tipo, 'linear');
  if (l.tipo === 'linear') assert.equal(precoBase('memoria-ram', 100), l.fixo + 100 * l.porPonto);
  assert.equal(arredondarPreco(1234.5), 1229.9);
  assert.equal(arredondarPreco(3), 19.9);
});

test('trava de ordem: prêmio de plataforma nova nunca inverte a ordem', () => {
  const cpu = porId('amd-ryzen-5-7600').specs;
  const velho = { ...porId('amd-ryzen-5-5600').specs };
  // Mesmo índice ≈, mas o AM5 leva +4%: com índice menor, ele ainda precisa ficar abaixo do AM4 mais forte.
  const lista = [
    { id: 'am5-fraco', categoria: 'processadores' as Categoria, indice: 120, specs: cpu },
    { id: 'am4-forte', categoria: 'processadores' as Categoria, indice: 121, specs: velho },
  ];
  const t = tabelaDePrecos(lista);
  assert.ok(t.get('am5-fraco')! < t.get('am4-forte')!, JSON.stringify([...t]));
  assert.equal(t.get('am4-forte')! - t.get('am5-fraco')!, 10);
});

test('placas de vídeo: um produto por modelo de GPU, sem marca de fabricante de placa', () => {
  const gpus = produtosDaCategoria('placas-de-video');
  for (const g of gpus) assert.ok(['NVIDIA', 'AMD', 'Intel'].includes(g.marca), `${g.id}: marca ${g.marca}`);
  const chaves = gpus.map((g) => (g.specs.categoria === 'placas-de-video' ? `${g.specs.chip}|${g.specs.vramGB}` : ''));
  assert.equal(new Set(chaves).size, chaves.length, 'modelo de GPU repetido');
  for (const linha of [/RTX 30/, /RTX 40/, /RTX 50/, /RX 6\d/, /RX 7\d/, /RX 9\d/, /Arc A/, /Arc B/]) {
    assert.ok(gpus.some((g) => linha.test(g.modelo)), `falta a linha ${linha}`);
  }
});

test('processadores: AM4, AM5, Intel 12ª–14ª e Core Ultra 200S, com X3D', () => {
  const m = produtosDaCategoria('processadores').map((p) => p.modelo);
  for (const re of [/Ryzen \d 3\d{3}/, /Ryzen \d 5\d{3}/, /5\d00X3D/, /Ryzen \d 7\d{3}/, /Ryzen \d 8\d00G/, /Ryzen \d 9\d{3}/, /9\d00X3D/, /i\d-12\d{3}/, /i\d-13\d{3}/, /i\d-14\d{3}/, /Core Ultra \d 2\d5/, /K$/, /KF$/, /\dF$/]) {
    assert.ok(m.some((x) => re.test(x)), `falta processador ${re}`);
  }
});

test('coolers: poucas opções, de 3 a 5 a ar e de 3 a 5 water coolers', () => {
  const cs = produtosDaCategoria('coolers');
  const ar = cs.filter((c) => c.specs.categoria === 'coolers' && c.specs.tipo === 'air').length;
  const aio = cs.length - ar;
  assert.ok(ar >= 3 && ar <= 5, `air: ${ar}`);
  assert.ok(aio >= 3 && aio <= 5, `aio: ${aio}`);
});

test('nada de loja: sem fontes de loja e sem campos de preço de loja', () => {
  for (const p of todos) {
    for (const u of p.fontesSpecs) assert.ok(!HOSTS_LOJA.some((h) => u.includes(h)), `${p.id}: fonte de loja ${u}`);
    assert.equal((p as unknown as Record<string, unknown>).precos, undefined);
  }
});

test('parcelamento: 10× sem juros sobre o preço cheio (PIX com 10% de desconto)', () => {
  const p = parcelamento(699.9);
  assert.equal(p.parcelas, 10);
  assert.equal(p.valorParcela, 77.77);
  assert.equal(p.total, 777.7);
});
