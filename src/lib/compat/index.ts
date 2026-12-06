// Regras de compatibilidade (C6). Funções puras sobre `Produto`.
// Regra de ouro: dado `null` (ou peça ausente) → 'nao-verificavel' ("não foi possível checar"), NUNCA "compatível".
import type { Categoria, Produto, Specs } from '../catalog/types.ts';

export type StatusCompat = 'compativel' | 'incompativel' | 'nao-verificavel';
export type RegraCompat = 'socket' | 'memoria' | 'fonte' | 'gpu-gabinete' | 'cooler-gabinete';

export interface ResultadoCompat {
  regra: RegraCompat;
  status: StatusCompat;
  /** Frase pt-BR pronta para a UI. */
  mensagem: string;
}

/** Margem sobre (TDP da CPU + TGP da GPU) para o resto do sistema e picos. */
export const MARGEM_FONTE = 1.3;

export const TEXTO_NAO_VERIFICAVEL = 'não foi possível checar';

type De<C extends Categoria> = Extract<Specs, { categoria: C }>;

function specs<C extends Categoria>(p: Produto, c: C): De<C> {
  if (p.specs.categoria !== c) throw new Error(`Esperava produto de "${c}", recebi "${p.specs.categoria}" (${p.id})`);
  return p.specs as De<C>;
}

const nome = (p: Produto) => `${p.marca} ${p.modelo}`;
const r = (regra: RegraCompat, status: StatusCompat, mensagem: string): ResultadoCompat => ({ regra, status, mensagem });
const nv = (regra: RegraCompat, porque: string) => r(regra, 'nao-verificavel', `${TEXTO_NAO_VERIFICAVEL}: ${porque}`);

/** Soquete do processador = soquete da placa-mãe. */
export function checarSocket(cpu: Produto, placa: Produto): ResultadoCompat {
  const c = specs(cpu, 'processadores');
  const m = specs(placa, 'placas-mae');
  return c.socket === m.socket
    ? r('socket', 'compativel', `Mesmo soquete (${c.socket}).`)
    : r('socket', 'incompativel', `O processador usa ${c.socket} e a placa-mãe é ${m.socket}.`);
}

/** Tipo da memória (DDR4/DDR5) = tipo aceito pela placa-mãe. */
export function checarMemoria(placa: Produto, ram: Produto): ResultadoCompat {
  const m = specs(placa, 'placas-mae');
  const k = specs(ram, 'memoria-ram');
  return m.memoria === k.tipo
    ? r('memoria', 'compativel', `A placa-mãe aceita ${m.memoria}.`)
    : r('memoria', 'incompativel', `A placa-mãe aceita ${m.memoria} e o módulo é ${k.tipo}.`);
}

/**
 * Fonte: potência ≥ max( fonte recomendada pelo fabricante da GPU , (TDP da CPU + TGP da GPU) × 1,3 ).
 * Cada parcela só entra se o dado existir. Sem nenhuma das duas → não verificável.
 * Com a CPU ausente, só vale a recomendação da GPU (sem ela, não verificável).
 */
export function checarFonte(gpu: Produto, fonte: Produto, cpu?: Produto): ResultadoCompat {
  const g = specs(gpu, 'placas-de-video');
  const f = specs(fonte, 'fontes');
  const tdp = cpu ? specs(cpu, 'processadores').tdpW : null;
  const exigencias: number[] = [];
  if (g.fonteRecomendadaW !== null) exigencias.push(g.fonteRecomendadaW);
  if (g.tgpW !== null && tdp !== null) exigencias.push(Math.ceil((g.tgpW + tdp) * MARGEM_FONTE));
  if (exigencias.length === 0) {
    return nv('fonte', 'faltam o TGP/fonte recomendada da placa de vídeo ou o TDP do processador');
  }
  const minimo = Math.max(...exigencias);
  return f.potenciaW >= minimo
    ? r('fonte', 'compativel', `${f.potenciaW} W atende o mínimo estimado de ${minimo} W.`)
    : r('fonte', 'incompativel', `${f.potenciaW} W fica abaixo do mínimo estimado de ${minimo} W.`);
}

