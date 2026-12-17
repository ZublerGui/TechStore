// `node scripts/gerar-catalogo.ts` — gera src/content/produtos/*.json a partir das tabelas abaixo.
// Preço próprio da TechStore (decisão do dono, 17/12/2026): nada aqui vem de loja. Para cada produto o script
// calcula (ou lê da tabela, em placas de vídeo e coolers) o índice de desempenho e aplica a fórmula da categoria
// de src/lib/catalog/precificacao.ts, com a trava de ordem (mais fraco nunca custa mais que mais forte).
// Para mudar um preço, mude a spec, o índice atribuído ou a fórmula — nunca o JSON à mão.
// Specs técnicas (TDP, TGP, fonte recomendada, alturas) vêm das páginas oficiais citadas em `fontesSpecs`.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TABELA_DE_PRECOS, descreverFormula, indiceCalculado, tabelaDePrecos } from '../src/lib/catalog/precificacao.ts';
import { CATEGORIAS } from '../src/lib/catalog/types.ts';
import type { Categoria, Produto, Socket, Specs } from '../src/lib/catalog/types.ts';

const raiz = resolve(fileURLToPath(import.meta.url), '..', '..');

const FONTE = {
  amdCpu: 'https://www.amd.com/en/products/specifications/processors.html',
  intelArk: 'https://www.intel.com/content/www/us/en/ark.html',
  nvidia: 'https://www.nvidia.com/en-us/geforce/graphics-cards/compare/',
  amdGpu: 'https://www.amd.com/en/products/specifications/graphics.html',
} as const;

const ARTE: Record<Categoria, { src: string; nome: string }> = {
  processadores: { src: '/art/cpu.svg', nome: 'processador' },
  'placas-mae': { src: '/art/placa-mae.svg', nome: 'placa-mãe' },
  'memoria-ram': { src: '/art/ram.svg', nome: 'memória RAM' },
  'placas-de-video': { src: '/art/gpu.svg', nome: 'placa de vídeo' },
  armazenamento: { src: '/art/m2.svg', nome: 'SSD' },
  fontes: { src: '/art/fonte.svg', nome: 'fonte' },
  coolers: { src: '/art/fan.svg', nome: 'cooler' },
  gabinetes: { src: '/art/gabinete.svg', nome: 'gabinete' },
};

const kebab = (s: string) => s.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

interface Rascunho { id?: string; marca: string; modelo: string; specs: Specs; indice?: number; fontesSpecs?: string[] }

