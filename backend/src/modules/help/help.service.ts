import { randomBytes } from 'node:crypto'
import { LlmError, type LlmProvider } from '../../llm/llm.types.ts'
import type { Logger } from '../../shared/logger.ts'
import type { ParamValues } from '../parameters/parameters.definitions.ts'
import type { QueueService } from '../queue/queue.service.ts'
import { buildDataContext, type HelpScope } from './help.context.ts'
import { HELP_TOPICS, STARTER_TOPICS, type HelpTopic } from './help.dataset.ts'
import { gateAnswer } from './help.gate.ts'
import { knowledgeText } from './help.knowledge.ts'
import { findTopic } from './help.matcher.ts'
import { HELP_MESSAGES } from './help.messages.ts'
import { systemPrompt, userMessage, type HistoryTurn } from './help.prompt.ts'

export type RefusalReason = 'fora_de_contexto' | 'sem_dados' | 'sem_operadora'
export type ErrorCode = 'PROVIDER_ERROR' | 'PROVIDER_RATE_LIMITED' | 'TIMEOUT'

/** Eventos enviados ao frontend por SSE (nome do evento = `type`). */
export type HelpEvent =
  /** A pergunta tem resposta pronta no dataset. */
  | { type: 'topic'; topicId: string }
  /** A IA aceitou a pergunta; a resposta começa a chegar em `delta`. */
  | { type: 'start'; source: 'ia' }
  | { type: 'delta'; text: string }
  /** Mensagem fixa no lugar da resposta (descarta qualquer `delta` já recebido). */
  | { type: 'refusal'; reason: RefusalReason; message: string }
  /** A IA não está configurada: o frontend mostra as sugestões do manual. */
  | { type: 'unavailable' }
  /** Falha do provedor (descarta qualquer `delta` já recebido). Pode tentar de novo. */
  | { type: 'error'; code: ErrorCode; message: string }
  | { type: 'done' }

export interface AskInput extends HelpScope {
  question: string
  history: HistoryTurn[]
}

export interface HelpServiceOptions {
  queue: QueueService
  params: () => ParamValues
  llm: LlmProvider | null
  /** Tempo máximo sem receber nada do provedor. */
  timeoutMs: number
  logger: Logger
  logQuestions: boolean
  topics?: readonly HelpTopic[]
}

const MAX_OUTPUT_TOKENS = 2048
const TEMPERATURE = 0.2

export function createHelpService(opts: HelpServiceOptions) {
  const topics = opts.topics ?? HELP_TOPICS

  function log(started: number, source: string, outcome: string, question: string) {
    const provider = source === 'ia' && opts.llm ? ` provedor=${opts.llm.name}/${opts.llm.model}` : ''
    const text = opts.logQuestions ? ` pergunta=${JSON.stringify(question)}` : ''
    opts.logger.info(`ajuda: origem=${source} resultado=${outcome}${provider} ${Math.round(performance.now() - started)}ms${text}`)
  }

  async function* askLlm(llm: LlmProvider, input: AskInput, signal: AbortSignal, started: number): AsyncGenerator<HelpEvent> {
    const values = opts.params()
    const context = buildDataContext(opts.queue, values, input, input.question)
    const canary = randomBytes(9).toString('base64url')
    const system = systemPrompt({ knowledge: knowledgeText(topics, values), data: context.text, canary })

    // Timeout por inatividade: renovado a cada pedaço recebido.
    const controller = new AbortController()
    const onAbort = () => controller.abort()
    signal.addEventListener('abort', onAbort, { once: true })
    let timedOut = false
    let timer: NodeJS.Timeout | undefined
    const arm = () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, opts.timeoutMs)
    }

    async function* chunks() {
      for await (const c of llm.stream({ system, messages: [userMessage(input.question, input.history)], maxOutputTokens: MAX_OUTPUT_TOKENS, temperature: TEMPERATURE, signal: controller.signal })) {
        arm()
        yield c
      }
    }

    let outcome = 'respondida'
    let sent = false
    try {
      arm()
      for await (const ev of gateAnswer(chunks(), canary)) {
        if (ev.type === 'status') {
          if (ev.status === 'respondida') {
            yield { type: 'start', source: 'ia' }
            continue
          }
          outcome = ev.status
          if (ev.status === 'fora_de_contexto') yield { type: 'refusal', reason: 'fora_de_contexto', message: HELP_MESSAGES.outOfScope }
          else if (!context.hasScope) yield { type: 'refusal', reason: 'sem_operadora', message: HELP_MESSAGES.noOperator }
          else yield { type: 'refusal', reason: 'sem_dados', message: HELP_MESSAGES.noData }
          return
        }
        if (ev.type === 'leak') {
          outcome = 'vazamento'
          yield { type: 'refusal', reason: 'fora_de_contexto', message: HELP_MESSAGES.outOfScope }
          return
        }
        sent = true
        yield { type: 'delta', text: ev.text }
      }
      if (!sent) {
        outcome = 'vazia'
        yield { type: 'refusal', reason: context.hasScope ? 'sem_dados' : 'sem_operadora', message: context.hasScope ? HELP_MESSAGES.noData : HELP_MESSAGES.noOperator }
      }
    } catch (err) {
      if (signal.aborted && !timedOut) {
        outcome = 'cancelada'
        return
      }
      if (err instanceof LlmError && err.kind === 'blocked') {
        outcome = 'bloqueada'
        yield { type: 'refusal', reason: 'fora_de_contexto', message: HELP_MESSAGES.outOfScope }
        return
      }
      outcome = timedOut ? 'timeout' : `erro:${err instanceof LlmError ? err.kind : 'inesperado'}`
      opts.logger.warn(`ajuda: falha do provedor (${outcome})`, err instanceof Error ? err.message : err)
      const code: ErrorCode = timedOut ? 'TIMEOUT' : err instanceof LlmError && err.kind === 'rate_limited' ? 'PROVIDER_RATE_LIMITED' : 'PROVIDER_ERROR'
      yield { type: 'error', code, message: HELP_MESSAGES.unavailable }
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort', onAbort)
      controller.abort()
      log(started, 'ia', outcome, input.question)
    }
  }

  return {
    topics: () => ({ data: topics, starters: STARTER_TOPICS }),

    /** Responde uma pergunta livre: dataset primeiro, IA depois. Sempre termina com `done`. */
    async *ask(input: AskInput, signal: AbortSignal): AsyncGenerator<HelpEvent> {
      const started = performance.now()
      const topic = findTopic(input.question, topics)
      if (topic) {
        log(started, 'dataset', topic.id, input.question)
        yield { type: 'topic', topicId: topic.id }
      } else if (!opts.llm) {
        log(started, 'manual', 'ia-desligada', input.question)
        yield { type: 'unavailable' }
      } else yield* askLlm(opts.llm, input, signal, started)
      yield { type: 'done' }
    },
  }
}

export type HelpService = ReturnType<typeof createHelpService>
