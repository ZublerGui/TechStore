// Selo "pode estar desatualizado" em runtime (seção 8: mais de 7 dias → selo).
// O site é estático: a data do build não serve como "hoje". Contrato do markup:
//   <span class="badge badge--alerta" data-verificado-em="AAAA-MM-DD" hidden>pode estar desatualizado</span>
// - Emita SEMPRE o selo quando houver preço com data; `hidden` se ainda não estava velho no build.
// - `[data-verificado-em][hidden]` reserva o espaço (visibility: hidden, em global.css), então revelar não gera CLS.
// - O atributo `data-verificado-em` é reservado para selos: não use em outro elemento.
// Sem DOM no topo do módulo: roda no `node --test`.
import { hojeISO, precoDesatualizado } from '../../lib/catalog/preco.ts';

export const ATRIBUTO_SELO = 'data-verificado-em';
export const SELETOR_SELO = `[${ATRIBUTO_SELO}]`;

/**
 * Revela (tira `hidden`) os selos cujo preço tem mais de `LIMITE_DESATUALIZADO_DIAS` na data do cliente.
 * Nunca esconde um selo já visível: se estava velho no build, continua velho (relógio do cliente atrasado não "rejuvenesce" o preço).
 * Retorna quantos selos ficaram visíveis.
 */
export function marcarSelosDesatualizados(raiz: ParentNode = document, hoje: string = hojeISO()): number {
  let visiveis = 0;
  for (const el of raiz.querySelectorAll<HTMLElement>(SELETOR_SELO)) {
    if (el.hidden && precoDesatualizado(el.getAttribute(ATRIBUTO_SELO), hoje)) el.hidden = false;
    if (!el.hidden) visiveis++;
  }
  return visiveis;
}