// ---- processadores -----------------------------------------------------------------------------
// [modelo, socket, arquitetura, núcleos, núcleos de eficiência, threads, base GHz, boost GHz, cache MB, TDP W, vídeo integrado]
type LinhaCpu = [string, Socket, string, number, number, number, number, number, number, number, string | null];
const RG = 'Radeon Graphics';
const AMD_CPU: LinhaCpu[] = [
  // AM4 — Ryzen 3000/4000 (Zen 2)
  ['Ryzen 5 4500', 'AM4', 'Zen 2', 6, 0, 12, 3.6, 4.1, 8, 65, null],
  ['Ryzen 5 4600G', 'AM4', 'Zen 2', 6, 0, 12, 3.7, 4.2, 8, 65, 'Radeon Vega 7'],
  ['Ryzen 5 3600', 'AM4', 'Zen 2', 6, 0, 12, 3.6, 4.2, 32, 65, null],
  ['Ryzen 7 3700X', 'AM4', 'Zen 2', 8, 0, 16, 3.6, 4.4, 32, 65, null],
  ['Ryzen 9 3900X', 'AM4', 'Zen 2', 12, 0, 24, 3.8, 4.6, 64, 105, null],
  // AM4 — Ryzen 5000 (Zen 3)
  ['Ryzen 5 5500', 'AM4', 'Zen 3', 6, 0, 12, 3.6, 4.2, 16, 65, null],
  ['Ryzen 5 5600', 'AM4', 'Zen 3', 6, 0, 12, 3.5, 4.4, 32, 65, null],
  ['Ryzen 5 5600G', 'AM4', 'Zen 3', 6, 0, 12, 3.9, 4.4, 16, 65, 'Radeon Vega 7'],
  ['Ryzen 5 5600GT', 'AM4', 'Zen 3', 6, 0, 12, 3.6, 4.6, 16, 65, 'Radeon Vega 7'],
  ['Ryzen 5 5600X', 'AM4', 'Zen 3', 6, 0, 12, 3.7, 4.6, 32, 65, null],
  ['Ryzen 5 5600XT', 'AM4', 'Zen 3', 6, 0, 12, 3.7, 4.7, 32, 65, null],
  ['Ryzen 7 5700', 'AM4', 'Zen 3', 8, 0, 16, 3.7, 4.6, 16, 65, null],
  ['Ryzen 7 5700G', 'AM4', 'Zen 3', 8, 0, 16, 3.8, 4.6, 16, 65, 'Radeon Vega 8'],
  ['Ryzen 7 5700X', 'AM4', 'Zen 3', 8, 0, 16, 3.4, 4.6, 32, 65, null],
  ['Ryzen 7 5800X', 'AM4', 'Zen 3', 8, 0, 16, 3.8, 4.7, 32, 105, null],
  ['Ryzen 7 5700X3D', 'AM4', 'Zen 3', 8, 0, 16, 3.0, 4.1, 96, 105, null],
  ['Ryzen 7 5800X3D', 'AM4', 'Zen 3', 8, 0, 16, 3.4, 4.5, 96, 105, null],
  ['Ryzen 9 5900X', 'AM4', 'Zen 3', 12, 0, 24, 3.7, 4.8, 64, 105, null],
  ['Ryzen 9 5900XT', 'AM4', 'Zen 3', 16, 0, 32, 3.3, 4.8, 64, 105, null],
  ['Ryzen 9 5950X', 'AM4', 'Zen 3', 16, 0, 32, 3.4, 4.9, 64, 105, null],
  // AM5 — Ryzen 7000 (Zen 4)
  ['Ryzen 5 7500F', 'AM5', 'Zen 4', 6, 0, 12, 3.7, 5.0, 32, 65, null],
  ['Ryzen 5 7600', 'AM5', 'Zen 4', 6, 0, 12, 3.8, 5.1, 32, 65, RG],
  ['Ryzen 5 7600X', 'AM5', 'Zen 4', 6, 0, 12, 4.7, 5.3, 32, 105, RG],
  ['Ryzen 7 7700', 'AM5', 'Zen 4', 8, 0, 16, 3.8, 5.3, 32, 65, RG],
  ['Ryzen 7 7700X', 'AM5', 'Zen 4', 8, 0, 16, 4.5, 5.4, 32, 105, RG],
  ['Ryzen 7 7800X3D', 'AM5', 'Zen 4', 8, 0, 16, 4.2, 5.0, 96, 120, RG],
  ['Ryzen 9 7900', 'AM5', 'Zen 4', 12, 0, 24, 3.7, 5.4, 64, 65, RG],
  ['Ryzen 9 7900X', 'AM5', 'Zen 4', 12, 0, 24, 4.7, 5.6, 64, 170, RG],
  ['Ryzen 9 7900X3D', 'AM5', 'Zen 4', 12, 0, 24, 4.4, 5.6, 128, 120, RG],
  ['Ryzen 9 7950X', 'AM5', 'Zen 4', 16, 0, 32, 4.5, 5.7, 64, 170, RG],
  ['Ryzen 9 7950X3D', 'AM5', 'Zen 4', 16, 0, 32, 4.2, 5.7, 128, 120, RG],
  // AM5 — Ryzen 8000 (Zen 4, APUs Phoenix; o 8500G mistura 2 Zen 4 + 4 Zen 4c)
  ['Ryzen 5 8400F', 'AM5', 'Zen 4', 6, 0, 12, 4.2, 4.7, 16, 65, null],
  ['Ryzen 5 8500G', 'AM5', 'Zen 4', 6, 4, 12, 3.5, 5.0, 16, 65, 'Radeon 740M'],
  ['Ryzen 5 8600G', 'AM5', 'Zen 4', 6, 0, 12, 4.3, 5.0, 16, 65, 'Radeon 760M'],
  ['Ryzen 7 8700F', 'AM5', 'Zen 4', 8, 0, 16, 4.1, 5.0, 16, 65, null],
  ['Ryzen 7 8700G', 'AM5', 'Zen 4', 8, 0, 16, 4.2, 5.1, 16, 65, 'Radeon 780M'],
  // AM5 — Ryzen 9000 (Zen 5)
  ['Ryzen 5 9600', 'AM5', 'Zen 5', 6, 0, 12, 3.8, 5.2, 32, 65, RG],
  ['Ryzen 5 9600X', 'AM5', 'Zen 5', 6, 0, 12, 3.9, 5.4, 32, 65, RG],
  ['Ryzen 7 9700X', 'AM5', 'Zen 5', 8, 0, 16, 3.8, 5.5, 32, 65, RG],
  ['Ryzen 7 9800X3D', 'AM5', 'Zen 5', 8, 0, 16, 4.7, 5.2, 96, 120, RG],
  ['Ryzen 7 9850X3D', 'AM5', 'Zen 5', 8, 0, 16, 4.7, 5.6, 96, 120, RG],
  ['Ryzen 9 9900X', 'AM5', 'Zen 5', 12, 0, 24, 4.4, 5.6, 64, 120, RG],
  ['Ryzen 9 9900X3D', 'AM5', 'Zen 5', 12, 0, 24, 4.4, 5.5, 128, 120, RG],
  ['Ryzen 9 9950X', 'AM5', 'Zen 5', 16, 0, 32, 4.3, 5.7, 64, 170, RG],
  ['Ryzen 9 9950X3D', 'AM5', 'Zen 5', 16, 0, 32, 4.3, 5.7, 128, 170, RG],
];

