// L5 — índice de busca estático (build). Compacto: s slug, n nome, c categoria, k texto normalizado,
// p menor preço PIX (ou null), l loja do menor preço, d data da consulta ('AAAA-MM-DD').
import { ROTULO_CATEGORIA, menorPreco, normalizar, todosProdutos } from '../lib/catalog/index.ts';

export function GET() {
  const indice = todosProdutos().map((p) => {
    const s = p.specs as unknown as Record<string, unknown>;
    const extras = ['chip', 'chipset', 'socket', 'tipo', 'interface', 'formato'].map((k) => (typeof s[k] === 'string' ? (s[k] as string) : ''));
    const m = menorPreco(p);
    return {
      s: p.slug,
      n: `${p.marca} ${p.modelo}`,
      c: p.categoria,
      k: normalizar([p.marca, p.modelo, p.codigoFabricante ?? '', ROTULO_CATEGORIA[p.categoria], ...extras].join(' ')),
      p: m ? m.precoPix : null,
      l: m ? m.loja : null,
      d: m ? m.verificadoEm : null,
      ...(m?.origem === 'estimativa' ? { e: 1 } : {}),
    };
  });
  return new Response(JSON.stringify(indice), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
