import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, url, semBase } from './url.ts';

test('url() na raiz (sem BASE_URL fora do Vite) não muda o caminho', () => {
  assert.equal(BASE, '');
  assert.equal(url('/produto/x'), '/produto/x');
  assert.equal(url('/'), '/');
});

test('url() ignora caminhos relativos, âncoras e URLs de protocolo relativo', () => {
  assert.equal(url('#conteudo'), '#conteudo');
  assert.equal(url('https://www.kabum.com.br/'), 'https://www.kabum.com.br/');
  assert.equal(url('//cdn.exemplo.com/a.js'), '//cdn.exemplo.com/a.js');
});

test('semBase() na raiz devolve o pathname intacto', () => {
  assert.equal(semBase('/busca'), '/busca');
});