const UHD730 = 'Intel UHD Graphics 730';
const UHD770 = 'Intel UHD Graphics 770';
const IG = 'Intel Graphics';
const INTEL_CPU: LinhaCpu[] = [
  // LGA1700 — 12ª geração (Alder Lake)
  ['Core i3-12100F', 'LGA1700', 'Alder Lake', 4, 0, 8, 3.3, 4.3, 12, 58, null],
  ['Core i3-12100', 'LGA1700', 'Alder Lake', 4, 0, 8, 3.3, 4.3, 12, 60, UHD730],
  ['Core i5-12400F', 'LGA1700', 'Alder Lake', 6, 0, 12, 2.5, 4.4, 18, 65, null],
  ['Core i5-12400', 'LGA1700', 'Alder Lake', 6, 0, 12, 2.5, 4.4, 18, 65, UHD730],
  ['Core i5-12600KF', 'LGA1700', 'Alder Lake', 10, 4, 16, 3.7, 4.9, 20, 125, null],
  ['Core i5-12600K', 'LGA1700', 'Alder Lake', 10, 4, 16, 3.7, 4.9, 20, 125, UHD770],
  ['Core i7-12700F', 'LGA1700', 'Alder Lake', 12, 4, 20, 2.1, 4.9, 25, 65, null],
  ['Core i7-12700KF', 'LGA1700', 'Alder Lake', 12, 4, 20, 3.6, 5.0, 25, 125, null],
  ['Core i7-12700K', 'LGA1700', 'Alder Lake', 12, 4, 20, 3.6, 5.0, 25, 125, UHD770],
  ['Core i9-12900KF', 'LGA1700', 'Alder Lake', 16, 8, 24, 3.2, 5.2, 30, 125, null],
  ['Core i9-12900K', 'LGA1700', 'Alder Lake', 16, 8, 24, 3.2, 5.2, 30, 125, UHD770],
  // LGA1700 — 13ª geração (Raptor Lake)
  ['Core i3-13100F', 'LGA1700', 'Raptor Lake', 4, 0, 8, 3.4, 4.5, 12, 58, null],
  ['Core i3-13100', 'LGA1700', 'Raptor Lake', 4, 0, 8, 3.4, 4.5, 12, 60, UHD730],
  ['Core i5-13400F', 'LGA1700', 'Raptor Lake', 10, 4, 16, 2.5, 4.6, 20, 65, null],
  ['Core i5-13400', 'LGA1700', 'Raptor Lake', 10, 4, 16, 2.5, 4.6, 20, 65, UHD730],
  ['Core i5-13600KF', 'LGA1700', 'Raptor Lake', 14, 8, 20, 3.5, 5.1, 24, 125, null],
  ['Core i5-13600K', 'LGA1700', 'Raptor Lake', 14, 8, 20, 3.5, 5.1, 24, 125, UHD770],
  ['Core i7-13700F', 'LGA1700', 'Raptor Lake', 16, 8, 24, 2.1, 5.2, 30, 65, null],
  ['Core i7-13700KF', 'LGA1700', 'Raptor Lake', 16, 8, 24, 3.4, 5.4, 30, 125, null],
  ['Core i7-13700K', 'LGA1700', 'Raptor Lake', 16, 8, 24, 3.4, 5.4, 30, 125, UHD770],
  ['Core i9-13900KF', 'LGA1700', 'Raptor Lake', 24, 16, 32, 3.0, 5.8, 36, 125, null],
  ['Core i9-13900K', 'LGA1700', 'Raptor Lake', 24, 16, 32, 3.0, 5.8, 36, 125, UHD770],
  // LGA1700 — 14ª geração (Raptor Lake Refresh)
  ['Core i3-14100F', 'LGA1700', 'Raptor Lake', 4, 0, 8, 3.5, 4.7, 12, 58, null],
  ['Core i3-14100', 'LGA1700', 'Raptor Lake', 4, 0, 8, 3.5, 4.7, 12, 60, UHD730],
  ['Core i5-14400F', 'LGA1700', 'Raptor Lake', 10, 4, 16, 2.5, 4.7, 20, 65, null],
  ['Core i5-14400', 'LGA1700', 'Raptor Lake', 10, 4, 16, 2.5, 4.7, 20, 65, UHD730],
  ['Core i5-14600KF', 'LGA1700', 'Raptor Lake', 14, 8, 20, 3.5, 5.3, 24, 125, null],
  ['Core i5-14600K', 'LGA1700', 'Raptor Lake', 14, 8, 20, 3.5, 5.3, 24, 125, UHD770],
  ['Core i7-14700F', 'LGA1700', 'Raptor Lake', 20, 12, 28, 2.1, 5.4, 33, 65, null],
  ['Core i7-14700KF', 'LGA1700', 'Raptor Lake', 20, 12, 28, 3.4, 5.6, 33, 125, null],
  ['Core i7-14700K', 'LGA1700', 'Raptor Lake', 20, 12, 28, 3.4, 5.6, 33, 125, UHD770],
  ['Core i9-14900KF', 'LGA1700', 'Raptor Lake', 24, 16, 32, 3.2, 6.0, 36, 125, null],
  ['Core i9-14900K', 'LGA1700', 'Raptor Lake', 24, 16, 32, 3.2, 6.0, 36, 125, UHD770],
  // LGA1851 — Core Ultra 200S (Arrow Lake, sem Hyper-Threading)
  ['Core Ultra 5 225F', 'LGA1851', 'Arrow Lake', 10, 4, 10, 3.3, 4.9, 20, 65, null],
  ['Core Ultra 5 225', 'LGA1851', 'Arrow Lake', 10, 4, 10, 3.3, 4.9, 20, 65, IG],
  ['Core Ultra 5 245KF', 'LGA1851', 'Arrow Lake', 14, 8, 14, 4.2, 5.2, 24, 125, null],
  ['Core Ultra 5 245K', 'LGA1851', 'Arrow Lake', 14, 8, 14, 4.2, 5.2, 24, 125, IG],
  ['Core Ultra 7 265F', 'LGA1851', 'Arrow Lake', 20, 12, 20, 2.4, 5.3, 30, 65, null],
  ['Core Ultra 7 265KF', 'LGA1851', 'Arrow Lake', 20, 12, 20, 3.9, 5.5, 30, 125, null],
  ['Core Ultra 7 265K', 'LGA1851', 'Arrow Lake', 20, 12, 20, 3.9, 5.5, 30, 125, IG],
  ['Core Ultra 9 285K', 'LGA1851', 'Arrow Lake', 24, 16, 24, 3.7, 5.7, 36, 125, IG],
];

