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

/**
 * Espera a página "assentar": `n` quadros seguidos com intervalo < 25 ms (ou `limiteMs`).
 * Logo após o load o processo de GPU ainda está rasterizando a página (grain, vidros, fontes); criar o
 * contexto WebGL e linkar shaders nessa hora vira espera síncrona de 400–900 ms na thread principal (M6, Q5).
 * Com a GPU livre, o mesmo trabalho custa poucos ms.
 */
function quadrosCalmos(n: number, limiteMs: number): Promise<void> {
  return new Promise((resolve) => {
    const inicio = performance.now();
    let anterior = inicio;
    let seguidos = 0;
    const passo = (t: number) => {
      seguidos = t - anterior < 25 ? seguidos + 1 : 0;
      anterior = t;
      if (seguidos >= n || t - inicio > limiteMs || document.hidden) resolve();
      else requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  });
}

/** Resolve depois do load e da primeira entrada de LCP (sem esperar ociosidade). */
export async function lcpPronto(): Promise<void> {
  await carregado();
  await lcpVisto(4000);
}

/** Resolve depois do LCP, com a thread principal ociosa e a página já assentada. */
export async function depoisDoLCP(): Promise<void> {
  await lcpPronto();
  await ocioso(2500);
  await quadrosCalmos(20, 3000);
}
