// Precificação própria da TechStore (decisão do dono, 17/12/2026). Funções puras: sem I/O.
//
// Regra: o preço reflete o que o produto entrega. Em cada categoria:
//   1. ÍNDICE DE DESEMPENHO do produto: calculado das specs (fórmula abaixo) ou, onde as specs não são comparáveis
//      entre fabricantes (placas de vídeo, coolers), atribuído pela TechStore numa escala documentada.
//   2. PREÇO BASE = fórmula da categoria sobre o índice (exponencial "dobra a cada D pontos" ou linear).
//   3. AJUSTE documentado: prêmio de plataforma nova (processadores AM5/LGA1851).
//   4. ARREDONDAMENTO para R$ x9,90 (múltiplos de R$ 10 menos R$ 0,10).
//   5. TRAVA DE ORDEM: percorrendo do mais forte para o mais fraco, nenhum produto custa mais que um de índice
//      maior (fica pelo menos R$ 10 abaixo). Assim um ajuste nunca inverte a ordem de desempenho.
// Nenhum preço vem de loja (KaBuM, Terabyte, Pichau etc.). O catálogo em src/content/produtos é gerado por
// scripts/gerar-catalogo.ts com estas funções, e validate:catalog + precificacao.test.ts conferem a coerência.
import { CATEGORIAS } from './types.ts';
import type { Categoria, Produto, Specs } from './types.ts';

/** Data da tabela de preços vigente. */
export const TABELA_DE_PRECOS = '2026-12-17';

export type FormaPreco =
  | { tipo: 'exponencial'; indiceRef: number; precoRef: number; dobraACada: number }
  | { tipo: 'linear'; fixo: number; porPonto: number };

export interface RegraCategoria {
  /** Como o índice é obtido, em pt-BR, para a página "Como definimos os preços". */
  indice: string;
  /** O que vale 100 (ou a unidade) na escala. */
  referencia: string;
  /** `true` = calculado das specs por `indiceCalculado`; `false` = atribuído (tabela em scripts/gerar-catalogo.ts). */
  calculado: boolean;
  forma: FormaPreco;
  /** Ajustes sobre o preço base, em pt-BR. */
  ajustes: string[];
}

// ---- processadores -----------------------------------------------------------------------------

/** IPC relativo por microarquitetura (Zen 3 = 1,00), estimativa TechStore a partir da geração. */
export const IPC: Record<string, number> = {
  'Zen 2': 0.85,
  'Zen 3': 1.0,
  'Zen 4': 1.12,
  'Zen 5': 1.18,
  'Alder Lake': 1.07,
  'Raptor Lake': 1.1,
  'Arrow Lake': 1.15,
};
/** Quanto um núcleo de eficiência rende em multitarefa, frente a um núcleo de desempenho sem SMT. */
const PESO_NUCLEO_EFICIENCIA: Record<string, number> = { 'Alder Lake': 0.55, 'Raptor Lake': 0.55, 'Arrow Lake': 0.75, 'Zen 4': 0.85 };
/** Arrow Lake tem latência de memória maior: rende menos em jogos do que o IPC sugere. */
const FATOR_JOGO_ARQUITETURA: Record<string, number> = { 'Arrow Lake': 0.93 };
const REF_JOGO = 4.4; // Ryzen 5 5600: 4,4 GHz × IPC 1,00
const REF_MULTI = 33; // Ryzen 5 5600: 6 núcleos × 1,25 (SMT) × 4,4 GHz × 1,00

const AMD = new Set(['Zen 2', 'Zen 3', 'Zen 4', 'Zen 5']);

/** Cache L3 nos AMD: X3D (≥ 96 MB) rende bem mais em jogos; APUs/Cezanne com 16 MB e Renoir com 8 MB rendem menos. */
function fatorCache(arquitetura: string, cacheMB: number): number {
  if (!AMD.has(arquitetura)) return 1;
  if (cacheMB >= 96) return 1.25;
  if (cacheMB <= 8) return 0.85;
  if (cacheMB <= 16) return 0.92;
  return 1;
}

type SpecsCpu = Extract<Specs, { categoria: 'processadores' }>;

