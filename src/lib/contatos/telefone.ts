// Telefone dos contatos (só dígitos com o código do país). Funções puras.

/**
 * Normaliza o que a pessoa digitou para dígitos com código do país.
 * - 10 ou 11 dígitos (DDD + número brasileiro) → ganha o 55 na frente.
 * - Começa com 55 e tem 12 ou 13 dígitos → já está completo.
 * - Começa com "+" ou "00" → número internacional, aceito com 8 a 15 dígitos.
 * Qualquer outra coisa → `null` (o formulário mostra o erro).
 */
export function normalizarTelefone(bruto: string): string | null {
  const texto = bruto.trim();
  const internacional = texto.startsWith('+') || texto.startsWith('00');
  let d = texto.replace(/\D+/g, '');
  if (texto.startsWith('00')) d = d.slice(2);
  if (d.length === 0) return null;
  if (!internacional) {
    // número brasileiro sem o país: (11) 98765-4321 ou 011 98765-4321
    if (d.startsWith('0')) d = d.replace(/^0+/, '');
    if (d.length === 10 || d.length === 11) return `55${d}`;
    if (d.startsWith('55') && (d.length === 12 || d.length === 13)) return d;
    return null;
  }
  if (d.startsWith('55')) return d.length === 12 || d.length === 13 ? d : null;
  return d.length >= 8 && d.length <= 15 ? d : null;
}

/** `5511987654321` → `+55 (11) 98765-4321`; fora do Brasil → `+<dígitos>`. */
export function formatarTelefone(d: string): string {
  const m13 = /^55(\d{2})(\d{5})(\d{4})$/.exec(d);
  if (m13) return `+55 (${m13[1]}) ${m13[2]}-${m13[3]}`;
  const m12 = /^55(\d{2})(\d{4})(\d{4})$/.exec(d);
  if (m12) return `+55 (${m12[1]}) ${m12[2]}-${m12[3]}`;
  return `+${d}`;
}

/**
 * O número que o contato confirmou no Telegram é o mesmo do cadastro? O Telegram manda só dígitos (às vezes com "+").
 * No Brasil, aceita a diferença do 9º dígito do celular (cadastro antigo sem o 9): compara DDD + 8 últimos dígitos.
 */
export function mesmoTelefone(cadastrado: string, doTelegram: string): boolean {
  const a = cadastrado.replace(/\D+/g, '');
  const b = doTelegram.replace(/\D+/g, '');
  if (!a || !b) return false;
  if (a === b) return true;
  const br = /^55(\d{2})9?(\d{8})$/;
  const ma = br.exec(a);
  const mb = br.exec(b);
  return !!ma && !!mb && ma[1] === mb[1] && ma[2] === mb[2];
}
