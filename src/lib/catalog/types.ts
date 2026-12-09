// Contrato do catálogo (seção 8 de docs/briefing.md).
// Mudanças neste arquivo passam pelo lead: ele é a fronteira entre catalogo, loja e motion.

export type Loja = 'KaBuM' | 'Terabyte' | 'Pichau';
export type Categoria = 'processadores' | 'placas-mae' | 'memoria-ram' | 'placas-de-video'
  | 'armazenamento' | 'fontes' | 'coolers' | 'gabinetes';
export type Socket = 'AM4' | 'AM5' | 'LGA1700' | 'LGA1851';
export type Disponibilidade = 'disponivel' | 'esgotado' | 'indisponivel' | 'pre-venda' | 'nao-encontrado';

export interface PrecoLoja {
  loja: Loja;
  precoPix: number | null;                 // reais, ex. 2289.99; null = não verificado
  parcelado: { parcelas: number; valorParcela: number } | null;
  url: string | null;                      // página de onde o preço foi lido
  verificadoEm: string | null;             // 'AAAA-MM-DD'
  /** 'estimativa': valor estimado pela TechStore quando nenhuma loja tinha preço (pedido do dono, 09/12/2026); a UI
   *  diz "preço estimado" e "não confirmado na loja", nunca "consultado". */
  origem: 'loja-navegador' | 'loja-cache' | 'agregador-meupc' | 'estimativa' | null;
  disponibilidade: Disponibilidade;
  vendedor?: string;                       // ex. 'TERABYTE via marketplace KaBuM'
  observacao?: string;                     // ex. 'PIX deduzido, reverificar'
}

export type Specs =
  | { categoria: 'processadores'; socket: Socket; nucleos: number; threads: number; boostGHz: number; tdpW: number | null }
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
  precos: PrecoLoja[];                      // sempre 3 entradas, uma por loja
  imagens: { src: string; alt: string; credito?: string; licenca?: string }[];
  fontesSpecs: string[];                    // URLs das specs
}

/** Ordem de navegação obrigatória (seção 1). */
export const CATEGORIAS: readonly Categoria[] = [
  'processadores', 'placas-mae', 'memoria-ram', 'placas-de-video',
  'armazenamento', 'fontes', 'coolers', 'gabinetes',
] as const;

export const LOJAS: readonly Loja[] = ['KaBuM', 'Terabyte', 'Pichau'] as const;
