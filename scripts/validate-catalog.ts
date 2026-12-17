// `npm run validate:catalog` — falha (exit 1) se algum produto violar o schema da seção 8 ou a precificação própria
// (índice ≠ specs, preço ≠ fórmula, produto mais fraco custando igual ou mais que um mais forte).
// Uso: node scripts/validate-catalog.ts [arquivo.json ...]   (sem argumentos valida src/content/produtos/*.json)
import { readdirSync, readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { avisosProvisorios, coerenciaDePrecos, duplicadosEntreArquivos, validarProdutos } from '../src/lib/catalog/validar.ts';
import type { Problema } from '../src/lib/catalog/validar.ts';
import { CATEGORIAS } from '../src/lib/catalog/types.ts';
import type { Categoria, Produto } from '../src/lib/catalog/types.ts';

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..');
const dirProdutos = resolve(raiz, 'src', 'content', 'produtos');

const args = process.argv.slice(2);
const estrito = !args.includes('--permissivo'); // estrito é o padrão desde o C4
const explicitos = args.filter((a) => !a.startsWith('--')).length > 0;
const arquivos = explicitos
  ? args.filter((a) => !a.startsWith('--')).map((a) => resolve(a))
  : CATEGORIAS.map((c) => resolve(dirProdutos, `${c}.json`));

const problemas: Problema[] = [];
const avisos: Problema[] = [];
const porArquivo: Record<string, { id: string; slug: string }[]> = {};
let total = 0;
const todos: Produto[] = [];
let schemaOk = true;
const contagem: string[] = [];

if (!explicitos) {
  const extras = readdirSync(dirProdutos).filter((f) => f.endsWith('.json') && !CATEGORIAS.includes(f.replace(/\.json$/, '') as Categoria));
  for (const f of extras) problemas.push({ arquivo: f, caminho: '', mensagem: 'arquivo não corresponde a uma das 8 categorias' });
}

for (const arq of arquivos) {
  const nome = basename(arq);
  let dados: unknown;
  try {
    dados = JSON.parse(readFileSync(arq, 'utf8'));
  } catch (e) {
    problemas.push({ arquivo: nome, caminho: '', mensagem: `não foi possível ler/parsear: ${(e as Error).message}` });
    continue;
  }
  const cat = nome.replace(/\.json$/, '') as Categoria;
  const doArquivo = validarProdutos(dados, nome, explicitos ? undefined : cat);
  if (doArquivo.length) schemaOk = false;
  else if (Array.isArray(dados)) todos.push(...(dados as Produto[]));
  problemas.push(...doArquivo);
  avisos.push(...avisosProvisorios(dados, nome));
  if (Array.isArray(dados)) {
    total += dados.length;
    contagem.push(`${nome}: ${dados.length}`);
    porArquivo[nome] = dados.map((d) => ({ id: String(d?.id), slug: String(d?.slug) }));
  }
}
problemas.push(...duplicadosEntreArquivos(porArquivo));
// Coerência de preço só faz sentido sobre o catálogo completo e válido (a trava de ordem compara a categoria inteira).
if (schemaOk && !explicitos) problemas.push(...coerenciaDePrecos(todos));

if (estrito) problemas.push(...avisos);
if (problemas.length) {
  console.error(`validate:catalog FALHOU (${problemas.length} problema(s)):`);
  for (const p of problemas) console.error(`  - ${p.arquivo} › ${p.caminho}: ${p.mensagem}`);
  process.exit(1);
}
for (const a of avisos) console.warn(`  aviso: ${a.arquivo} › ${a.caminho}: ${a.mensagem}`);
console.log(`validate:catalog OK — ${total} produtos (${contagem.join(', ')})`);
