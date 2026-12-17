// Formatação e leitura de preço (seção 8, revisada em 17/12/2026). Funções puras: sem I/O, sem astro:content.
// O preço é próprio da TechStore (src/lib/catalog/precificacao.ts): não há loja, link externo nem "consultado em".
import { parcelamento } from './precificacao.ts';
import type { Produto } from './types.ts';

export const TEXTO_SEM_PRECO = 'preço indisponível';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** `1299.9` → `R$ 1.299,90`. `null`/inválido → "preço indisponível" (nunca exibe R$ 0,00). */
export function formatBRL(valor: number | null | undefined): string {
  if (valor === null || valor === undefined || !Number.isFinite(valor)) return TEXTO_SEM_PRECO;
  return brl.format(valor);
}

/** `'2026-12-05'` → `'05/12/2026'`. Não passa por `Date`, então não sofre com fuso. `null` → `''`. */
export function formatData(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** Preço à vista no PIX do produto. */
export function precoPix(produto: Pick<Produto, 'preco'>): number {
  return produto.preco.pix;
}

/** "ou R$ 1.388,78 em 10× de R$ 138,88 sem juros". */
export function frasePrazo(pix: number): string {
  const p = parcelamento(pix);
  return `ou ${formatBRL(p.total)} em ${p.parcelas}× de ${formatBRL(p.valorParcela)} sem juros`;
}

/** "tabela TechStore de 17/12/2026". */
export function fraseTabela(definidoEm: string | null | undefined): string {
  const d = formatData(definidoEm);
  return d ? `tabela TechStore de ${d}` : '';
}
