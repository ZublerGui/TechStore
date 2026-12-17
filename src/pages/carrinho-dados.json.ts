// Dados de preço dos produtos para o carrinho e o Monte seu PC (id → nome, specs, índice e preço próprio).
// O carrinho guarda só id e quantidade; todo preço exibido vem daqui (build).
import { todosProdutos } from '../lib/catalog/index.ts';
import type { MapaCarrinho } from '../lib/cart/totais.ts';

export function GET() {
  const mapa: MapaCarrinho = {};
  for (const p of todosProdutos()) {
    mapa[p.id] = { id: p.id, slug: p.slug, nome: `${p.marca} ${p.modelo}`, marca: p.marca, modelo: p.modelo, categoria: p.categoria, specs: p.specs, indice: p.indice, preco: p.preco };
  }
  return new Response(JSON.stringify(mapa), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
