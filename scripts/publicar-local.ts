/**
 * Copia o build (dist/) para a pasta que o servidor do PC serve, trocando de uma vez só:
 * o site no ar não fica quebrado durante um `npm run build` de desenvolvimento.
 * Uso: npm run publicar:local   (faz o build e chama este script)
 */
import { cpSync, existsSync, renameSync, rmSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const origem = resolve('dist');
const destino = resolve(process.env['SITE_DIR'] ?? join(process.env['LOCALAPPDATA'] ?? '.', 'TechStore', 'site'));
const novo = `${destino}.novo`;
const antigo = `${destino}.antigo`;

if (!existsSync(join(origem, 'index.html'))) {
  console.error('[publicar] dist/index.html não existe. O build falhou?');
  process.exit(1);
}
if (process.env['BASE_PATH'] && process.env['BASE_PATH'] !== '/') {
  console.error('[publicar] BASE_PATH está definido: este build é do GitHub Pages, não do PC.');
  process.exit(1);
}

mkdirSync(resolve(destino, '..'), { recursive: true });
rmSync(novo, { recursive: true, force: true });
cpSync(origem, novo, { recursive: true });
rmSync(antigo, { recursive: true, force: true });
if (existsSync(destino)) renameSync(destino, antigo);
renameSync(novo, destino);
rmSync(antigo, { recursive: true, force: true });
console.log(`[publicar] site publicado em ${destino}`);
