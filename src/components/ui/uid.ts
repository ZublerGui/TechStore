// IDs únicos por instância (filtros SVG, aria-describedby). Determinístico por build.
let contador = 0;

export function uid(prefixo: string): string {
  contador += 1;
  return `${prefixo}-${contador.toString(36)}`;
}

/** Semente numérica pequena derivada do id (varia a turbulência entre instâncias). */
export function semente(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 997;
  return h + 1;
}