function cpus(marca: 'AMD' | 'Intel', linhas: LinhaCpu[]): Rascunho[] {
  return linhas.map(([modelo, socket, arquitetura, nucleos, nucleosEficiencia, threads, baseGHz, boostGHz, cacheMB, tdpW, graficoIntegrado]) => ({
    marca, modelo,
    specs: { categoria: 'processadores', socket, arquitetura, nucleos, nucleosEficiencia, threads, baseGHz, boostGHz, cacheMB, tdpW, graficoIntegrado },
    fontesSpecs: [marca === 'AMD' ? FONTE.amdCpu : FONTE.intelArk],
  }));
}

// ---- placas de vídeo: um produto por modelo de GPU ---------------------------------------------
// [modelo, chip (faceta), VRAM GB, memória, TGP/TBP W, fonte recomendada W (null = não confirmada), índice atribuído]
type LinhaGpu = [string, string, number, string, number | null, number | null, number];
const NVIDIA_GPU: LinhaGpu[] = [
  ['GeForce RTX 3050 6GB', 'RTX 3050', 6, 'GDDR6', 70, 300, 52],
  ['GeForce RTX 3050 8GB', 'RTX 3050', 8, 'GDDR6', 130, 550, 68],
  ['GeForce RTX 3060 12GB', 'RTX 3060', 12, 'GDDR6', 170, 550, 86],
  ['GeForce RTX 4060', 'RTX 4060', 8, 'GDDR6', 115, 550, 100],
  ['GeForce RTX 4060 Ti 8GB', 'RTX 4060 Ti', 8, 'GDDR6', 160, 550, 119],
  ['GeForce RTX 4060 Ti 16GB', 'RTX 4060 Ti', 16, 'GDDR6', 165, 550, 123],
  ['GeForce RTX 4070', 'RTX 4070', 12, 'GDDR6X', 200, 650, 160],
  ['GeForce RTX 4070 SUPER', 'RTX 4070 SUPER', 12, 'GDDR6X', 220, 650, 184],
  ['GeForce RTX 4070 Ti SUPER', 'RTX 4070 Ti SUPER', 16, 'GDDR6X', 285, 700, 208],
  ['GeForce RTX 5050', 'RTX 5050', 8, 'GDDR6', 130, 550, 94],
  ['GeForce RTX 5060', 'RTX 5060', 8, 'GDDR7', 145, 550, 121],
  ['GeForce RTX 5060 Ti 8GB', 'RTX 5060 Ti', 8, 'GDDR7', 180, 600, 134],
  ['GeForce RTX 5060 Ti 16GB', 'RTX 5060 Ti', 16, 'GDDR7', 180, 600, 138],
  ['GeForce RTX 5070', 'RTX 5070', 12, 'GDDR7', 250, 650, 192],
  ['GeForce RTX 5070 Ti', 'RTX 5070 Ti', 16, 'GDDR7', 300, 750, 236],
  ['GeForce RTX 5080', 'RTX 5080', 16, 'GDDR7', 360, 850, 266],
  ['GeForce RTX 5090', 'RTX 5090', 32, 'GDDR7', 575, 1000, 375],
];
const AMD_GPU: LinhaGpu[] = [
  ['Radeon RX 6600', 'RX 6600', 8, 'GDDR6', 132, null, 84],
  ['Radeon RX 6650 XT', 'RX 6650 XT', 8, 'GDDR6', 180, 500, 101],
  ['Radeon RX 6750 XT', 'RX 6750 XT', 12, 'GDDR6', 250, 650, 133],
  ['Radeon RX 7600', 'RX 7600', 8, 'GDDR6', 165, 550, 102],
  ['Radeon RX 7600 XT', 'RX 7600 XT', 16, 'GDDR6', 190, 600, 106],
  ['Radeon RX 7700 XT', 'RX 7700 XT', 12, 'GDDR6', 245, 700, 150],
  ['Radeon RX 7800 XT', 'RX 7800 XT', 16, 'GDDR6', 263, 700, 168],
  ['Radeon RX 7900 GRE', 'RX 7900 GRE', 16, 'GDDR6', 260, null, 180],
  ['Radeon RX 7900 XT', 'RX 7900 XT', 20, 'GDDR6', 315, 750, 214],
  ['Radeon RX 7900 XTX', 'RX 7900 XTX', 24, 'GDDR6', 355, 800, 250],
  ['Radeon RX 9050', 'RX 9050', 8, 'GDDR6', null, null, 90],
  ['Radeon RX 9060 XT 8GB', 'RX 9060 XT', 8, 'GDDR6', 150, null, 124],
  ['Radeon RX 9060 XT 16GB', 'RX 9060 XT', 16, 'GDDR6', 160, null, 128],
  ['Radeon RX 9070', 'RX 9070', 16, 'GDDR6', 220, 650, 205],
  ['Radeon RX 9070 XT', 'RX 9070 XT', 16, 'GDDR6', 304, 750, 232],
];
const INTEL_GPU: LinhaGpu[] = [
  ['Arc A750', 'Arc A750', 8, 'GDDR6', 225, null, 88],
  ['Arc A770 16GB', 'Arc A770', 16, 'GDDR6', 225, null, 97],
  ['Arc B570', 'Arc B570', 10, 'GDDR6', 150, null, 92],
  ['Arc B580', 'Arc B580', 12, 'GDDR6', 190, null, 107],
];

