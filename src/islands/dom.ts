import { BLUEPRINT_POR_CATEGORIA } from '../components/ui/blueprints.ts';
import type { Categoria } from '../lib/catalog/types.ts';
import { url } from '../lib/url.ts';

// Mini-helper de DOM para as ilhas (sem innerHTML com dados: tudo via textContent).
type Attrs = Record<string, string | number | boolean | null | undefined>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...filhos: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const f of filhos) if (f !== null && f !== undefined && f !== false) el.append(f);
  return el;
}

/** Ícone de blueprint da categoria (sprite /art/<nome>.svg#icone), decorativo. Estilo em cart.css (.cart-ico). */
export function icone(categoria: Categoria): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'cart-ico');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const use = document.createElementNS(NS, 'use');
  use.setAttribute('href', url(`/art/${BLUEPRINT_POR_CATEGORIA[categoria]}.svg#icone`));
  svg.append(use);
  return svg;
}
