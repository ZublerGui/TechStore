// L5 — índice de busca estático (build). Compacto: s slug, n nome, c categoria, k texto normalizado,
// p preço TechStore no PIX, i índice de desempenho.
import { ROTULO_CATEGORIA, normalizar, todosProdutos } from '../lib/catalog/index.ts';

export function GET() {
  const indice = todosProdutos().map((p) => {
    const s = p.specs as unknown as Record<string, unknown>;
    const extras = ['chip', 'chipset', 'socket', 'tipo', 'interface', 'formato', 'arquitetura'].map((k) => (typeof s[k] === 'string' ? (s[k] as string) : ''));
    return {
      s: p.slug,
      n: `${p.marca} ${p.modelo}`,
      c: p.categoria,
      k: normalizar([p.marca, p.modelo, p.codigoFabricante ?? '', ROTULO_CATEGORIA[p.categoria], ...extras].join(' ')),
      p: p.preco.pix,
      i: p.indice,
    };
  });
  return new Response(JSON.stringify(indice), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