function gpus(marca: 'NVIDIA' | 'AMD' | 'Intel', fonte: string, linhas: LinhaGpu[]): Rascunho[] {
  return linhas.map(([modelo, chip, vramGB, tipoMemoria, tgpW, fonteRecomendadaW, indice]) => ({
    marca, modelo, indice,
    // Comprimento varia por fabricante da placa: não há um valor único para o modelo de GPU.
    specs: { categoria: 'placas-de-video', chip, vramGB, tipoMemoria, tgpW, comprimentoMm: null, fonteRecomendadaW },
    fontesSpecs: tgpW !== null || fonteRecomendadaW !== null ? [fonte] : [],
  }));
}

// ---- placas-mãe ---------------------------------------------------------------------------------
type LinhaMb = [string, string, Socket, string, 'ATX' | 'mATX' | 'ITX', 'DDR4' | 'DDR5', boolean | null];
const PLACAS_MAE: LinhaMb[] = [
  ['ASUS', 'Prime A520M-K', 'AM4', 'A520', 'mATX', 'DDR4', false],
  ['Gigabyte', 'B550M Aorus Elite Rev 1.3', 'AM4', 'B550', 'mATX', 'DDR4', false],
  ['ASUS', 'TUF Gaming B550M-Plus', 'AM4', 'B550', 'mATX', 'DDR4', false],
  ['MSI', 'PRO A620M-B EVO', 'AM5', 'A620', 'mATX', 'DDR5', false],
  ['ASUS', 'TUF Gaming A620AM-PLUS', 'AM5', 'A620', 'mATX', 'DDR5', false],
  ['ASUS', 'B650M-AYW Wi-Fi', 'AM5', 'B650', 'mATX', 'DDR5', true],
  ['Gigabyte', 'B650M Gaming WiFi Rev 1.0', 'AM5', 'B650', 'mATX', 'DDR5', true],
  ['MSI', 'B850M Gaming Plus WIFI6E', 'AM5', 'B850', 'mATX', 'DDR5', true],
  ['ASUS', 'TUF Gaming B850-PLUS WIFI', 'AM5', 'B850', 'ATX', 'DDR5', true],
  ['Gigabyte', 'X870 AORUS ELITE WIFI7', 'AM5', 'X870', 'ATX', 'DDR5', true],
  ['MSI', 'X870E Gaming Plus WIFI', 'AM5', 'X870E', 'ATX', 'DDR5', true],
  ['Gigabyte', 'H610M S2H DDR4', 'LGA1700', 'H610', 'mATX', 'DDR4', false],
  ['ASUS', 'Prime B760M-A D4', 'LGA1700', 'B760', 'mATX', 'DDR4', false],
  ['MSI', 'PRO B760M-P (DDR5)', 'LGA1700', 'B760', 'mATX', 'DDR5', false],
  ['ASUS', 'Prime Z790-P Wi-Fi', 'LGA1700', 'Z790', 'ATX', 'DDR5', true],
  ['ASUS', 'B860M AYW Gaming WIFI', 'LGA1851', 'B860', 'mATX', 'DDR5', true],
  ['ASUS', 'Z890 AYW Gaming WIFI W', 'LGA1851', 'Z890', 'ATX', 'DDR5', true],
  ['ASUS', 'Prime Z890-P WIFI', 'LGA1851', 'Z890', 'ATX', 'DDR5', true],
];

