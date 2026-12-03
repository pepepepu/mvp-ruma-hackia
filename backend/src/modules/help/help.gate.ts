import { ANSWER_STATUSES, type AnswerStatus } from './help.prompt.ts'

/** Até onde esperar pela linha de STATUS antes de considerar a resposta malformada. */
const STATUS_WINDOW = 80
export const MAX_ANSWER_CHARS = 4000

export type GateEvent =
  | { type: 'status'; status: AnswerStatus | 'malformada' }
  | { type: 'text'; text: string }
  /** O texto já enviado vazou o prompt: o cliente deve descartá-lo. */
  | { type: 'leak' }

const STATUS_LINE = new RegExp(`^\\s*STATUS:\\s*(${ANSWER_STATUSES.join('|')})\\b[^\\n]*(?:\\n|$)`, 'i')
const PROMPT_TAGS = /<\/?\s*(dados|base_de_conhecimento|historico|pergunta)\s*>/i

/**
 * Trava da resposta da IA. Segura o stream até ler a primeira linha (STATUS: …) e só então decide:
 * - respondida → repassa o resto, pedaço por pedaço;
 * - fora_de_contexto / sem_dados / linha ausente ou malformada → para de ler (quem chama troca por mensagem fixa).
 * Durante o repasse, se o texto acumulado contiver o marcador interno ou as marcações do prompt, emite `leak` e para.
 * Respostas longas demais são cortadas em MAX_ANSWER_CHARS.
 */
export async function* gateAnswer(chunks: AsyncIterable<string>, canary: string): AsyncGenerator<GateEvent> {
  let head = ''
  let decided = false
  let sent = ''

  for await (const chunk of chunks) {
    let text = chunk
    if (!decided) {
      head += chunk
      const m = STATUS_LINE.exec(head)
      const complete = m && (head.includes('\n') || head.length >= STATUS_WINDOW)
      if (!complete) {
        if (head.length >= STATUS_WINDOW) {
          yield { type: 'status', status: 'malformada' }
          return
        }
        continue
      }
      const status = m[1]!.toLowerCase() as AnswerStatus
      yield { type: 'status', status }
      if (status !== 'respondida') return
      decided = true
      text = head.slice(m[0].length).replace(/^\s+/, '')
      if (!text) continue
    } else if (!sent) text = text.replace(/^\s+/, '')
    if (!text) continue

    const room = MAX_ANSWER_CHARS - sent.length
    const piece = text.slice(0, room)
    if ((sent + piece).includes(canary) || PROMPT_TAGS.test(sent.slice(-40) + piece)) {
      yield { type: 'leak' }
      return
    }
    sent += piece
    yield { type: 'text', text: piece }
    if (piece.length < text.length) return
  }

  if (!decided) {
    // O stream acabou antes de uma linha completa: aceita só se o que veio for exatamente o STATUS.
    const m = STATUS_LINE.exec(head)
    yield { type: 'status', status: m ? (m[1]!.toLowerCase() as AnswerStatus) : 'malformada' }
  }
}
