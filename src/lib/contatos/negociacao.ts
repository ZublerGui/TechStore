// Inteligência de compra do Contatos: proposta x preço TechStore, alertas de golpe, checklist de compra segura,
// perguntas rápidas por categoria e textos que vão para o contato no Telegram. Funções puras, sem DOM.
import { formatBRL } from '../catalog/preco.ts';
import { normalizar } from '../catalog/consulta.ts';
import type { Categoria } from '../catalog/types.ts';
import type { Autor, Contato, Mensagem, TipoMensagem } from './estado.ts';

// ---- proposta ----------------------------------------------------------------------------------

export type FaixaProposta = 'acima' | 'na-media' | 'abaixo' | 'suspeito';

export interface AvaliacaoProposta {
  faixa: FaixaProposta;
  /** (valor − referência) / referência × 100, arredondado a 1 casa. */
  diferencaPct: number;
  /** Frase curta pt-BR para a UI. */
  mensagem: string;
}

/** Até 5 % de diferença conta como "na média" do preço TechStore. */
export const MARGEM_MEDIA = 5;
/** Mais de 45 % abaixo do preço TechStore (peça nova): sinal clássico de golpe ou de peça com defeito. */
export const LIMITE_SUSPEITO = 45;

const pct = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** Compara um valor negociado com o preço TechStore da mesma peça (nova, no PIX). */
export function avaliarProposta(valor: number, referencia: number): AvaliacaoProposta {
  const d = Math.round(((valor - referencia) / referencia) * 1000) / 10;
  const abs = pct.format(Math.abs(d));
  if (d > MARGEM_MEDIA) return { faixa: 'acima', diferencaPct: d, mensagem: `${abs}% acima do preço TechStore: dá para negociar.` };
  if (d >= -MARGEM_MEDIA) return { faixa: 'na-media', diferencaPct: d, mensagem: 'Na faixa do preço TechStore (peça nova).' };
  if (d >= -LIMITE_SUSPEITO) return { faixa: 'abaixo', diferencaPct: d, mensagem: `${abs}% abaixo do preço TechStore: bom valor, confira estado e nota.` };
  return { faixa: 'suspeito', diferencaPct: d, mensagem: `${abs}% abaixo do preço TechStore: barato demais, risco de golpe ou defeito.` };
}

export const ROTULO_FAIXA: Record<FaixaProposta, string> = {
  acima: 'acima',
  'na-media': 'na média',
  abaixo: 'abaixo',
  suspeito: 'suspeito',
};

/** Lê "1.234,56", "1234.56", "R$ 1 234" → número; inválido ou ≤ 0 → null. */
export function lerValor(bruto: string): number | null {
  let t = bruto.replace(/[^\d.,]/g, '');
  if (!t) return null;
  if (t.includes(',')) {
    // padrão brasileiro: ponto separa milhar, vírgula separa centavos ("1.234,56")
    const i = t.lastIndexOf(',');
    t = `${t.slice(0, i).replace(/[.,]/g, '')}.${t.slice(i + 1)}`;
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, ''); // "1.500" = mil e quinhentos
  }
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

// ---- alertas de golpe --------------------------------------------------------------------------

export type NivelAlerta = 'alto' | 'atencao';

export interface Alerta {
  id: string;
  nivel: NivelAlerta;
  titulo: string;
  dica: string;
}

const REGRAS_ALERTA: readonly (Alerta & { padrao: RegExp })[] = [
  {
    id: 'adiantado',
    nivel: 'alto',
    titulo: 'Pagamento antecipado',
    dica: 'Pedido de sinal, reserva ou PIX antes de ver a peça. Pague na entrega ou com intermediador.',
    padrao: /\b(sinal|adiantad\w*|antecipad\w*)\b|(pix|deposit\w*|transfer\w*|pag\w*)\b.{0,30}\b(antes|reserva|reservar)\b/,
  },
  {
    id: 'terceiro',
    nivel: 'alto',
    titulo: 'Conta de outra pessoa',
    dica: 'O pagamento iria para um nome diferente do vendedor. Confira o titular do PIX antes de pagar.',
    padrao: /conta (da|do|de) (minha|meu|um|uma)\b|conta de terceir\w*|nome (da|do|de) (minha|meu|outra|outro)|cpf diferente|chave (da|do) (minha|meu)\b/,
  },
  {
    id: 'codigo',
    nivel: 'alto',
    titulo: 'Pedido de código ou link',
    dica: 'Ninguém precisa do código que chegou no seu celular. Não abra link de pagamento enviado pelo vendedor.',
    padrao: /codigo (de verificacao|que (chegou|vai chegar)|de seguranca|do whats\w*)|link (de|para) pagamento|clica no link|clique no link/,
  },
  {
    id: 'pressa',
    nivel: 'atencao',
    titulo: 'Pressão para decidir',
    dica: 'Urgência é tática de golpe. Se a peça é boa, ela aguenta você checar tudo com calma.',
    padrao: /so hoje|ultima unidade|(outro|outra|outros|mais) (interessad\w*|pessoa)|tem que ser (agora|hoje)|fecha (agora|logo)|promocao relampago/,
  },
  {
    id: 'sem-nota',
    nivel: 'atencao',
    titulo: 'Sem nota fiscal ou garantia',
    dica: 'Sem nota não há garantia do fabricante e a origem da peça fica incerta.',
    padrao: /sem (nota|nf|garantia)|nao (tem|tenho|possui|possuo) (a )?(nota|nf|garantia)|garantia (vencida|acabou)/,
  },
  {
    id: 'mineracao',
    nivel: 'atencao',
    titulo: 'Usada em mineração',
    dica: 'Placa de mineração pode ter memória e ventoinhas desgastadas. Peça vídeo em teste de estresse e as temperaturas.',
    padrao: /\b(minera\w*|minerou|minerava|mining|rig)\b/,
  },
  {
    id: 'sem-teste',
    nivel: 'atencao',
    titulo: 'Peça sem teste',
    dica: '"No estado" ou "sem teste" costuma ser peça com defeito. Só compre vendo funcionar.',
    padrao: /sem teste|nao testad\w*|no estado|nao liga|retirada de pecas|com defeito|tela azul/,
  },
];