// ---- memória RAM --------------------------------------------------------------------------------
type LinhaRam = [string, string, 'DDR4' | 'DDR5', number, number, number, number];
const MEMORIAS: LinhaRam[] = [
  ['Kingston', 'Fury Beast 8GB DDR4 3200 CL16', 'DDR4', 8, 1, 3200, 16],
  ['Kingston', 'Fury Beast 16GB DDR4 3200 CL16', 'DDR4', 16, 1, 3200, 16],
  ['Kingston', 'Fury Beast 16GB (2x8) DDR4 3200 CL16', 'DDR4', 16, 2, 3200, 16],
  ['Corsair', 'Vengeance LPX 32GB (2x16) DDR4 3200 CL16', 'DDR4', 32, 2, 3200, 16],
  ['Kingston', 'Fury Beast 32GB (2x16) DDR4 3600 CL18', 'DDR4', 32, 2, 3600, 18],
  ['Kingston', 'Fury Beast 16GB DDR5 5600 CL40', 'DDR5', 16, 1, 5600, 40],
  ['Kingston', 'Fury Beast 32GB (2x16) DDR5 6000 CL40', 'DDR5', 32, 2, 6000, 40],
  ['Kingston', 'Fury Beast EXPO 32GB (2x16) DDR5 6000 CL30', 'DDR5', 32, 2, 6000, 30],
  ['Kingston', 'Fury Beast 64GB (2x32) DDR5 5200 CL40', 'DDR5', 64, 2, 5200, 40],
  ['Kingston', 'Fury Beast RGB EXPO Branca 64GB (2x32) DDR5 6000 CL36', 'DDR5', 64, 2, 6000, 36],
];

// ---- armazenamento ------------------------------------------------------------------------------
type LinhaSsd = [string, string, string | undefined, number, string, number, number];
const SSDS: LinhaSsd[] = [
  ['Kingston', 'A400 480GB', undefined, 480, 'SATA III', 500, 450],
  ['Kingston', 'A400 960GB', undefined, 960, 'SATA III', 500, 450],
  ['Kingston', 'NV3 500GB', undefined, 500, 'NVMe PCIe 4.0', 5000, 3000],
  ['Kingston', 'NV3 1TB', undefined, 1000, 'NVMe PCIe 4.0', 6000, 4000],
  ['Kingston', 'NV3 2TB', undefined, 2000, 'NVMe PCIe 4.0', 6000, 5000],
  ['WD_Black', 'SN850X 1TB c/ heatsink', 'wd-black-sn850x-1tb-c-heatsink', 1000, 'NVMe PCIe 4.0', 7300, 6300],
  ['WD_Black', 'SN850X 2TB', undefined, 2000, 'NVMe PCIe 4.0', 7300, 6600],
  ['Crucial', 'T705 2TB', undefined, 2000, 'NVMe PCIe 5.0', 14500, 12700],
];

