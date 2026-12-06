import { test } from 'node:test';
import assert from 'node:assert/strict';
import { menorTotal, situacaoDoTotal, totaisPorLoja } from './totais.ts';
import type { MapaCarrinho } from './totais.ts';
import { adicionar, definirQtd, lerItens, serializarItens } from './store.ts';
import type { PrecoLoja } from '../catalog/types.ts';

const p = (loja: PrecoLoja['loja'], v: number | null, disp: PrecoLoja['disponibilidade'] = 'disponivel'): PrecoLoja => ({
  loja, precoPix: v, parcelado: null, url: v ? `https://x/${loja}` : null, verificadoEm: v ? '2026-12-05' : null,
  origem: v ? 'loja-navegador' : null, disponibilidade: v ? disp : 'nao-encontrado',
});
const mapa: MapaCarrinho = {
  a: { id: 'a', slug: 'a', nome: 'A', marca: 'x', modelo: 'A', specs: { categoria: 'processadores', socket: 'AM5', nucleos: 1, threads: 1, boostGHz: 1, tdpW: null }, categoria: 'processadores', precos: [p('KaBuM', 100), p('Terabyte', 90), p('Pichau', null)] },
  b: { id: 'b', slug: 'b', nome: 'B', marca: 'x', modelo: 'B', specs: { categoria: 'fontes', potenciaW: 500, eficiencia: '80+', modular: null, conector12V2x6: null }, categoria: 'fontes', precos: [p('KaBuM', 50), p('Terabyte', 40, 'esgotado'), p('Pichau', 60)] },
};

test('totais por loja: item sem preço deixa a loja incompleta', () => {
  const t = totaisPorLoja([{ id: 'a', qtd: 2 }, { id: 'b', qtd: 1 }], mapa);
  assert.equal(t[0]!.total, 250); assert.equal(t[0]!.completo, true);
  assert.equal(t[1]!.total, 180); assert.equal(t[1]!.completo, false); assert.equal(t[1]!.faltando, 1);
  assert.equal(t[2]!.completo, false);
});

test('menor total ignora esgotado e null', () => {
  const m = menorTotal([{ id: 'a', qtd: 1 }, { id: 'b', qtd: 2 }], mapa);
  assert.equal(m.total, 90 + 100);
  assert.equal(m.semPreco.length, 0);
  const vazio = menorTotal([{ id: 'zzz', qtd: 1 }], mapa);
  assert.equal(vazio.linhas.length, 0);
});

test('store: leitura defensiva e operações', () => {
  assert.deepEqual(lerItens('lixo'), []);
  assert.deepEqual(lerItens(JSON.stringify({ v: 2, itens: [] })), []);
  assert.deepEqual(lerItens(JSON.stringify({ v: 1, itens: [{ id: 'a', qtd: 2 }, { id: 'a', qtd: 1 }, { id: 3, qtd: 1 }, { id: 'c', qtd: 99 }] })), [{ id: 'a', qtd: 2 }, { id: 'c', qtd: 20 }]);
  let it = adicionar([], 'a'); it = adicionar(it, 'a');
  assert.deepEqual(it, [{ id: 'a', qtd: 2 }]);
  assert.deepEqual(definirQtd(it, 'a', 0), []);
  assert.deepEqual(lerItens(serializarItens(it)), it);
});

test('situação do total: sem preço nunca vira zero; parcial é incompleto N de M', () => {
  const t = totaisPorLoja([{ id: 'a', qtd: 1 }, { id: 'b', qtd: 1 }], mapa);
  assert.deepEqual(situacaoDoTotal(t[0]!), { tipo: 'completo', de: 2 });
  assert.deepEqual(situacaoDoTotal(t[1]!), { tipo: 'incompleto', com: 1, de: 2 });
  const so = totaisPorLoja([{ id: 'a', qtd: 1 }], mapa);
  assert.deepEqual(situacaoDoTotal(so[2]!), { tipo: 'sem-preco' });
  assert.deepEqual(situacaoDoTotal({ linhas: [] }), { tipo: 'sem-preco' });
});

test('total é null (nunca 0) sem nenhum preço; parcial soma só o que tem preço', () => {
  const so = totaisPorLoja([{ id: 'a', qtd: 1 }], mapa);
  assert.equal(so[2]!.total, null);
  assert.equal(so[2]!.completo, false);
  const par = totaisPorLoja([{ id: 'a', qtd: 1 }, { id: 'b', qtd: 1 }], mapa);
  assert.equal(par[1]!.total, 90);
  assert.equal(par[1]!.completo, false);
  assert.equal(par[1]!.faltando, 1);
  const semNada = menorTotal([{ id: 'b', qtd: 1 }], { b: { ...mapa.b!, precos: [p('KaBuM', null), p('Terabyte', 40, 'esgotado'), p('Pichau', null)] } });
  assert.equal(semNada.total, null);
  assert.equal(menorTotal([], mapa).total, null);
});
