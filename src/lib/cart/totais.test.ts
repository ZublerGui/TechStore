import { test } from 'node:test';
import assert from 'node:assert/strict';
import { totalDoCarrinho } from './totais.ts';
import type { MapaCarrinho } from './totais.ts';
import { adicionar, definirQtd, lerItens, serializarItens } from './store.ts';

const preco = (pix: number) => ({ pix, definidoEm: '2026-12-17' });
const mapa: MapaCarrinho = {
  a: {
    id: 'a', slug: 'a', nome: 'A', marca: 'x', modelo: 'A', categoria: 'processadores', indice: 100, preco: preco(699.9),
    specs: { categoria: 'processadores', socket: 'AM4', arquitetura: 'Zen 3', nucleos: 6, nucleosEficiencia: 0, threads: 12, baseGHz: 3.5, boostGHz: 4.4, cacheMB: 32, tdpW: 65, graficoIntegrado: null },
  },
  b: { id: 'b', slug: 'b', nome: 'B', marca: 'x', modelo: 'B', categoria: 'fontes', indice: 55, preco: preco(409.9), specs: { categoria: 'fontes', potenciaW: 550, eficiencia: '80 Plus Bronze', modular: 'nao', conector12V2x6: false } },
};

test('total do carrinho: soma unitário × quantidade no PIX e parcela em 10×', () => {
  const t = totalDoCarrinho([{ id: 'a', qtd: 2 }, { id: 'b', qtd: 1 }], mapa);
  assert.equal(t.linhas.length, 2);
  assert.equal(t.linhas[0]!.subtotal, 1399.8);
  assert.equal(t.total, 1809.7);
  assert.equal(t.prazo?.parcelas, 10);
  assert.ok(t.prazo!.total > t.total!, 'cartão custa mais que o PIX');
  assert.equal(t.descartados, 0);
});

test('carrinho vazio ou só com itens retirados do catálogo: total null (nunca R$ 0,00)', () => {
  assert.equal(totalDoCarrinho([], mapa).total, null);
  const r = totalDoCarrinho([{ id: 'zzz', qtd: 1 }], mapa);
  assert.equal(r.total, null);
  assert.equal(r.prazo, null);
  assert.equal(r.descartados, 1);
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

