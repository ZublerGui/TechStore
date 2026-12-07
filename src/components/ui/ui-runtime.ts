// Runtime mínimo do design system (carregado uma vez pelo BaseLayout como módulo).
// CSP: nada de setAttribute('style'); só el.style.prop / setProperty (CSSOM é permitido).
import { marcarSelosDesatualizados } from './selo-desatualizado.ts';

const root = document.documentElement;

/* 1. Liquid glass (camada 7): só Chromium. O @supports do Safari dá falso positivo,
 *    por isso exige também a marca Chromium em userAgentData. */
interface UABrand { brand: string }
const brands = (navigator as Navigator & { userAgentData?: { brands?: UABrand[] } }).userAgentData?.brands;
const isChromium = Array.isArray(brands) && brands.some((b) => /chromium/i.test(b.brand));
if (isChromium && CSS.supports('backdrop-filter', 'url(#x)')) root.classList.add('liquid-ok');

/* 2. Refração (camada 6): cada instância tem seu filtro SVG com ID único. */
function aplicarRefracao(scope: ParentNode = document): void {
  for (const el of scope.querySelectorAll<HTMLElement>('[data-refr]')) {
    const id = el.dataset.refr;
    if (id && /^[\w-]+$/.test(id)) el.style.filter = `url(#${id})`;
  }
}
aplicarRefracao();

/* 3. Luz de reflexo dos botões e controles de vidro: segue o cursor via custom property. */
document.addEventListener(
  'pointermove',
  (e) => {
    const alvo = e.target instanceof Element ? e.target.closest<HTMLElement>('.btn, .vidro-ctl') : null;
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    alvo.style.setProperty('--mx', `${Math.round(e.clientX - r.left)}px`);
    alvo.style.setProperty('--my', `${Math.round(e.clientY - r.top)}px`);
  },
  { passive: true },
);

/* 4. Range: preenchimento (--pct) e <output> formatado. */
const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
const fmtNum = new Intl.NumberFormat('pt-BR');

function atualizarRange(input: HTMLInputElement): void {
  const min = Number(input.min || 0);
  const max = Number(input.max || 100);
  const v = Number(input.value);
  const pct = max > min ? ((v - min) / (max - min)) * 100 : 0;
  input.style.setProperty('--pct', `${pct}%`);
  const out = input.id ? document.querySelector<HTMLOutputElement>(`output[for~="${CSS.escape(input.id)}"]`) : null;
  if (out) {
    const unidade = out.dataset.unidade ?? '';
    out.value = unidade === 'BRL' ? fmtBRL.format(v) : `${fmtNum.format(v)}${unidade ? ` ${unidade}` : ''}`;
  }
}
for (const el of document.querySelectorAll<HTMLInputElement>('input.range__input')) atualizarRange(el);
document.addEventListener('input', (e) => {
  if (e.target instanceof HTMLInputElement && e.target.classList.contains('range__input')) atualizarRange(e.target);
});

/* 5. Selo "pode estar desatualizado" pela data do cliente (o build pode ser antigo). */
marcarSelosDesatualizados(document);

/* API para ilhas que inserem HTML depois do carregamento. */
declare global {
  interface Window {
    techstoreUI?: {
      aplicarRefracao: typeof aplicarRefracao;
      atualizarRange: typeof atualizarRange;
      marcarSelosDesatualizados: typeof marcarSelosDesatualizados;
    };
  }
}
window.techstoreUI = { aplicarRefracao, atualizarRange, marcarSelosDesatualizados };

export {};