export function indiceProcessador(s: SpecsCpu): number {
  const ipc = IPC[s.arquitetura];
  if (ipc === undefined) throw new Error(`arquitetura sem IPC na tabela: ${s.arquitetura}`);
  const p = s.nucleos - s.nucleosEficiencia;
  const e = s.nucleosEficiencia;
  const smt = s.threads > s.nucleos; // há SMT/Hyper-Threading nos núcleos de desempenho
  const nucleosJogo = (Math.min(p + e * 0.5, 8) / 6) ** 0.25;
  const jogo = s.boostGHz * ipc * fatorCache(s.arquitetura, s.cacheMB) * nucleosJogo * (FATOR_JOGO_ARQUITETURA[s.arquitetura] ?? 1);
  const multi = (p * (smt ? 1.25 : 1) + e * (PESO_NUCLEO_EFICIENCIA[s.arquitetura] ?? 0.55)) * s.boostGHz * ipc;
  const video = s.graficoIntegrado === null ? 0 : videoIntegradoForte(s.graficoIntegrado) ? PONTOS_VIDEO_FORTE : PONTOS_VIDEO_BASICO;
  return 100 * (0.6 * (jogo / REF_JOGO) + 0.4 * (multi / REF_MULTI) ** 0.7) + video;
}

/** Pontos de índice pelo vídeo integrado: básico (só imagem) ou capaz de jogos leves. */
export const PONTOS_VIDEO_BASICO = 2;
export const PONTOS_VIDEO_FORTE = 6;

/** Vídeo integrado capaz de jogos leves (Radeon Vega e Radeon 7x0M). */
export function videoIntegradoForte(nome: string | null): boolean {
  return nome !== null && /vega|7[4-8]0m/i.test(nome);
}

// ---- demais categorias calculadas --------------------------------------------------------------

/** Pontuação do chipset (recursos: linhas PCIe, overclock, USB, VRM típico). */
export const PONTOS_CHIPSET: Record<string, number> = {
  A520: 40, H610: 40, A620: 55, B550: 60, B760: 65, B650: 75, B860: 75, B850: 85, Z790: 100, X870: 110, Z890: 115, X870E: 130,
};

const FATOR_EFICIENCIA: [RegExp, number][] = [[/titanium/i, 1.25], [/platinum/i, 1.18], [/gold/i, 1.1], [/bronze/i, 1.0]];
const FATOR_MODULAR = { full: 1.06, semi: 1.03, nao: 1.0 } as const;

function latenciaNs(mts: number, cl: number): number {
  return (2000 * cl) / mts;
}

/** Índice calculado das specs. `null` quando a categoria usa índice atribuído (placas de vídeo, coolers). */
export function indiceCalculado(specs: Specs): number | null {
  let v: number;
  switch (specs.categoria) {
    case 'processadores':
      v = indiceProcessador(specs);
      break;
    case 'placas-mae': {
      const chipset = PONTOS_CHIPSET[specs.chipset];
      if (chipset === undefined) throw new Error(`chipset sem pontuação: ${specs.chipset}`);
      v = chipset + (specs.formato === 'ATX' ? 8 : specs.formato === 'ITX' ? 10 : 0) + (specs.wifi === true ? 10 : 0);
      break;
    }
    case 'memoria-ram':
      v = 100 * (specs.capacidadeGB / 16) * Math.sqrt(specs.velocidadeMTs / 3200) * (10 / latenciaNs(specs.velocidadeMTs, specs.cl)) ** 0.3 * (specs.modulos >= 2 ? 1.15 : 1);
      break;
    case 'armazenamento': {
      const leitura = Math.min(specs.leituraMBs ?? 500, 14000);
      v = 100 * (specs.capacidadeGB / 1000) * (0.6 + 0.4 * (leitura / 7000));
      break;
    }
    case 'fontes': {
      const ef = FATOR_EFICIENCIA.find(([re]) => re.test(specs.eficiencia))?.[1] ?? 0.9;
      v = (specs.potenciaW / 10) * ef * FATOR_MODULAR[specs.modular ?? 'nao'] * (specs.conector12V2x6 ? 1.03 : 1);
      break;
    }
    case 'gabinetes':
      v = 60 + 12 * (specs.fansInclusos ?? 0) + (/full/i.test(specs.formato) ? 20 : /matx/i.test(specs.formato) ? -10 : 0);
      break;
    default:
      return null;
  }
  return Math.round(v * 10) / 10;
}

