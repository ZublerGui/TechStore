// Pausa por visibilidade (M1). Dono: motion.
// O canvas 3D é fixed (sempre "visível"), então a decisão é pela visibilidade dos CAPÍTULOS que o usam,
// observados com IntersectionObserver, somada a `document.hidden` (visibilitychange).

export interface Vigia {
  /** Capítulos visíveis agora (por id). */
  readonly visiveis: ReadonlySet<string>;
  /** true se a aba está visível e pelo menos um capítulo observado intersecta o viewport. */
  readonly ativo: boolean;
  destruir(): void;
}

export interface OpcoesVigia {
  /** Elementos observados; a chave é o `id` (ou `data-capitulo`). */
  alvos: readonly Element[];
  /** Chamado sempre que `visiveis` ou `document.hidden` mudam. */
  aoMudar: (estado: { visiveis: ReadonlySet<string>; ativo: boolean }) => void;
  /** Margem do IntersectionObserver (padrão: 10% para preparar o quadro antes de entrar). */
  rootMargin?: string;
}

function chave(el: Element): string {
  return (el as HTMLElement).dataset['capitulo'] ?? el.id;
}

export function vigiarCapitulos({ alvos, aoMudar, rootMargin = '10% 0px 10% 0px' }: OpcoesVigia): Vigia {
  const visiveis = new Set<string>();
  const estado = () => ({ visiveis, ativo: !document.hidden && visiveis.size > 0 });

  const io = new IntersectionObserver(
    (entradas) => {
      for (const e of entradas) {
        if (e.isIntersecting) visiveis.add(chave(e.target));
        else visiveis.delete(chave(e.target));
      }
      aoMudar(estado());
    },
    { rootMargin, threshold: 0 },
  );
  alvos.forEach((a) => io.observe(a));

  const aoVisibilidade = () => aoMudar(estado());
  document.addEventListener('visibilitychange', aoVisibilidade);

  return {
    get visiveis() {
      return visiveis;
    },
    get ativo() {
      return estado().ativo;
    },
    destruir() {
      io.disconnect();
      document.removeEventListener('visibilitychange', aoVisibilidade);
    },
  };
}

/** Resolve quando o elemento chega perto do viewport (margem em % da altura). */
export function quandoPerto(el: Element, margem = '100%'): Promise<void> {
  return new Promise((resolve) => {
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          io.disconnect();
          resolve();
        }
      },
      { rootMargin: `${margem} 0px ${margem} 0px` },
    );
    io.observe(el);
  });
}
