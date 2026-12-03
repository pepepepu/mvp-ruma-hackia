/**
 * Ajuda do Ruma no frontend. O dataset completo vem do backend (GET /api/v1/help/topics);
 * aqui ficam os tipos, uma cópia das perguntas iniciais (para os chips funcionarem mesmo sem backend)
 * e o matcher, cópia idêntica de backend/src/modules/help/help.matcher.ts. O teste help.test.ts
 * compara os dois e falha se divergirem.
 */
import { ANP_CDP_URL } from './anp'

export type HelpAction =
  | { kind: 'route'; label: string; to: string }
  | { kind: 'link'; label: string; href: string }
  | { kind: 'panel'; label: string; panel: 'method' }

export interface HelpTopic {
  id: string
  question: string
  keywords: string[]
  answer: string[]
  action?: HelpAction
  technical?: boolean
}

/** Perguntas exibidas ao abrir o chat, nesta ordem. */
export const STARTER_TOPICS = ['import', 'anp', 'method', 'visit', 'loss']

/** Cópia das perguntas iniciais, usada até o dataset chegar do backend (ou se ele estiver fora). */
export const STARTER_FALLBACK: HelpTopic[] = [
  {
    id: 'import',
    question: 'Como importo os dados?',
    keywords: ['importar', 'importo', 'importacao', 'carregar', 'subir', 'upload', 'anexar', 'arquivo', 'planilha', 'colar'],
    answer: [
      'Abra Dados e fontes e arraste os CSVs exportados da ANP para a área tracejada. Pode anexar vários meses de uma vez, um arquivo por mês. Os arquivos vão para o servidor do Ruma e ficam disponíveis para toda a equipe.',
      'Ao importar, a fila é recalculada na hora. Se você importar de novo um mês que já existe, ele é substituído; os outros meses e as decisões continuam.',
    ],
    action: { kind: 'route', label: 'Ir para Dados e fontes', to: '/dados' },
  },
  {
    id: 'anp',
    question: 'Onde consigo os dados da ANP?',
    keywords: ['anp', 'dados publicos', 'cdp', 'onde consigo', 'fonte', 'origem', 'gov', 'baixar dados', 'producao por poco'],
    answer: [
      'A produção por poço de 2023 em diante está no Painel de Dados (CDP) da ANP, em Consulta Produção por Poço. Filtre o ambiente Terra e o período, resolva a verificação e use "Exportar p/ csv".',
      'A ANP publica com cerca de 2 meses de atraso, então a competência mais recente costuma ser a de dois meses atrás.',
    ],
    action: { kind: 'link', label: 'Abrir consulta da ANP', href: ANP_CDP_URL },
  },
  {
    id: 'method',
    question: 'Como a fila é calculada?',
    keywords: ['calculo', 'calculada', 'fila', 'ordem', 'ordenada', 'prioridade', 'ranking', 'metodologia', 'como funciona'],
    answer: [
      'Primeiro o Ruma normaliza a produção pelo tempo produzido: petróleo ÷ fração do mês operada = vazão por dia produzido. Depois ajusta uma curva de declínio exponencial nos últimos {trendWindow} válidos de cada poço e projeta a vazão esperada do mês.',
      'O R$ em risco soma a vazão abaixo da curva (nas horas operadas) e as horas paradas além do normal dos poços parecidos. A fila vai do maior para o menor R$ em risco.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'visit',
    question: 'Como marco uma visita a um poço?',
    keywords: ['visita', 'marcar', 'agendar', 'registrar', 'decisao', 'decidir'],
    answer: [
      'Na Fila de investigação, clique no poço para abrir o detalhe e use "Marcar para visita". Você pode deixar uma observação para a equipe.',
      'Depois da visita, volte ao poço e use "Registrar visita". As decisões aparecem em Intervenções.',
    ],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'loss',
    question: 'Como o R$ em risco é calculado?',
    keywords: ['perda', 'risco', 'em risco', 'prejuizo', 'reais', 'dinheiro', 'barril'],
    answer: [
      'R$ em risco = [(vazão esperada − real) × tempo operado + vazão esperada × tempo parado além do normal dos parecidos] × {lossDays} × {barrelPrice}. O detalhe do poço mostra as duas parcelas.',
      'Sem produção no mês anterior (poço novo ou um só mês importado), só as horas paradas contam.',
      'Sobre o preço: {barrelPriceNote} O preço e os dias podem ser ajustados em Parâmetros.',
    ],
  },
]

// ── Matcher (cópia de backend/src/modules/help/help.matcher.ts) ──────────────

export const MIN_SCORE = 2

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

const DATA_INTENT =
  /\b(quais|quantos|quantas|quanto|maior|maiores|menor|menores|pior|piores|top|primeiros|ultimos meses|meu campo|meus pocos|minha fila|nesse mes|neste mes|deste mes|desse mes)\b/
const WELL_CODE = /\b\d{1,2}-[a-z0-9]{2,}-[a-z0-9-]+\b/i

export function asksForData(question: string): boolean {
  return WELL_CODE.test(question) || DATA_INTENT.test(normalize(question))
}

function scoreOf(topic: HelpTopic, text: string, words: Set<string>): number {
  let score = 0
  for (const raw of topic.keywords) {
    const k = normalize(raw)
    if (k.includes(' ')) score += text.includes(' ' + k + ' ') ? 3 : 0
    else if (words.has(k)) score += 2
    else if (k.length >= 5 && [...words].some((w) => w.length >= 5 && w.startsWith(k.slice(0, 5)) && k.startsWith(w.slice(0, 5)))) score += 1
  }
  return score
}

// Palavras do título que identificam o assunto de um tópico. Um assunto só vale se aparecer em um único título:
// "dados" ou "fila" aparecem em vários e não dizem nada sobre o tópico.
const TITLE_STOP = new Set(['o', 'a', 'os', 'as', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'um', 'uma', 'que', 'e', 'como', 'qual', 'quais', 'para', 'por', 'com', 'ao', 'aos', 'meu', 'minha', 'meus', 'minhas', 'eu', 'se', 'ou', 'mais', 'ser', 'pode', 'isso', 'sem', 'sobre', 'seu', 'sua', 'funciona', 'significa', 'acontece', 'serve', 'ativo', 'ajusto', 'escolho', 'marco', 'importo', 'exporto', 'gero', 'encontro', 'descarto', 'desfaco', 'recolho', 'ficam'])

const titleWords = (question: string) => normalize(question).split(' ').filter((w) => w.length >= 3 && !TITLE_STOP.has(w))

/** Tópicos cujo assunto (palavra exclusiva do título) aparece na pergunta. */
export function subjectTopicsIn(question: string, topics: readonly HelpTopic[]): HelpTopic[] {
  const words = new Set(normalize(question).split(' '))
  const owners = new Map<string, number>()
  for (const t of topics) for (const w of new Set(titleWords(t.question))) owners.set(w, (owners.get(w) ?? 0) + 1)
  return topics.filter((t) => titleWords(t.question).some((w) => owners.get(w) === 1 && words.has(w)))
}

/** Bônus para o tópico cujo assunto está na pergunta. Só vale junto com uma palavra-chave que casou: o assunto sozinho não responde. */
export const SUBJECT_BONUS = 4

/**
 * Tópico do dataset que responde a pergunta, ou undefined para mandar à IA.
 * Pontua por palavra-chave e dá um bônus ao tópico cujo assunto está na pergunta. Exige pontuação mínima e um
 * vencedor claro (empate = ambíguo = IA).
 */
export function findTopic(question: string, topics: readonly HelpTopic[]): HelpTopic | undefined {
  if (asksForData(question)) return undefined
  const text = ' ' + normalize(question) + ' '
  const words = new Set(text.trim().split(' '))
  const subjects = new Set(subjectTopicsIn(question, topics))
  let best: HelpTopic | undefined
  let bestScore = 0
  let second = 0
  for (const topic of topics) {
    const keywords = scoreOf(topic, text, words)
    const score = keywords > 0 && subjects.has(topic) ? keywords + SUBJECT_BONUS : keywords
    if (score > bestScore) {
      second = bestScore
      best = topic
      bestScore = score
    } else if (score > second) second = score
  }
  return best && bestScore >= MIN_SCORE && bestScore > second ? best : undefined
}

/** Texto da IA para exibir: sem as marcações de markdown que o modelo às vezes escreve, em parágrafos. */
export function paragraphsOf(text: string): string[] {
  return text
    .replace(/\*\*|__|`|^#{1,6}\s*/gm, '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
}
