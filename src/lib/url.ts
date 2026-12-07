/**
 * Caminhos internos com o `base` do Astro (GitHub Pages publica em /TechStore/; local e túnel na raiz).
 * Vite troca `import.meta.env.BASE_URL` no build (servidor e navegador); no `node --test` ele não existe → raiz.
 */
let bruto = '/';
try {
  bruto = import.meta.env.BASE_URL ?? '/';
} catch {
  bruto = '/';
}

/** Prefixo sem barra final: '' na raiz, '/TechStore' no Pages. */
export const BASE = bruto.replace(/\/+$/, '');

/** '/produto/x' → '/TechStore/produto/x'. Só mexe em caminhos que começam com uma barra. */
export const url = (caminho: string): string => {
  if (!caminho.startsWith('/') || caminho.startsWith('//')) return caminho;
  if (BASE && (caminho === BASE || caminho.startsWith(`${BASE}/`))) return caminho;
  return `${BASE}${caminho}`;
};

/** Inverso de `url()`: tira o prefixo de um pathname ('/TechStore/busca' → '/busca'). */
export const semBase = (pathname: string): string =>
  BASE && (pathname === BASE || pathname.startsWith(`${BASE}/`)) ? pathname.slice(BASE.length) || '/' : pathname;
