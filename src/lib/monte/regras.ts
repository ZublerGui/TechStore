// "Monte seu PC": etapas, filtro de compatibilidade e total. Funções puras (testáveis com node --test).
// Regra de ouro (seção 8): dado `null` → "não foi possível checar", nunca "compatível". Só o que é
// INCOMPATÍVEL some da lista; o não verificável aparece, com o aviso.
import { menorPreco } from '../catalog/preco.ts';
import type { Categoria, PrecoLoja, Produto, Socket } from '../catalog/types.ts';
import { checarCoolerGabinete, checarFonte, checarGpuGabinete, checarMemoria, checarSocket, statusGeral } from '../compat/index.ts';
import type { ResultadoCompat, Selecao, StatusCompat } from '../compat/index.ts';

/** Fatia do produto que a página usa (a mesma de /carrinho-dados.json). */
export type Peca = Pick<Produto, 'id' | 'slug' | 'categoria' | 'marca' | 'modelo' | 'specs' | 'precos'>;

export type Plataforma = 'amd' | 'intel';
export const SOCKETS: Record<Plataforma, readonly Socket[]> = { amd: ['AM4', 'AM5'], intel: ['LGA1700', 'LGA1851'] };

export interface EtapaPeca {
  categoria: Categoria;
  titulo: string;
  /** Pode ser pulada (ex.: processador com vídeo integrado, cooler que vem com o processador). */
  opcional: boolean;
}

/** Ordem das escolhas: cada etapa só depende das anteriores (o gabinete vem depois da placa de vídeo e do cooler). */
export const ETAPAS_PECAS: readonly EtapaPeca[] = [
  { categoria: 'processadores', titulo: 'Processador', opcional: false },
  { categoria: 'placas-mae', titulo: 'Placa-mãe', opcional: false },
  { categoria: 'memoria-ram', titulo: 'Memória RAM', opcional: false },
  { categoria: 'placas-de-video', titulo: 'Placa de vídeo', opcional: true },
  { categoria: 'armazenamento', titulo: 'Armazenamento', opcional: false },
  { categoria: 'fontes', titulo: 'Fonte', opcional: false },
  { categoria: 'coolers', titulo: 'Cooler', opcional: true },
  { categoria: 'gabinetes', titulo: 'Gabinete', opcional: false },
];

/** id da peça escolhida; `null` = etapa pulada; ausente = ainda não escolhida. */
export type Pecas = Partial<Record<Categoria, string | null>>;
export interface Escolhas {
  plataforma: Plataforma | null;
  pecas: Pecas;
}

export const escolhasVazias = (): Escolhas => ({ plataforma: null, pecas: {} });

const comoProduto = (p: Peca) => p as Produto;

/** Seleção (formato de src/lib/compat) a partir das escolhas. */
export function selecaoDe(pecas: Pecas, porId: ReadonlyMap<string, Peca>): Selecao {
  const pega = (c: Categoria) => {
    const id = pecas[c];
    const p = id ? porId.get(id) : undefined;
    return p ? comoProduto(p) : undefined;
  };
  return {
    processador: pega('processadores'),
    placaMae: pega('placas-mae'),
    memoria: pega('memoria-ram'),
    placaDeVideo: pega('placas-de-video'),
    fonte: pega('fontes'),
    cooler: pega('coolers'),
    gabinete: pega('gabinetes'),
  };
}

export interface Opcao {
  peca: Peca;
  menor: (PrecoLoja & { precoPix: number }) | null;
  /** `null` = nada a checar nesta etapa (ainda). */
  status: StatusCompat | null;
  avisos: ResultadoCompat[];
}

/** Regras que a peça `p` da categoria `c` precisa cumprir com o que já foi escolhido antes. */
export function checarPeca(c: Categoria, p: Peca, s: Selecao): ResultadoCompat[] {
  const x = comoProduto(p);
  const r: ResultadoCompat[] = [];
  if (c === 'placas-mae' && s.processador) r.push(checarSocket(s.processador, x));
  if (c === 'memoria-ram' && s.placaMae) r.push(checarMemoria(s.placaMae, x));
  if (c === 'fontes' && s.placaDeVideo) r.push(checarFonte(s.placaDeVideo, x, s.processador));
  if (c === 'gabinetes' && s.placaDeVideo) r.push(checarGpuGabinete(s.placaDeVideo, x));
  if (c === 'gabinetes' && s.cooler) r.push(checarCoolerGabinete(s.cooler, x));
  return r;
}

