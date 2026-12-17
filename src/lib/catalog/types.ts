// Contrato do catálogo (seção 8 de docs/briefing.md, revisada em 17/12/2026).
// Fronteira entre catálogo, loja e motion.
//
// Decisão do dono (17/12/2026): a TechStore não copia nem consulta preço de outras lojas. Cada produto tem um
// PREÇO PRÓPRIO, calculado pela fórmula da categoria a partir do ÍNDICE DE DESEMPENHO do produto
// (src/lib/catalog/precificacao.ts). Dentro de uma categoria, produto mais fraco nunca custa mais que um mais forte.

export type Categoria = 'processadores' | 'placas-mae' | 'memoria-ram' | 'placas-de-video'
  | 'armazenamento' | 'fontes' | 'coolers' | 'gabinetes';
export type Socket = 'AM4' | 'AM5' | 'LGA1700' | 'LGA1851';

/** Preço próprio da TechStore. */
export interface PrecoProprio {
  /** Preço à vista no PIX, em reais (ex. 1249.9). Sempre > 0. */
  pix: number;
  /** Data da tabela de preços que gerou o valor, 'AAAA-MM-DD'. */
  definidoEm: string;
}

export type Specs =
  | {
      categoria: 'processadores'; socket: Socket; arquitetura: string;
      /** Total de núcleos (desempenho + eficiência). */
      nucleos: number;
      /** Núcleos de eficiência (Intel E-core, AMD Zen 4c). 0 quando todos são de desempenho. */
      nucleosEficiencia: number;
      threads: number; baseGHz: number; boostGHz: number;
      /** Cache L3 (AMD) ou Smart Cache (Intel), em MB. */
      cacheMB: number;
      /** TDP (AMD) ou Processor Base Power (Intel). */
      tdpW: number | null;
      /** Nome do gráfico integrado; `null` = sem vídeo integrado (precisa de placa de vídeo). */
      graficoIntegrado: string | null;
    }
  | { categoria: 'placas-mae'; socket: Socket; chipset: string; formato: 'ATX' | 'mATX' | 'ITX'; memoria: 'DDR4' | 'DDR5'; wifi: boolean | null }
  | { categoria: 'memoria-ram'; tipo: 'DDR4' | 'DDR5'; capacidadeGB: number; modulos: number; velocidadeMTs: number; cl: number }
  | { categoria: 'placas-de-video'; chip: string; vramGB: number; tipoMemoria: string; tgpW: number | null; comprimentoMm: number | null; fonteRecomendadaW: number | null }
  | { categoria: 'armazenamento'; capacidadeGB: number; interface: string; leituraMBs: number | null; gravacaoMBs: number | null }
  | { categoria: 'fontes'; potenciaW: number; eficiencia: string; modular: 'full' | 'semi' | 'nao' | null; conector12V2x6: boolean | null }
  | { categoria: 'coolers'; tipo: 'air' | 'aio'; radiadorMm: number | null; alturaMm: number | null }
  | { categoria: 'gabinetes'; formato: string; gpuMaxMm: number | null; coolerMaxMm: number | null; fansInclusos: number | null };

export interface Produto {
  id: string; slug: string; categoria: Categoria; marca: string; modelo: string;
  codigoFabricante?: string; specs: Specs;
  /** Índice de desempenho TechStore dentro da categoria (maior = entrega mais). Ver precificacao.ts. */
  indice: number;
  preco: PrecoProprio;
  imagens: { src: string; alt: string; credito?: string; licenca?: string }[];
  /** URLs oficiais (fabricante) das specs. Nunca página de loja. */
  fontesSpecs: string[];
}

/** Ordem de navegação obrigatória (seção 1). */
export const CATEGORIAS: readonly Categoria[] = [
  'processadores', 'placas-mae', 'memoria-ram', 'placas-de-video',
  'armazenamento', 'fontes', 'coolers', 'gabinetes',
] as const;