// ---- regras por categoria ----------------------------------------------------------------------

export const PREMIO_PLATAFORMA_NOVA = 0.04;
export const SOCKETS_NOVOS = ['AM5', 'LGA1851'] as const;

export const REGRAS: Record<Categoria, RegraCategoria> = {
  processadores: {
    indice: 'Calculado das specs: 60% jogos (boost × IPC da arquitetura × cache L3, com 3D V-Cache valendo ×1,25 × núcleos até 8) + 40% multitarefa ((núcleos de desempenho × 1,25 com SMT + núcleos de eficiência × peso) × boost × IPC, com expoente 0,7), + 2 pontos com vídeo integrado básico ou + 6 com Radeon Vega/7x0M.',
    referencia: 'Ryzen 5 5600 = 100',
    calculado: true,
    forma: { tipo: 'exponencial', indiceRef: 100, precoRef: 699.9, dobraACada: 45 },
    ajustes: [`Plataforma nova (AM5, LGA1851): +${PREMIO_PLATAFORMA_NOVA * 100}% sobre o preço base, limitado pela trava de ordem.`],
  },
  'placas-mae': {
    indice: 'Calculado: pontos do chipset (A520/H610 40 · A620 55 · B550 60 · B760 65 · B650/B860 75 · B850 85 · Z790 100 · X870 110 · Z890 115 · X870E 130) + 8 se ATX (10 se ITX) + 10 com Wi-Fi.',
    referencia: 'B650 mATX sem Wi-Fi = 75',
    calculado: true,
    forma: { tipo: 'exponencial', indiceRef: 75, precoRef: 899.9, dobraACada: 45 },
    ajustes: [],
  },
  'memoria-ram': {
    indice: 'Calculado: 100 × (GB ÷ 16) × √(MT/s ÷ 3200) × (10 ns ÷ latência real)^0,3 × 1,15 se for kit de 2+ módulos (dual channel).',
    referencia: '16 GB (1×16) DDR4 3200 CL16 = 100',
    calculado: true,
    forma: { tipo: 'linear', fixo: 49.9, porPonto: 3 },
    ajustes: [],
  },
  'placas-de-video': {
    indice: 'Atribuído por modelo de GPU (um produto por chip, sem variação de fabricante): desempenho relativo em jogos a 1440p sem upscaling, com +3 a +4 pontos para as versões de VRAM maior do mesmo chip.',
    referencia: 'GeForce RTX 4060 = 100',
    calculado: false,
    forma: { tipo: 'exponencial', indiceRef: 100, precoRef: 1899.9, dobraACada: 92 },
    ajustes: [],
  },
  armazenamento: {
    indice: 'Calculado: 100 × TB × (0,6 + 0,4 × leitura ÷ 7000 MB/s), leitura limitada a 14.000 MB/s; SATA conta 500 MB/s.',
    referencia: '1 TB a 7.000 MB/s = 100',
    calculado: true,
    forma: { tipo: 'linear', fixo: 99.9, porPonto: 4 },
    ajustes: [],
  },
  fontes: {
    indice: 'Calculado: (W ÷ 10) × eficiência (Bronze 1,00 · Gold 1,10 · Platinum 1,18 · Titanium 1,25) × modular (full 1,06 · semi 1,03) × 1,03 com conector 12V-2x6.',
    referencia: '1000 W Bronze não modular = 100',
    calculado: true,
    forma: { tipo: 'linear', fixo: 49.9, porPonto: 6.5 },
    ajustes: [],
  },
  coolers: {
    indice: 'Atribuído: capacidade térmica estimada pela TechStore, em watts que o cooler dissipa mantendo o processador abaixo do limite de temperatura.',
    referencia: '200 W de capacidade = 200',
    calculado: false,
    forma: { tipo: 'exponencial', indiceRef: 200, precoRef: 299.9, dobraACada: 70 },
    ajustes: [],
  },
  gabinetes: {
    indice: 'Calculado: 60 + 12 por fan incluso, +20 se Full Tower, −10 se só aceita mATX.',
    referencia: 'Mid-Tower sem fans = 60',
    calculado: true,
    forma: { tipo: 'linear', fixo: 99.9, porPonto: 4 },
    ajustes: [],
  },
};

