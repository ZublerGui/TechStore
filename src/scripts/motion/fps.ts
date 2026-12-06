// Medidor de FPS da página (M6). Dono: motion. Só carrega com ?fps (import dinâmico em story.ts).
// Mede intervalos de requestAnimationFrame em janelas de 1 s: média, p5 (pior 5%) e quadros > 50 ms.
// Mostra um rótulo fixo (texto, aria-hidden) e registra em window.__motionFPS para a QA.
import { registrarFPS } from './fps-registro.ts';

export function iniciarMedidor(): () => void {
  document.documentElement.dataset['fps'] = '';
  const rotulo = document.createElement('output');
  rotulo.className = 'medidor-fps';
  rotulo.setAttribute('aria-hidden', 'true');
  document.body.append(rotulo);

  const intervalos: number[] = [];
  let anterior = performance.now();
  let inicioJanela = anterior;
  let id = 0;
  let rolou = false; // já houve scroll (fim da fase de carga)
  let rolouNaJanela = false;
  const aoScroll = () => {
    rolou = true;
    rolouNaJanela = true;
  };
  addEventListener('scroll', aoScroll, { passive: true });

  const quadro = (agora: number) => {
    intervalos.push(agora - anterior);
    anterior = agora;
    if (agora - inicioJanela >= 1000) {
      const ord = [...intervalos].sort((a, b) => b - a);
      const media = 1000 / (intervalos.reduce((a, b) => a + b, 0) / intervalos.length);
      const p5 = 1000 / (ord[Math.floor(ord.length * 0.05)] ?? 16.7);
      const longos = intervalos.filter((i) => i > 50).length;
      rotulo.textContent = `${media.toFixed(0)} fps · p5 ${p5.toFixed(0)} · longos ${longos}`;
      // pausado (aba oculta) não conta
      const fase = !rolou ? 'carga' : rolouNaJanela ? 'scroll' : 'parado';
      if (!document.hidden) registrarFPS('pagina', media, devicePixelRatio, { p5, longos, fase });
      rolouNaJanela = false;
      intervalos.length = 0;
      inicioJanela = agora;
    }
    id = requestAnimationFrame(quadro);
  };
  id = requestAnimationFrame(quadro);

  return () => {
    cancelAnimationFrame(id);
    removeEventListener('scroll', aoScroll);
    rotulo.remove();
    delete document.documentElement.dataset['fps'];
  };
}
