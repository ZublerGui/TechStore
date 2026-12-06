// Dados de preço dos produtos para o carrinho (id → nome + 3 preços com url/data/origem).
// O carrinho guarda só id e quantidade; todo preço exibido vem daqui (build) com sua fonte.
import { todosProdutos } from '../lib/catalog/index.ts';
import type { MapaCarrinho } from '../lib/cart/totais.ts';

export function GET() {
  const mapa: MapaCarrinho = {};
  for (const p of todosProdutos()) {
    mapa[p.id] = { id: p.id, slug: p.slug, nome: `${p.marca} ${p.modelo}`, marca: p.marca, modelo: p.modelo, categoria: p.categoria, specs: p.specs, precos: p.precos };
  }
  return new Response(JSON.stringify(mapa), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