/** Preço antes de ajustes e arredondamento. */
export function precoBase(categoria: Categoria, indice: number): number {
  const f = REGRAS[categoria].forma;
  return f.tipo === 'exponencial'
    ? f.precoRef * 2 ** ((indice - f.indiceRef) / f.dobraACada)
    : f.fixo + f.porPonto * indice;
}

type ParaPreco = Pick<Produto, 'id' | 'categoria' | 'indice' | 'specs'>;

/** Preço com o prêmio de plataforma nova, ainda sem arredondar e sem a trava de ordem. */
export function precoAjustado(p: ParaPreco): number {
  const v = precoBase(p.categoria, p.indice);
  const nova = p.specs.categoria === 'processadores' && (SOCKETS_NOVOS as readonly string[]).includes(p.specs.socket);
  return nova ? v * (1 + PREMIO_PLATAFORMA_NOVA) : v;
}

/** Arredonda para R$ x9,90 (nunca abaixo de R$ 19,90). */
export function arredondarPreco(v: number): number {
  return Math.max(19.9, Math.round(v / 10) * 10 - 0.1);
}

const DEGRAU = 10;
const centavos = (v: number) => Math.round(v * 100) / 100;

/**
 * Tabela de preços (id → PIX) de uma lista de produtos, aplicando a trava de ordem por categoria:
 * do maior índice para o menor, cada grupo de mesmo índice fica no máximo R$ 10 abaixo do mais barato do grupo acima.
 */
export function tabelaDePrecos(produtos: readonly ParaPreco[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const c of CATEGORIAS) {
    const lista = produtos.filter((p) => p.categoria === c).sort((a, b) => b.indice - a.indice);
    let teto = Infinity;
    let i = 0;
    while (i < lista.length) {
      const indice = lista[i]!.indice;
      let menorDoGrupo = Infinity;
      for (; i < lista.length && lista[i]!.indice === indice; i++) {
        const p = lista[i]!;
        const v = centavos(Math.max(19.9, Math.min(arredondarPreco(precoAjustado(p)), teto)));
        out.set(p.id, v);
        menorDoGrupo = Math.min(menorDoGrupo, v);
      }
      teto = centavos(menorDoGrupo - DEGRAU);
    }
  }
  return out;
}

/** Pares (mais fraco, mais forte) em que o mais fraco custa igual ou mais. Lista vazia = catálogo coerente. */
export function inversoesDePreco(produtos: readonly Pick<Produto, 'id' | 'categoria' | 'indice' | 'preco'>[]): [string, string][] {
  const out: [string, string][] = [];
  for (const c of CATEGORIAS) {
    const lista = produtos.filter((p) => p.categoria === c);
    for (const a of lista) for (const b of lista) {
      if (a.indice < b.indice && a.preco.pix >= b.preco.pix) out.push([a.id, b.id]);
    }
  }
  return out;
}

// ---- exibição ----------------------------------------------------------------------------------

export const PARCELAS = 10;
/** Acréscimo do preço no cartão sobre o PIX (o PIX tem 10% de desconto sobre o preço cheio). */
export const ACRESCIMO_CARTAO = 1 / 0.9;

/** Preço cheio no cartão e as 10 parcelas sem juros. */
export function parcelamento(pix: number): { total: number; parcelas: number; valorParcela: number } {
  // Parcela arredondada para cima no centavo; o total é exatamente parcelas × parcela.
  const valorParcela = Math.ceil(centavos((pix * ACRESCIMO_CARTAO * 100) / PARCELAS)) / 100;
  return { total: centavos(valorParcela * PARCELAS), parcelas: PARCELAS, valorParcela };
}

/** Descrição da fórmula de preço da categoria, em pt-BR. */
export function descreverFormula(categoria: Categoria): string {
  const f = REGRAS[categoria].forma;
  const brl = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return f.tipo === 'exponencial'
    ? `preço = R$ ${brl(f.precoRef)} × 2^((índice − ${f.indiceRef}) ÷ ${f.dobraACada}): o preço dobra a cada ${f.dobraACada} pontos de índice`
    : `preço = R$ ${brl(f.fixo)} + R$ ${brl(f.porPonto)} × índice`;
}