function cabeNaPlataforma(p: Peca, plataforma: Plataforma | null): boolean {
  if (!plataforma || p.specs.categoria !== 'processadores') return true;
  return SOCKETS[plataforma].includes(p.specs.socket);
}

/**
 * Opções de uma etapa: só a plataforma escolhida (processador) e nada incompatível com as peças anteriores.
 * Ordem: menor preço no PIX primeiro; sem preço por último.
 */
export function opcoesDaEtapa(c: Categoria, pecas: readonly Peca[], escolhas: Escolhas, porId: ReadonlyMap<string, Peca>): { opcoes: Opcao[]; ocultas: number } {
  const s = selecaoDe(anteriores(c, escolhas.pecas), porId);
  const opcoes: Opcao[] = [];
  let ocultas = 0;
  for (const p of pecas) {
    if (p.categoria !== c) continue;
    if (!cabeNaPlataforma(p, escolhas.plataforma)) continue;
    const avisos = checarPeca(c, p, s);
    const status = avisos.length ? statusGeral(avisos) : null;
    if (status === 'incompativel') {
      ocultas++;
      continue;
    }
    opcoes.push({ peca: p, menor: menorPreco(p), status, avisos });
  }
  opcoes.sort((a, b) => (a.menor?.precoPix ?? Infinity) - (b.menor?.precoPix ?? Infinity) || a.peca.modelo.localeCompare(b.peca.modelo, 'pt-BR'));
  return { opcoes, ocultas };
}

/** Só as escolhas das etapas ANTERIORES a `c` (cada etapa depende só delas). */
function anteriores(c: Categoria, pecas: Pecas): Pecas {
  const out: Pecas = {};
  for (const e of ETAPAS_PECAS) {
    if (e.categoria === c) break;
    if (e.categoria in pecas) out[e.categoria] = pecas[e.categoria] ?? null;
  }
  return out;
}

/**
 * Depois de trocar uma peça (ou a plataforma), desfaz as escolhas seguintes que ficaram incompatíveis
 * (ex.: processador AM5 → a placa-mãe AM4 sai; ela saindo, a memória continua se não depender dela).
 */
export function revalidar(escolhas: Escolhas, porId: ReadonlyMap<string, Peca>): Escolhas {
  const pecas: Pecas = {};
  for (const e of ETAPAS_PECAS) {
    const id = escolhas.pecas[e.categoria];
    if (id === undefined) continue;
    if (id === null) {
      if (e.opcional) pecas[e.categoria] = null;
      continue;
    }
    const p = porId.get(id);
    if (!p || p.categoria !== e.categoria || !cabeNaPlataforma(p, escolhas.plataforma)) continue;
    if (checarPeca(e.categoria, p, selecaoDe(pecas, porId)).some((r) => r.status === 'incompativel')) continue;
    pecas[e.categoria] = id;
  }
  return { plataforma: escolhas.plataforma, pecas };
}

export interface Total {
  /** Soma do menor preço no PIX de cada peça escolhida que tem preço. */
  valor: number;
  comPreco: number;
  semPreco: Peca[];
}

export function totalDaMontagem(pecas: Pecas, porId: ReadonlyMap<string, Peca>): Total {
  let valor = 0;
  let comPreco = 0;
  const semPreco: Peca[] = [];
  for (const e of ETAPAS_PECAS) {
    const id = pecas[e.categoria];
    const p = id ? porId.get(id) : undefined;
    if (!p) continue;
    const m = menorPreco(p);
    if (m) {
      valor += m.precoPix;
      comPreco++;
    } else semPreco.push(p);
  }
  return { valor: Math.round(valor * 100) / 100, comPreco, semPreco };
}

/** Próxima etapa sem escolha (índice em ETAPAS_PECAS), ou -1 se todas foram resolvidas. */
export function proximaPendente(pecas: Pecas): number {
  return ETAPAS_PECAS.findIndex((e) => !(e.categoria in pecas));
}

/** Lê escolhas salvas (localStorage) sem confiar no formato. */
export function lerEscolhas(raw: string | null | undefined): Escolhas {
  try {
    const o = JSON.parse(raw ?? '') as Partial<Escolhas>;
    const plataforma = o.plataforma === 'amd' || o.plataforma === 'intel' ? o.plataforma : null;
    const pecas: Pecas = {};
    if (o.pecas && typeof o.pecas === 'object') {
      for (const e of ETAPAS_PECAS) {
        const v = (o.pecas as Record<string, unknown>)[e.categoria];
        if (typeof v === 'string' || (v === null && e.opcional)) pecas[e.categoria] = v as string | null;
      }
    }
    return { plataforma, pecas };
  } catch {
    return escolhasVazias();
  }
}