/** Comprimento da placa de vídeo ≤ espaço máximo do gabinete. */
export function checarGpuGabinete(gpu: Produto, gabinete: Produto): ResultadoCompat {
  const g = specs(gpu, 'placas-de-video');
  const c = specs(gabinete, 'gabinetes');
  if (g.comprimentoMm === null) return nv('gpu-gabinete', `falta o comprimento de ${nome(gpu)}`);
  if (c.gpuMaxMm === null) return nv('gpu-gabinete', `falta o espaço para placa de vídeo de ${nome(gabinete)}`);
  return g.comprimentoMm <= c.gpuMaxMm
    ? r('gpu-gabinete', 'compativel', `${g.comprimentoMm} mm cabe nos ${c.gpuMaxMm} mm do gabinete.`)
    : r('gpu-gabinete', 'incompativel', `${g.comprimentoMm} mm não cabe nos ${c.gpuMaxMm} mm do gabinete.`);
}

/** Altura do cooler a ar ≤ espaço máximo do gabinete. Water cooler: o suporte a radiador não é modelado. */
export function checarCoolerGabinete(cooler: Produto, gabinete: Produto): ResultadoCompat {
  const k = specs(cooler, 'coolers');
  const c = specs(gabinete, 'gabinetes');
  if (k.tipo === 'aio') return nv('cooler-gabinete', 'o suporte a radiador do gabinete não é verificado');
  if (k.alturaMm === null) return nv('cooler-gabinete', `falta a altura de ${nome(cooler)}`);
  if (c.coolerMaxMm === null) return nv('cooler-gabinete', `falta a altura máxima de cooler de ${nome(gabinete)}`);
  return k.alturaMm <= c.coolerMaxMm
    ? r('cooler-gabinete', 'compativel', `${k.alturaMm} mm cabe nos ${c.coolerMaxMm} mm do gabinete.`)
    : r('cooler-gabinete', 'incompativel', `${k.alturaMm} mm não cabe nos ${c.coolerMaxMm} mm do gabinete.`);
}

export interface Selecao {
  processador?: Produto; placaMae?: Produto; memoria?: Produto; placaDeVideo?: Produto;
  fonte?: Produto; cooler?: Produto; gabinete?: Produto;
}

/** Roda toda regra cujos dois lados (ou, na fonte, GPU + fonte) estão presentes. */
export function checarSelecao(s: Selecao): ResultadoCompat[] {
  const out: ResultadoCompat[] = [];
  if (s.processador && s.placaMae) out.push(checarSocket(s.processador, s.placaMae));
  if (s.placaMae && s.memoria) out.push(checarMemoria(s.placaMae, s.memoria));
  if (s.placaDeVideo && s.fonte) out.push(checarFonte(s.placaDeVideo, s.fonte, s.processador));
  if (s.placaDeVideo && s.gabinete) out.push(checarGpuGabinete(s.placaDeVideo, s.gabinete));
  if (s.cooler && s.gabinete) out.push(checarCoolerGabinete(s.cooler, s.gabinete));
  return out;
}

const CAMPO: Record<Categoria, keyof Selecao> = {
  processadores: 'processador', 'placas-mae': 'placaMae', 'memoria-ram': 'memoria', 'placas-de-video': 'placaDeVideo',
  armazenamento: 'processador', fontes: 'fonte', coolers: 'cooler', gabinetes: 'gabinete',
};

/** Monta uma `Selecao` a partir de uma lista (ex.: itens do carrinho). Vale o primeiro de cada categoria; armazenamento é ignorado. */
export function selecaoDeProdutos(produtos: readonly Produto[]): Selecao {
  const s: Selecao = {};
  for (const p of produtos) {
    if (p.categoria === 'armazenamento') continue;
    const k = CAMPO[p.categoria];
    if (!s[k]) s[k] = p;
  }
  return s;
}

/** Rótulo curto para a UI. */
export function rotuloStatus(s: StatusCompat): string {
  return s === 'compativel' ? 'compatível' : s === 'incompativel' ? 'incompatível' : TEXTO_NAO_VERIFICAVEL;
}

/** Pior status do conjunto: incompatível > não verificável > compatível. Lista vazia → não verificável. */
export function statusGeral(rs: readonly ResultadoCompat[]): StatusCompat {
  if (rs.length === 0) return 'nao-verificavel';
  if (rs.some((x) => x.status === 'incompativel')) return 'incompativel';
  if (rs.some((x) => x.status === 'nao-verificavel')) return 'nao-verificavel';
  return 'compativel';
}