/** Alertas encontrados nas mensagens DO CONTATO (o que você escreve não dispara alerta). Um por tipo. */
export function detectarAlertas(mensagens: readonly (Pick<Mensagem, 'autor' | 'texto'> & { tipo?: TipoMensagem })[]): Alerta[] {
  const achados = new Map<string, Alerta>();
  for (const m of mensagens) {
    if (m.autor !== 'contato' || m.tipo === 'sistema') continue;
    const t = normalizar(m.texto);
    for (const { padrao, ...alerta } of REGRAS_ALERTA) if (!achados.has(alerta.id) && padrao.test(t)) achados.set(alerta.id, alerta);
  }
  return REGRAS_ALERTA.filter((r) => achados.has(r.id)).map(({ padrao: _p, ...a }) => a);
}

export const ALERTA_NUMERO: Alerta = {
  id: 'numero',
  nivel: 'alto',
  titulo: 'Número diferente do cadastrado',
  dica: 'O número que ele confirmou no Telegram não é o que você cadastrou. Confirme quem é antes de pagar.',
};

/** Alertas do contato: o número confirmado no Telegram (se não bate) + os das mensagens dele. */
export function alertasDoContato(c: Pick<Contato, 'verificado'>, conversa: readonly Mensagem[]): Alerta[] {
  return [...(c.verificado === 'nao' ? [ALERTA_NUMERO] : []), ...detectarAlertas(conversa)];
}

// ---- checklist de compra segura ----------------------------------------------------------------

export interface ItemChecklist { id: string; rotulo: string; dica: string }

export const CHECKLIST_COMPRA: readonly ItemChecklist[] = [
  { id: 'nf', rotulo: 'Nota fiscal ou comprovante', dica: 'Foto da nota com o mesmo modelo da peça.' },
  { id: 'serie', rotulo: 'Número de série conferido', dica: 'A etiqueta da peça bate com a nota e com a caixa.' },
  { id: 'garantia', rotulo: 'Garantia confirmada', dica: 'Consulte o número de série no site do fabricante.' },
  { id: 'video', rotulo: 'Vídeo funcionando', dica: 'Rodando um teste de estresse, com temperatura na tela.' },
  { id: 'estado', rotulo: 'Fotos do estado', dica: 'Pinos, conectores, ventoinhas, PCB sem oxidação.' },
  { id: 'compat', rotulo: 'Compatível com o seu PC', dica: 'Veja o painel de compatibilidade ao lado.' },
  { id: 'pagamento', rotulo: 'Pagamento seguro', dica: 'Na entrega, ou com intermediador; nunca sinal adiantado.' },
];

// ---- perguntas rápidas -------------------------------------------------------------------------

export const PERGUNTAS_GERAIS: readonly string[] = [
  'Ainda está disponível?',
  'Qual o menor valor no PIX?',
  'Tem nota fiscal e garantia?',
  'Pode mandar foto da etiqueta com o número de série?',
  'Faz entrega ou envio? Qual o prazo?',
];

