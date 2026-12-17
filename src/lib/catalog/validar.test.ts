import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarProdutos } from './validar.ts';

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..', '..', '..');
const fx = (n: string) => resolve(raiz, 'scripts', 'fixtures', `${n}.json`);
const lerFx = (n: string): unknown => JSON.parse(readFileSync(fx(n), 'utf8'));

test('fixture válida passa', () => {
  assert.deepEqual(validarProdutos(lerFx('valido'), 'valido.json'), []);
});

const casos: [string, RegExp][] = [
  ['invalido-sem-preco', /preco/],
  ['invalido-preco-zero', /pix|>0|too small|positive/i],
  ['invalido-data-fora-do-formato', /AAAA-MM-DD/],
  ['invalido-preco-de-loja', /precos|unrecognized|chave|key/i],
  ['invalido-fonte-de-loja', /loja/],
  ['invalido-spec-fora-do-schema', /socket|nucleos|Invalid|expected/i],
  ['invalido-tgp-sem-fonte-oficial', /URL oficial/],
];
for (const [nome, re] of casos) {
  test(`fixture ${nome} é rejeitada`, () => {
    const p = validarProdutos(lerFx(nome), `${nome}.json`);
    assert.ok(p.length > 0, 'deveria ter problemas');
    assert.match(p.map((x) => `${x.caminho} ${x.mensagem}`).join('\n'), re);
  });
  test(`validate:catalog sai com código 1 para ${nome}`, () => {
    const r = spawnSync(process.execPath, [resolve(raiz, 'scripts', 'validate-catalog.ts'), fx(nome)], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stdout + r.stderr);
  });
}

test('toda fixture inválida está coberta pelos testes', () => {
  const todas = readdirSync(resolve(raiz, 'scripts', 'fixtures')).filter((f) => f.startsWith('invalido-')).map((f) => f.replace('.json', ''));
  assert.deepEqual(todas.sort(), casos.map(([n]) => n).sort());
});

test('catálogo real passa no validate:catalog', () => {
  const r = spawnSync(process.execPath, [resolve(raiz, 'scripts', 'validate-catalog.ts')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
});
