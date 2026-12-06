// "Só depois do LCP" (M1). Dono: motion.
// O 3D (chunk three) só é pedido depois de: evento load + primeira entrada de LCP + tempo ocioso.
// Se o usuário rolar até um capítulo 3D antes disso, o `quandoPerto` do chamador antecipa.

function carregado(): Promise<void> {
  if (document.readyState === 'complete') return Promise.resolve();
  return new Promise((r) => addEventListener('load', () => r(), { once: true }));
}

function lcpVisto(limiteMs: number): Promise<void> {
  return new Promise((resolve) => {
    let feito = false;
    const fim = () => {
      if (feito) return;
      feito = true;
      po?.disconnect();
      resolve();
    };
    let po: PerformanceObserver | undefined;
    try {
      if (PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')) {
        po = new PerformanceObserver((lista) => {
          if (lista.getEntries().length) fim();
        });
        po.observe({ type: 'largest-contentful-paint', buffered: true });
      } else {
        // Firefox/Safari sem LCP: o load já cobre a imagem do poster.
        fim();
      }
    } catch {
      fim();
    }
    setTimeout(fim, limiteMs);
  });
}

function ocioso(limiteMs: number): Promise<void> {
  return new Promise((r) => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => r(), { timeout: limiteMs });
    else setTimeout(r, 200);
  });
}

/** Resolve depois do LCP e com a thread principal ociosa. */
export async function depoisDoLCP(): Promise<void> {
  await carregado();
  await lcpVisto(4000);
  await ocioso(2500);
}
