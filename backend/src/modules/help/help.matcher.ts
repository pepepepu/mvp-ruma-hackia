/**
 * Decide se uma pergunta livre já tem resposta pronta no dataset ou deve ir para a IA.
 * Determinístico, por palavras-chave. O frontend roda uma cópia idêntica (frontend/src/domain/help.ts),
 * conferida por teste, para responder o dataset sem esperar a rede.
 *
 * Só importa tipos, de propósito: o teste do frontend importa este arquivo.
 */
import type { HelpTopic } from './help.dataset.ts'

/** Pontuação mínima para aceitar um tópico: uma palavra-chave inteira (2) ou uma expressão (3). */
export const MIN_SCORE = 2

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/**
 * Perguntas sobre os números da operação ("quais poços…", "quanto o 7-CER-36D-BA perdeu") não são
 * respondidas pelo manual, mesmo que citem um termo dele: vão para a IA, que recebe os dados.
 */
const DATA_INTENT =
  /\b(quais|quantos|quantas|quanto|maior|maiores|menor|menores|pior|piores|top|primeiros|ultimos meses|meu campo|meus pocos|minha fila|nesse mes|neste mes|deste mes|desse mes)\b/
/** Código de poço da ANP: 7-CER-36D-BA, 1-ABV-1D-RN. */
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
