// Consultas sobre o catálogo (C5): listagem, facetas, filtros, busca e ordenação. Funções puras.
import { menorPreco } from './preco.ts';
import type { Categoria, Produto } from './types.ts';

export const ROTULO_CATEGORIA: Record<Categoria, string> = {
  processadores: 'Processadores',
  'placas-mae': 'Placas-mãe',
  'memoria-ram': 'Memória RAM',
  'placas-de-video': 'Placas de vídeo',
  armazenamento: 'Armazenamento',
  fontes: 'Fontes',
  coolers: 'Coolers',
  gabinetes: 'Gabinetes',
};

/** Normaliza para comparação: minúsculas, sem acentos, só alfanumérico separado por espaço. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function porCategoria(produtos: readonly Produto[], categoria: Categoria): Produto[] {
  return produtos.filter((p) => p.categoria === categoria);
}

// ---- facetas ---------------------------------------------------------------------------------

export interface DefFaceta { chave: string; rotulo: string; sufixo?: string }

/** Facetas por categoria (a ordem é a ordem de exibição). Valores sempre texto, na URL e na UI. */
export const FACETAS: Record<Categoria, readonly DefFaceta[]> = {
  processadores: [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'socket', rotulo: 'Soquete' }, { chave: 'nucleos', rotulo: 'Núcleos' }],
  'placas-mae': [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'socket', rotulo: 'Soquete' }, { chave: 'chipset', rotulo: 'Chipset' }, { chave: 'formato', rotulo: 'Formato' }, { chave: 'memoria', rotulo: 'Memória' }],
  'memoria-ram': [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'tipo', rotulo: 'Tipo' }, { chave: 'capacidadeGB', rotulo: 'Capacidade', sufixo: ' GB' }, { chave: 'velocidadeMTs', rotulo: 'Velocidade', sufixo: ' MT/s' }],
  'placas-de-video': [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'chip', rotulo: 'Chip' }, { chave: 'vramGB', rotulo: 'VRAM', sufixo: ' GB' }],
  armazenamento: [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'interface', rotulo: 'Interface' }, { chave: 'capacidadeGB', rotulo: 'Capacidade', sufixo: ' GB' }],
  fontes: [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'potenciaW', rotulo: 'Potência', sufixo: ' W' }, { chave: 'eficiencia', rotulo: 'Eficiência' }],
  coolers: [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'tipo', rotulo: 'Tipo' }],
  gabinetes: [{ chave: 'marca', rotulo: 'Marca' }, { chave: 'formato', rotulo: 'Formato' }],
};

/** Valor (como texto) de uma faceta num produto; `null` se não se aplica. */
export function valorFaceta(produto: Produto, chave: string): string | null {
  if (chave === 'marca') return produto.marca;
  const v = (produto.specs as unknown as Record<string, unknown>)[chave];
  if (v === null || v === undefined) return null;
  return String(v);
}

export interface Filtros {
  /** chave da faceta → valores aceitos. Dentro da mesma faceta é OU; entre facetas é E. */
  facetas?: Record<string, readonly string[]>;
  /** Faixa do menor preço (reais, inclusiva). Produto sem preço disponível sai se houver faixa. */
  precoMin?: number;
  precoMax?: number;
  /** Só produtos com `menorPreco` não nulo. */
  somenteComPreco?: boolean;
}

function passa(produto: Produto, f: Filtros, ignorar?: string): boolean {
  for (const [chave, aceitos] of Object.entries(f.facetas ?? {})) {
    if (chave === ignorar || aceitos.length === 0) continue;
    const v = valorFaceta(produto, chave);
    if (v === null || !aceitos.includes(v)) return false;
  }
  const temFaixa = f.precoMin !== undefined || f.precoMax !== undefined;
  if (temFaixa || f.somenteComPreco) {
    const m = menorPreco(produto);
    if (m === null) return false;
    if (f.precoMin !== undefined && m.precoPix < f.precoMin) return false;
    if (f.precoMax !== undefined && m.precoPix > f.precoMax) return false;
  }
  return true;
}

export function filtrar(produtos: readonly Produto[], filtros: Filtros = {}): Produto[] {
  return produtos.filter((p) => passa(p, filtros));
}

export interface ValorFaceta { valor: string; rotulo: string; contagem: number; ativo: boolean }
export interface FacetaCalculada { chave: string; rotulo: string; valores: ValorFaceta[] }

function ordemValor(a: string, b: string): number {
  const na = Number(a);
  const nb = Number(b);
  return Number.isFinite(na) && Number.isFinite(nb) ? na - nb : a.localeCompare(b, 'pt-BR');
}

