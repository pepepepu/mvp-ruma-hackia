/**
 * Contrato único com qualquer provedor de LLM. O resto do backend só conhece esta interface;
 * trocar de provedor é trocar o adaptador escolhido em llm.factory.ts (variáveis LLM_*).
 */

export interface LlmMessage {
  role: 'user' | 'assistant'
  text: string
}

export interface LlmRequest {
  /** Instruções do sistema. Ficam separadas das mensagens em todos os adaptadores. */
  system: string
  messages: LlmMessage[]
  maxOutputTokens: number
  temperature: number
  /** Cancela a chamada (timeout ou cliente desconectado). */
  signal: AbortSignal
}

export interface LlmProvider {
  /** Nome do adaptador, para log (ex.: "gemini"). */
  readonly name: string
  readonly model: string
  /** Devolve o texto da resposta em pedaços, na ordem em que o provedor os envia. */
  stream(request: LlmRequest): AsyncIterable<string>
}

export type LlmErrorKind =
  /** O provedor recusou por excesso de requisições ou cota. */
  | 'rate_limited'
  /** Fora do ar, erro 5xx, rede ou chave inválida: nada que o usuário possa corrigir. */
  | 'unavailable'
  /** O provedor bloqueou a resposta (filtro de segurança dele). */
  | 'blocked'
  /** Resposta em formato inesperado. */
  | 'bad_response'

export class LlmError extends Error {
  readonly kind: LlmErrorKind
  readonly status?: number

  constructor(kind: LlmErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'LlmError'
    this.kind = kind
    this.status = status
  }
}

/** Converte o status HTTP de erro de um provedor no tipo de erro. O corpo vai só para a mensagem (log). */
export async function providerHttpError(provider: string, res: Response): Promise<LlmError> {
  const body = (await res.text().catch(() => '')).slice(0, 500)
  const kind: LlmErrorKind = res.status === 429 ? 'rate_limited' : 'unavailable'
  return new LlmError(kind, `${provider} respondeu ${res.status}: ${body}`, res.status)
}
