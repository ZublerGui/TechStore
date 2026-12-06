import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marcarSelosDesatualizados, SELETOR_SELO, ATRIBUTO_SELO } from './selo-desatualizado.ts';
import { LIMITE_DESATUALIZADO_DIAS } from '../../lib/catalog/preco.ts';

// DOM mínimo: só o que o helper usa (querySelectorAll + getAttribute + hidden).
interface SeloFalso { attrs: Record<string, string>; hidden: boolean; getAttribute(n: string): string | null }
function selo(verificadoEm: string, hidden = true): SeloFalso {
  return { attrs: { [ATRIBUTO_SELO]: verificadoEm }, hidden, getAttribute(n) { return this.attrs[n] ?? null; } };
}
function raiz(...selos: SeloFalso[]): ParentNode {
  return {
    querySelectorAll(sel: string) {
      assert.equal(sel, SELETOR_SELO);
      return selos;
    },
  } as unknown as ParentNode;
}

test('o limite da regra é 7 dias', () => {
  assert.equal(LIMITE_DESATUALIZADO_DIAS, 7);
});

test('preço de 05/12 ganha o selo no cliente depois de 12/12, mesmo com build de 05/12', () => {
  const a = selo('2026-12-05');
  assert.equal(marcarSelosDesatualizados(raiz(a), '2026-12-12'), 0, '7 dias: ainda não');
  assert.equal(a.hidden, true);
  assert.equal(marcarSelosDesatualizados(raiz(a), '2026-12-13'), 1, '8 dias: selo');
  assert.equal(a.hidden, false);
});

test('mesmo dia e datas futuras (relógio adiantado no catálogo) não ganham selo', () => {
  const hoje = selo('2026-12-06');
  const futuro = selo('2026-12-20');
  assert.equal(marcarSelosDesatualizados(raiz(hoje, futuro), '2026-12-06'), 0);
  assert.equal(hoje.hidden, true);
  assert.equal(futuro.hidden, true);
});

test('virada de mês e de ano contam dias de calendário', () => {
  const nov = selo('2026-11-28'); // 8 dias até 06/12
  const dez = selo('2026-12-30'); // 7 dias até 06/01
  marcarSelosDesatualizados(raiz(nov, dez), '2027-01-06');
  assert.equal(nov.hidden, false);
  assert.equal(dez.hidden, true);
  const dez2 = selo('2026-12-29'); // 8 dias até 06/01
  marcarSelosDesatualizados(raiz(dez2), '2027-01-06');
  assert.equal(dez2.hidden, false);
});

test('selo já visível no build nunca é escondido (relógio do cliente atrasado)', () => {
  const velho = selo('2026-10-11', false);
  assert.equal(marcarSelosDesatualizados(raiz(velho), '2026-01-01'), 1);
  assert.equal(velho.hidden, false);
});

test('data inválida ou vazia não revela o selo', () => {
  const vazio = selo('');
  const lixo = selo('ontem');
  assert.equal(marcarSelosDesatualizados(raiz(vazio, lixo), '2026-12-31'), 0);
  assert.equal(vazio.hidden, true);
  assert.equal(lixo.hidden, true);
});

test('sem selos na página: retorna 0', () => {
  assert.equal(marcarSelosDesatualizados(raiz(), '2026-12-06'), 0);
});
