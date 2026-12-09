// Regras de preço (C5, seção 8). Funções puras: sem I/O, sem astro:content.
import { LOJAS } from './types.ts';
import type { Loja, PrecoLoja, Produto } from './types.ts';

export const TEXTO_SEM_PRECO = 'preço não encontrado';
/** Acima disto (em dias) o preço ganha o selo "pode estar desatualizado". */
export const LIMITE_DESATUALIZADO_DIAS = 7;

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** `1299.99` → `R$ 1.299,99`. `null`/inválido → "preço não encontrado" (nunca exibe R$ 0,00). */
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

function diaUTC(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000;
}

/** Data de hoje (calendário local) como 'AAAA-MM-DD'. */
export function hojeISO(agora: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${p(agora.getMonth() + 1)}-${p(agora.getDate())}`;
}

/** Dias inteiros entre `verificadoEm` e `hoje`. `null` se não houver data. Nunca negativo. */
export function idadeDoPreco(verificadoEm: string | null | undefined, hoje: string = hojeISO()): number | null {
  if (!verificadoEm) return null;
  const a = diaUTC(verificadoEm);
  const b = diaUTC(hoje);
  if (a === null || b === null) return null;
  return Math.max(0, Math.round(b - a));
}

/** `true` se o preço tem mais de 7 dias (selo "pode estar desatualizado"). Sem data → `false` (não há o que carimbar). */
export function precoDesatualizado(verificadoEm: string | null | undefined, hoje: string = hojeISO()): boolean {
  const idade = idadeDoPreco(verificadoEm, hoje);
  return idade !== null && idade > LIMITE_DESATUALIZADO_DIAS;
}

/** Texto de origem ao lado da data. */
export function origemTexto(origem: PrecoLoja['origem']): string {
  switch (origem) {
    case 'agregador-meupc': return 'via meupc.net';
    case 'loja-cache': return 'cópia armazenada da loja';
    case 'loja-navegador': return 'direto da loja';
    case 'estimativa': return 'não confirmado na loja';
    default: return '';
  }
}

/** Frase obrigatória: "preço consultado em DD/MM/AAAA" (estimativa: "preço estimado em DD/MM/AAAA"). */
export function fraseConsulta(verificadoEm: string | null | undefined, origem?: PrecoLoja['origem']): string {
  const d = formatData(verificadoEm);
  return d ? `${origem === 'estimativa' ? 'preço estimado' : 'preço consultado'} em ${d}` : '';
}

/** Entrada elegível ao "menor preço": `disponivel` e PIX não nulo. */
export function elegivel(p: PrecoLoja): p is PrecoLoja & { precoPix: number } {
  return p.disponibilidade === 'disponivel' && p.precoPix !== null;
}

/**
 * Menor preço no PIX. Considera só `disponibilidade === 'disponivel'` e `precoPix !== null`.
 * Empate: vence a verificação mais recente; persistindo, a ordem KaBuM, Terabyte, Pichau.
 * Sem candidato → `null` (a UI mostra "preço não encontrado").
 */
export function menorPreco(produto: Pick<Produto, 'precos'>): (PrecoLoja & { precoPix: number }) | null {
  let melhor: (PrecoLoja & { precoPix: number }) | null = null;
  for (const p of produto.precos) {
    if (!elegivel(p)) continue;
    if (melhor === null || compara(p, melhor) < 0) melhor = p;
  }
  return melhor;
}

function compara(a: PrecoLoja & { precoPix: number }, b: PrecoLoja & { precoPix: number }): number {
  if (a.precoPix !== b.precoPix) return a.precoPix - b.precoPix;
  const da = a.verificadoEm ?? '';
  const db = b.verificadoEm ?? '';
  if (da !== db) return da > db ? -1 : 1;
  return LOJAS.indexOf(a.loja) - LOJAS.indexOf(b.loja);
}

/** Preço de uma loja específica. */
export function precoDaLoja(produto: Pick<Produto, 'precos'>, loja: Loja): PrecoLoja | undefined {
  return produto.precos.find((p) => p.loja === loja);
}
