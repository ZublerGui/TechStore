// Registro de FPS (M6). Dono: motion. Sem custo quando ninguém lê: só guarda as últimas amostras.
// A QA lê `window.__motionFPS` (Playwright) ou abre a home com ?fps para ver o medidor e o console.

export interface AmostraFPS {
  fonte: 'stage' | 'pagina';
  fps: number;
  dpr?: number | undefined;
  p5?: number | undefined;
  longos?: number | undefined;
  /** Fase da janela: 'carga' até o 1º scroll (inclui a inicialização do 3D), 'scroll' se houve scroll nela, 'parado' depois. */
  fase?: 'carga' | 'scroll' | 'parado' | undefined;
  /** Só nas amostras 'stage': qual cena foi medida (o vidro mira ≤ 30 fps; a GPU acompanha a tela). */
  cena?: 'vidro' | 'gpu' | undefined;
  t: number;
}

type Janela = Window & { __motionFPS?: AmostraFPS[] };

export function registrarFPS(fonte: AmostraFPS['fonte'], fps: number, dpr?: number, extra: Partial<AmostraFPS> = {}): void {
  const w = window as Janela;
  const lista = (w.__motionFPS ??= []);
  lista.push({ fonte, fps: Math.round(fps * 10) / 10, dpr, ...extra, t: Math.round(performance.now()) });
  if (lista.length > 120) lista.splice(0, lista.length - 120);
  if (document.documentElement.dataset['fps'] !== undefined) {
    console.info(`[fps] ${fonte}: ${fps.toFixed(1)}${dpr ? ` · dpr ${dpr.toFixed(2)}` : ''}${extra.p5 ? ` · p5 ${extra.p5.toFixed(1)}` : ''}${extra.longos ? ` · ${extra.longos} quadros > 50 ms` : ''}`);
  }
}