// ---- fontes -------------------------------------------------------------------------------------
type LinhaFonte = [string, string, number, string, 'full' | 'semi' | 'nao' | null, boolean | null];
const FONTES: LinhaFonte[] = [
  ['MSI', 'MAG A550BN', 550, '80 Plus Bronze', 'nao', false],
  ['MSI', 'MAG A650BNL', 650, '80 Plus Bronze', 'nao', false],
  ['MSI', 'MAG A750BN PCIE5', 750, '80 Plus Bronze', 'nao', true],
  ['MSI', 'MAG A750GN PCIE5', 750, '80 Plus Gold', 'nao', true],
  ['Cooler Master', 'MWE Gold 750 V3', 750, '80 Plus Gold', null, null],
  ['SuperFrame', 'Leadex III 850W', 850, '80 Plus Gold', 'full', null],
  ['Corsair', 'RM1000e', 1000, '80 Plus Gold', 'full', true],
];

// ---- coolers: poucas opções (básico, intermediário, premium) ------------------------------------
// [marca, modelo, tipo, radiador mm, altura mm (só com página oficial), índice = capacidade térmica estimada em W, fontes]
type LinhaCooler = [string, string, 'air' | 'aio', number | null, number | null, number, string[]];
const COOLERS: LinhaCooler[] = [
  ['DeepCool', 'AG400 G2 ARGB', 'air', null, null, 150, []],
  ['be quiet!', 'Pure Rock 3 LX', 'air', null, null, 180, []],
  ['Thermalright', 'Peerless Assassin 120', 'air', null, 157, 230, ['https://www.thermalright.com/product/peerless-assassin-120-black/']],
  ['Noctua', 'NH-D15 G2 HBC', 'air', null, 168, 265, ['https://noctua.at/en/nh-d15-g2-hbc']],
  ['Arctic', 'Liquid Freezer III 240', 'aio', 240, null, 250, []],
  ['DeepCool', 'LS720 SE 360 ARGB', 'aio', 360, null, 285, []],
  ['Corsair', 'iCUE LINK TITAN 360 RX LCD', 'aio', 360, null, 300, []],
];

// ---- gabinetes ----------------------------------------------------------------------------------
type LinhaGab = [string, string, string, number | null, number | null, number | null, string[]];
const GABINETES: LinhaGab[] = [
  ['NZXT', 'H5 Flow Preto', 'Mid-Tower', 410, 170, 2, ['https://nzxt.com/product/h5-flow']],
  ['Montech', 'AIR 903 Base Preto', 'Mid-Tower', null, null, 3, []],
  ['Corsair', '3500X RS-R ARGB Preto', 'Mid-Tower', null, null, 3, []],
  ['Corsair', '2500D Airflow Branco', 'Mid-Tower mATX', null, null, 0, []],
];

const RASCUNHOS: Record<Categoria, Rascunho[]> = {
  processadores: [...cpus('AMD', AMD_CPU), ...cpus('Intel', INTEL_CPU)],
  'placas-mae': PLACAS_MAE.map(([marca, modelo, socket, chipset, formato, memoria, wifi]) => ({
    marca, modelo, specs: { categoria: 'placas-mae', socket, chipset, formato, memoria, wifi },
  })),
  'memoria-ram': MEMORIAS.map(([marca, modelo, tipo, capacidadeGB, modulos, velocidadeMTs, cl]) => ({
    marca, modelo, specs: { categoria: 'memoria-ram', tipo, capacidadeGB, modulos, velocidadeMTs, cl },
  })),
  'placas-de-video': [...gpus('NVIDIA', FONTE.nvidia, NVIDIA_GPU), ...gpus('AMD', FONTE.amdGpu, AMD_GPU), ...gpus('Intel', FONTE.intelArk, INTEL_GPU)],
  armazenamento: SSDS.map(([marca, modelo, id, capacidadeGB, iface, leituraMBs, gravacaoMBs]) => ({
    id, marca, modelo, specs: { categoria: 'armazenamento', capacidadeGB, interface: iface, leituraMBs, gravacaoMBs },
  })),
  fontes: FONTES.map(([marca, modelo, potenciaW, eficiencia, modular, conector12V2x6]) => ({
    marca, modelo, specs: { categoria: 'fontes', potenciaW, eficiencia, modular, conector12V2x6 },
  })),
  coolers: COOLERS.map(([marca, modelo, tipo, radiadorMm, alturaMm, indice, fontesSpecs]) => ({
    marca, modelo, indice, fontesSpecs, specs: { categoria: 'coolers', tipo, radiadorMm, alturaMm },
  })),
  gabinetes: GABINETES.map(([marca, modelo, formato, gpuMaxMm, coolerMaxMm, fansInclusos, fontesSpecs]) => ({
    marca, modelo, fontesSpecs, specs: { categoria: 'gabinetes', formato, gpuMaxMm, coolerMaxMm, fansInclusos },
  })),
};