/**
 * Facetas da categoria com contagens. Faceta disjuntiva: a contagem de cada faceta ignora o filtro
 * da própria faceta (assim o usuário vê quanto ganha ao marcar mais um valor) e respeita os demais.
 * Valores com contagem 0 continuam listados se estiverem ativos ou existirem na categoria.
 */
export function facetas(produtos: readonly Produto[], categoria: Categoria, filtros: Filtros = {}): FacetaCalculada[] {
  const base = porCategoria(produtos, categoria);
  return FACETAS[categoria].map((def) => {
    const ativos = filtros.facetas?.[def.chave] ?? [];
    const contagens = new Map<string, number>();
    for (const p of base) {
      const v = valorFaceta(p, def.chave);
      if (v !== null && !contagens.has(v)) contagens.set(v, 0);
    }
    for (const p of base) {
      const v = valorFaceta(p, def.chave);
      if (v !== null && passa(p, filtros, def.chave)) contagens.set(v, (contagens.get(v) ?? 0) + 1);
    }
    const valores = [...contagens.entries()]
      .sort(([a], [b]) => ordemValor(a, b))
      .map(([valor, contagem]) => ({ valor, rotulo: `${valor}${def.sufixo ?? ''}`, contagem, ativo: ativos.includes(valor) }));
    return { chave: def.chave, rotulo: def.rotulo, valores };
  });
}

/** Menor e maior "menor preço" da categoria (para o controle de faixa). `null` se ninguém tem preço. */
export function faixaDePreco(produtos: readonly Produto[], categoria: Categoria): { min: number; max: number } | null {
  const precos = porCategoria(produtos, categoria).map((p) => menorPreco(p)?.precoPix).filter((v): v is number => v !== undefined);
  return precos.length ? { min: Math.min(...precos), max: Math.max(...precos) } : null;
}

// ---- ordenação -------------------------------------------------------------------------------

export type Ordem = 'menor-preco' | 'maior-preco' | 'nome';

/** Ordena sem mutar. Produto sem preço disponível vai sempre para o fim nas ordens por preço. */
export function ordenar(produtos: readonly Produto[], ordem: Ordem): Produto[] {
  const nome = (p: Produto) => `${p.marca} ${p.modelo}`;
  const cmpNome = (a: Produto, b: Produto) => nome(a).localeCompare(nome(b), 'pt-BR', { numeric: true });
  return [...produtos].sort((a, b) => {
    if (ordem === 'nome') return cmpNome(a, b);
    const pa = menorPreco(a)?.precoPix ?? null;
    const pb = menorPreco(b)?.precoPix ?? null;
    if (pa === null && pb === null) return cmpNome(a, b);
    if (pa === null) return 1;
    if (pb === null) return -1;
    if (pa === pb) return cmpNome(a, b);
    return ordem === 'menor-preco' ? pa - pb : pb - pa;
  });
}

// ---- busca -----------------------------------------------------------------------------------

function textoBuscavel(p: Produto): string {
  const s = p.specs as unknown as Record<string, unknown>;
  const extras = ['chip', 'chipset', 'socket', 'tipo', 'interface', 'formato'].map((k) => (typeof s[k] === 'string' ? (s[k] as string) : ''));
  return normalizar([p.marca, p.modelo, p.codigoFabricante ?? '', ROTULO_CATEGORIA[p.categoria], ...extras].join(' '));
}

/**
 * Busca por texto, ignorando acentos e caixa. Todos os termos precisam aparecer (E).
 * Ranking: termo no início do nome > termo em palavra inteira > substring. Empate: ordem do catálogo.
 */
export function buscar(produtos: readonly Produto[], consulta: string, limite = Infinity): Produto[] {
  const termos = normalizar(consulta).split(' ').filter(Boolean);
  if (termos.length === 0) return [];
  const pontuados: { p: Produto; pts: number; i: number }[] = [];
  produtos.forEach((p, i) => {
    const texto = textoBuscavel(p);
    const nome = normalizar(`${p.marca} ${p.modelo}`);
    const palavras = new Set(texto.split(' '));
    let pts = 0;
    for (const t of termos) {
      if (!texto.includes(t)) return;
      pts += palavras.has(t) ? 2 : 1;
      if (nome.startsWith(t)) pts += 1;
    }
    pontuados.push({ p, pts, i });
  });
  pontuados.sort((a, b) => b.pts - a.pts || a.i - b.i);
  return pontuados.slice(0, limite).map((x) => x.p);
}
