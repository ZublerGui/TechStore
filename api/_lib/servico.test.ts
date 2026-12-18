import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Redis } from '@upstash/redis';
import { armazemRedis } from './servico.ts';

test('adaptador Redis: hgetall aceita a lista [campo, valor…] do Upstash e o objeto', async () => {
  const lista = armazemRedis({ hgetall: async () => ['nome', 'Gui', 'json', '{"a":1}'] } as unknown as Redis);
  assert.deepEqual(await lista.hgetall('k'), { nome: 'Gui', json: '{"a":1}' });
  const obj = armazemRedis({ hgetall: async () => ({ nome: 'Gui' }) } as unknown as Redis);
  assert.deepEqual(await obj.hgetall('k'), { nome: 'Gui' });
  const vazio = armazemRedis({ hgetall: async () => null } as unknown as Redis);
  assert.deepEqual(await vazio.hgetall('k'), {});
});
