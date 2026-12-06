// Rótulos e resumo de specs por categoria (domínio de loja). Dado `null` vira "não informado".
import type { Produto } from '../../lib/catalog/types.ts';

export interface LinhaSpec { rotulo: string; valor: string; nulo: boolean }

const NAO_INFORMADO = 'não informado';
const sim = (v: boolean | null) => (v === null ? null : v ? 'sim' : 'não');
const num = (v: number | null, un: string) => (v === null ? null : `${new Intl.NumberFormat('pt-BR').format(v)} ${un}`);

export function linhasSpecs(p: Produto): LinhaSpec[] {
  const s = p.specs;
  let l: [string, string | number | null][] = [];
  switch (s.categoria) {
    case 'processadores':
      l = [['Soquete', s.socket], ['Núcleos', s.nucleos], ['Threads', s.threads], ['Boost', `${s.boostGHz.toString().replace('.', ',')} GHz`], ['TDP', num(s.tdpW, 'W')]];
      break;
    case 'placas-mae':
      l = [['Soquete', s.socket], ['Chipset', s.chipset], ['Formato', s.formato], ['Memória', s.memoria], ['Wi-Fi', sim(s.wifi)]];
      break;
    case 'memoria-ram':
      l = [['Tipo', s.tipo], ['Capacidade', `${s.capacidadeGB} GB`], ['Módulos', s.modulos], ['Velocidade', `${s.velocidadeMTs} MT/s`], ['Latência', `CL${s.cl}`]];
      break;
    case 'placas-de-video':
      l = [['Chip', s.chip], ['VRAM', `${s.vramGB} GB`], ['Memória', s.tipoMemoria], ['TGP', num(s.tgpW, 'W')], ['Comprimento', num(s.comprimentoMm, 'mm')], ['Fonte recomendada', num(s.fonteRecomendadaW, 'W')]];
      break;
    case 'armazenamento':
      l = [['Capacidade', `${s.capacidadeGB} GB`], ['Interface', s.interface], ['Leitura', num(s.leituraMBs, 'MB/s')], ['Gravação', num(s.gravacaoMBs, 'MB/s')]];
      break;
    case 'fontes':
      l = [['Potência', `${s.potenciaW} W`], ['Eficiência', s.eficiencia], ['Modular', s.modular], ['Conector 12V-2x6', sim(s.conector12V2x6)]];
      break;
    case 'coolers':
      l = [['Tipo', s.tipo === 'aio' ? 'Water cooler (AIO)' : 'Air cooler'], ['Radiador', num(s.radiadorMm, 'mm')], ['Altura', num(s.alturaMm, 'mm')]];
      break;
    case 'gabinetes':
      l = [['Formato', s.formato], ['GPU máx.', num(s.gpuMaxMm, 'mm')], ['Cooler máx.', num(s.coolerMaxMm, 'mm')], ['Fans inclusos', s.fansInclusos]];
      break;
  }
  return l.map(([rotulo, v]) => ({ rotulo, valor: v === null || v === undefined ? NAO_INFORMADO : String(v), nulo: v === null || v === undefined }));
}

/** Até 4 specs não nulas para o card. */
export function resumoSpecs(p: Produto): LinhaSpec[] {
  return linhasSpecs(p).filter((x) => !x.nulo).slice(0, 4);
}
