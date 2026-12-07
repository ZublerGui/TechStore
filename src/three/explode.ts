// Matemática da explosão (M3), sem dependência do three: testável com node --test. Dono: motion.

export type V3 = readonly [number, number, number];

/** Partes nomeadas do modelo (preservadas no GLB com gltfpack -kn). Ordem = ordem da pilha. */
export const PARTES = ['backplate', 'pcb', 'chips', 'heatsink', 'heatpipes', 'shroud', 'fan_1', 'fan_2', 'fan_3', 'bracket'] as const;
export type NomeParte = (typeof PARTES)[number];

/** Peso por eixo: a GPU é uma pilha em Z (backplate → PCB → dissipador → shroud → fans). */
export const PESO_EIXOS: V3 = [1, 1, 6];

/**
 * Vetor de explosão = centro da peça − centro do modelo, normalizado (seção 6).
 * `peso` alonga um eixo antes de normalizar (as fans laterais saem para a frente, não para o lado).
 * Se a peça está no centro (vetor ~0), usa `reserva`.
 */
export function vetorExplosao(centroParte: V3, centroModelo: V3, peso: V3 = PESO_EIXOS, reserva: V3 = [0, 0, 1]): [number, number, number] {
  const d: [number, number, number] = [
    (centroParte[0] - centroModelo[0]) * peso[0],
    (centroParte[1] - centroModelo[1]) * peso[1],
    (centroParte[2] - centroModelo[2]) * peso[2],
  ];
  const n = Math.hypot(d[0], d[1], d[2]);
  if (n < 1e-6) return [reserva[0], reserva[1], reserva[2]];
  return [d[0] / n, d[1] / n, d[2] / n];
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** easeInOutCubic */
export function suave(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
}

/** Progresso local de uma peça: começa em `atraso` e dura `duracao` (frações do progresso global). */
export function progressoParte(p: number, atraso: number, duracao: number): number {
  if (duracao <= 0) return p >= atraso ? 1 : 0;
  return suave((p - atraso) / duracao);
}

/**
 * Fases do capítulo 01 no progresso do scrub (0–1):
 *  giro (0–0,2) → explosão (0,12–0,78) → clímax roxo (0,7–0,92, pico em 0,82) → repouso.
 */
export function fases(p: number): { giro: number; explosao: number; climax: number } {
  const giro = suave(p / 0.2);
  const explosao = clamp01((p - 0.12) / 0.66);
  const subida = clamp01((p - 0.7) / 0.12);
  const descida = clamp01((p - 0.82) / 0.1);
  const climax = suave(subida) * (1 - 0.65 * suave(descida));
  return { giro, explosao, climax };
}

/** Coordenadas de tela (px, relativas ao viewport) a partir de NDC. */
export function ndcParaTela(ndcX: number, ndcY: number, largura: number, altura: number): [number, number] {
  return [((ndcX + 1) / 2) * largura, ((1 - ndcY) / 2) * altura];
}

/** DPR limitado (seção 7): ≤ 1,5 no mobile, ≤ 2 no desktop, × fator de qualidade (0,8 por queda de FPS). */
export function dprLimitado(dpr: number, mobile: boolean, fator = 1): number {
  const teto = mobile ? 1.5 : 2;
  return Math.max(0.75, Math.min(dpr || 1, teto) * fator);
}

// ── Etiquetas sem linhas-guia cruzadas (Fase 3, janela estreita) ──────────────────────────

export type P2 = [number, number];
export interface Vaga {
  lado: 'e' | 'd';
  /** linha da coluna, de cima (0) para baixo */
  linha: number;
}

/** Os segmentos AB e CD se cruzam (interseção própria; encostar na ponta não conta)? */
export function cruzam(a: P2, b: P2, c: P2, d: P2): boolean {
  const o = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

function permutacoes(n: number): number[][] {
  if (n === 0) return [[]];
  const r: number[][] = [];
  for (const p of permutacoes(n - 1)) for (let i = 0; i <= p.length; i++) r.push([...p.slice(0, i), n - 1, ...p.slice(i)]);
  return r;
}

/** Todas as escolhas de k índices entre 0..n−1 (ordem crescente). */
function combinacoes(n: number, k: number): number[][] {
  const r: number[][] = [];
  const passo = (ini: number, atual: number[]) => {
    if (atual.length === k) return void r.push([...atual]);
    for (let i = ini; i < n; i++) passo(i + 1, [...atual, i]);
  };
  passo(0, []);
  return r;
}

/**
 * Distribui as etiquetas em 2 colunas × N linhas para as linhas-guia (vaga → peça) não se cruzarem.
 * Testa todas as divisões em duas colunas (C(8,4) = 70) e todas as ordens dentro de cada coluna (4! × 4!):
 * ~40 mil combinações para 8 etiquetas, só no resize. Fica com a de menos cruzamentos; no empate, a mais
 * próxima da ordem natural (01–04 à esquerda, 05–08 à direita, de cima para baixo).
 * `origem(i, vaga)` dá o ponto de saída da linha da etiqueta i naquela vaga.
 */
export function distribuirEtiquetas(alvos: P2[], origem: (i: number, v: Vaga) => P2): Vaga[] {
  const n = alvos.length;
  const meio = Math.ceil(n / 2);
  const permE = permutacoes(meio);
  const permD = permutacoes(n - meio);
  // pontos de saída pré-calculados por etiqueta e vaga
  const saida = (i: number, lado: 'e' | 'd', linha: number) => origem(i, { lado, linha });
  const cache = new Map<string, P2>();
  const o = (i: number, lado: 'e' | 'd', linha: number) => {
    const k = `${i}${lado}${linha}`;
    let p = cache.get(k);
    if (!p) cache.set(k, (p = saida(i, lado, linha)));
    return p;
  };
  let melhor: Vaga[] = [];
  let melhorCusto = Infinity;
  for (const esq of combinacoes(n, meio)) {
    const dir = [...alvos.keys()].filter((i) => !esq.includes(i));
    for (const pe of permE) {
      for (const pd of permD) {
        const vagas: Vaga[] = new Array(n);
        esq.forEach((i, k) => (vagas[i] = { lado: 'e', linha: pe[k]! }));
        dir.forEach((i, k) => (vagas[i] = { lado: 'd', linha: pd[k]! }));
        const natural = vagas.reduce((s, v, i) => s + Math.abs(v.linha - (i % meio)) + (v.lado === (i < meio ? 'e' : 'd') ? 0 : 2), 0);
        if (natural >= melhorCusto) continue; // não ganha nem com 0 cruzamentos
        let cruz = 0;
        for (let a = 0; a < n && cruz * 1000 + natural < melhorCusto; a++) {
          const va = vagas[a]!;
          const oa = o(a, va.lado, va.linha);
          for (let b = a + 1; b < n; b++) {
            const vb = vagas[b]!;
            if (cruzam(oa, alvos[a]!, o(b, vb.lado, vb.linha), alvos[b]!)) cruz++;
          }
        }
        const custo = cruz * 1000 + natural;
        if (custo < melhorCusto) {
          melhorCusto = custo;
          melhor = vagas;
        }
      }
    }
  }
  return melhor;
}

/**
 * Etiquetas da explosão em sanfona (placa deitada): as camadas ficam empilhadas na vertical, então a ordem de
 * altura resolve os cruzamentos. Cada coluna recebe metade das peças, em ordem de altura (linha 0 = mais alta),
 * alternando os lados de cima para baixo; uma peça bem na ponta da tela (ex.: suporte de I/O) vai para o lado
 * dela. Como cada seta chega na ponta da peça do mesmo lado da etiqueta, as setas de uma coluna não se cruzam.
 */
export function vagasPorAltura(alvos: readonly P2[], largura: number): Vaga[] {
  const n = alvos.length;
  const cap = Math.ceil(n / 2);
  const vagas: (Vaga | undefined)[] = new Array(n);
  const ordem = [...alvos.keys()].sort((a, b) => alvos[a]![1] - alvos[b]![1]);
  const conta = { e: 0, d: 0 };
  const lado: ('e' | 'd' | undefined)[] = new Array(n);
  for (const i of ordem) {
    const x = alvos[i]![0];
    const f: 'e' | 'd' | undefined = x < largura * 0.3 ? 'e' : x > largura * 0.7 ? 'd' : undefined;
    if (f && conta[f] < cap) {
      lado[i] = f;
      conta[f]++;
    }
  }
  let ultimo: 'e' | 'd' = 'd';
  for (const i of ordem) {
    if (lado[i]) {
      ultimo = lado[i]!;
      continue;
    }
    const oposto = ultimo === 'e' ? 'd' : 'e';
    const l: 'e' | 'd' = conta[oposto] < cap && (conta[oposto] <= conta[ultimo] || conta[ultimo] >= cap) ? oposto : conta[ultimo] < cap ? ultimo : oposto;
    lado[i] = l;
    conta[l]++;
    ultimo = l;
  }
  const linha = { e: 0, d: 0 };
  for (const i of ordem) {
    const l = lado[i]!;
    vagas[i] = { lado: l, linha: linha[l]++ };
  }
  return vagas as Vaga[];
}