export const PERGUNTAS_POR_CATEGORIA: Record<Categoria, readonly string[]> = {
  processadores: ['Os pinos/contatos estão intactos? Pode mandar foto?', 'Já rodou com overclock?', 'Acompanha o cooler box?'],
  'placas-mae': ['Qual a versão da BIOS?', 'Todos os slots de memória e M.2 funcionam?', 'Acompanha o espelho traseiro e a caixa?'],
  'memoria-ram': ['Os pentes são do mesmo kit?', 'Passou no MemTest86 sem erros?', 'Roda no perfil XMP/EXPO informado?'],
  'placas-de-video': [
    'Já foi usada em mineração?',
    'Qual a temperatura em jogo ou em teste de estresse?',
    'Pode mandar um vídeo rodando um benchmark?',
    'As ventoinhas fazem barulho ou já foram trocadas?',
  ],
  armazenamento: ['Qual a saúde no CrystalDiskInfo?', 'Quantos TB já foram gravados?'],
  fontes: ['Qual a certificação 80 Plus?', 'Acompanha todos os cabos modulares?', 'Quanto tempo de uso?'],
  coolers: ['Acompanha pasta térmica e todas as presilhas?', 'Tem o suporte para o meu soquete?'],
  gabinetes: ['Tem riscos ou vidro trincado?', 'Quantas ventoinhas acompanham?'],
};

/** Perguntas da categoria em foco (a da última peça da conversa) primeiro, depois as gerais. */
export function perguntasRapidas(categoria: Categoria | null): string[] {
  return [...(categoria ? PERGUNTAS_POR_CATEGORIA[categoria] : []), ...PERGUNTAS_GERAIS];
}

// ---- textos prontos ----------------------------------------------------------------------------

export interface PecaTexto { nome: string; pix: number }

/** "Tenho interesse nesta peça: X. Referência TechStore: R$ … no PIX (nova). <link>" */
export function textoProduto(p: PecaTexto, autor: Autor, link?: string): string {
  const abre = autor === 'eu' ? 'Tenho interesse nesta peça' : 'Peça oferecida';
  return [`${abre}: ${p.nome}.`, `Referência TechStore: ${formatBRL(p.pix)} no PIX (nova).`, link ?? ''].filter(Boolean).join('\n');
}

export function textoProposta(p: PecaTexto, valor: number, autor: Autor): string {
  return autor === 'eu'
    ? `Minha proposta pela ${p.nome}: ${formatBRL(valor)} no PIX.\nNova, na TechStore, ela sai por ${formatBRL(p.pix)}.`
    : `Contraproposta pela ${p.nome}: ${formatBRL(valor)} no PIX.`;
}

/** Resposta do contato aos botões da proposta no Telegram. */
export function textoResposta(aceite: boolean, valor: number, nome: string): string {
  return aceite ? `Aceitou a proposta de ${formatBRL(valor)} pela ${nome}.` : `Recusou a proposta de ${formatBRL(valor)} pela ${nome}.`;
}

export function textoLista(titulo: string, pecas: readonly PecaTexto[]): string {
  const total = pecas.reduce((s, p) => s + p.pix, 0);
  return [`${titulo}: ${pecas.length} ${pecas.length === 1 ? 'peça' : 'peças'}`, ...pecas.map((p) => `• ${p.nome} — ${formatBRL(p.pix)}`), `Total TechStore no PIX: ${formatBRL(total)}`].join('\n');
}

// ---- resumo da negociação ----------------------------------------------------------------------

export interface PecaNegociada {
  produtoId: string;
  /** Última proposta feita na conversa (de qualquer lado). */
  ultimaProposta?: { valor: number; autor: Autor; em: string };
  /** Proposta sua que o contato aceitou pelos botões do Telegram (a mais recente). */
  acordo?: { valor: number; em: string };
}

/** Peças citadas na conversa (produto, proposta ou lista), na ordem em que apareceram, com a última proposta. */
export function pecasEmNegociacao(conversa: readonly Mensagem[]): PecaNegociada[] {
  const porId = new Map<string, PecaNegociada>();
  const ordem = [...conversa].sort((a, b) => a.em.localeCompare(b.em));
  const propostas = new Map<string, { produtoId: string; valor: number }>();
  for (const m of ordem) {
    if (m.tipo === 'resposta' && m.respostaA) {
      const p = propostas.get(m.respostaA);
      const alvo = p ? porId.get(p.produtoId) : undefined;
      if (p && alvo) {
        if (m.aceite) alvo.acordo = { valor: p.valor, em: m.em };
        else if (alvo.acordo?.valor === p.valor) delete alvo.acordo;
      }
      continue;
    }
    const ids = m.tipo === 'lista' ? (m.itens ?? []) : m.produtoId ? [m.produtoId] : [];
    for (const id of ids) if (!porId.has(id)) porId.set(id, { produtoId: id });
    if (m.tipo === 'proposta' && m.produtoId && m.valor !== undefined) {
      porId.get(m.produtoId)!.ultimaProposta = { valor: m.valor, autor: m.autor, em: m.em };
      propostas.set(m.id, { produtoId: m.produtoId, valor: m.valor });
    }
  }
  return [...porId.values()];
}