/** Monta os produtos de todas as categorias (sem preço) e depois aplica a tabela de preços. */
export function gerarCatalogo(): Record<Categoria, Produto[]> {
  const semPreco = CATEGORIAS.flatMap((categoria) =>
    RASCUNHOS[categoria].map((r) => {
      const id = r.id ?? kebab(`${r.marca} ${r.modelo}`);
      const indice = indiceCalculado(r.specs) ?? r.indice;
      if (indice === undefined) throw new Error(`${id}: categoria de índice atribuído sem índice na tabela`);
      return {
        id, slug: id, categoria, marca: r.marca, modelo: r.modelo, specs: r.specs, indice,
        imagens: [{ src: ARTE[categoria].src, alt: `Blueprint de ${ARTE[categoria].nome}: ${r.marca} ${r.modelo}`, credito: 'Ilustração original TechStore', licenca: 'Própria' }],
        fontesSpecs: r.fontesSpecs ?? [],
      };
    }),
  );
  const precos = tabelaDePrecos(semPreco);
  const out = Object.fromEntries(CATEGORIAS.map((c) => [c, [] as Produto[]])) as Record<Categoria, Produto[]>;
  for (const p of semPreco) {
    const { imagens, fontesSpecs, ...resto } = p;
    out[p.categoria].push({ ...resto, preco: { pix: precos.get(p.id)!, definidoEm: TABELA_DE_PRECOS }, imagens, fontesSpecs });
  }
  // Ordem do arquivo: do mais barato para o mais caro (a listagem também abre assim).
  for (const c of CATEGORIAS) out[c].sort((a, b) => a.preco.pix - b.preco.pix || a.modelo.localeCompare(b.modelo, 'pt-BR', { numeric: true }));
  return out;
}

/** docs/precos/tabela.md: índice e preço de cada produto, por categoria (gerado; não editar à mão). */
function tabelaMarkdown(cat: Record<Categoria, Produto[]>): string {
  const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const ind = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 });
  const partes = [
    `# Tabela de preços TechStore — ${TABELA_DE_PRECOS.split('-').reverse().join('/')}`,
    '',
    'Gerada por `node scripts/gerar-catalogo.ts` (não editar à mão). Método e fórmulas: `docs/precos/metodo.md`.',
  ];
  for (const c of CATEGORIAS) {
    partes.push('', `## ${c} (${cat[c].length})`, '', `Fórmula: ${descreverFormula(c)}.`, '', '| Produto | Índice | PIX |', '|---|--:|--:|');
    for (const p of cat[c]) partes.push(`| ${p.marca} ${p.modelo} | ${ind(p.indice)} | ${brl(p.preco.pix)} |`);
  }
  return `${partes.join('\n')}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const cat = gerarCatalogo();
  for (const c of CATEGORIAS) {
    writeFileSync(resolve(raiz, 'src', 'content', 'produtos', `${c}.json`), `${JSON.stringify(cat[c], null, 2)}\n`);
  }
  const resumo = CATEGORIAS.map((c) => `${c}: ${cat[c].length}`).join(', ');
  console.log(`gerar-catalogo: ${CATEGORIAS.reduce((s, c) => s + cat[c].length, 0)} produtos (${resumo}) · tabela ${TABELA_DE_PRECOS}`);
  writeFileSync(resolve(raiz, 'docs', 'precos', 'tabela.md'), tabelaMarkdown(cat));
  if (process.argv.includes('--tabela')) {
    for (const c of CATEGORIAS) {
      console.log(`\n## ${c}`);
      for (const p of cat[c]) console.log(`${p.indice.toFixed(1).padStart(6)}  R$ ${p.preco.pix.toFixed(2).padStart(9)}  ${p.marca} ${p.modelo}`);
    }
  }
}
