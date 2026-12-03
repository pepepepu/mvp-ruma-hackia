import { LlmError, providerHttpError, type LlmProvider, type LlmRequest } from './llm.types.ts'
import { readSseData } from './sse.ts'

interface ChatChunk {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[]
}

/**
 * Adaptador para APIs no formato OpenAI Chat Completions (OpenAI, Groq, OpenRouter, Ollama, vLLM, etc.).
 * Exige LLM_BASE_URL apontando para a raiz da API (ex.: https://api.openai.com/v1).
 */
export function createOpenAiCompatibleProvider(opts: { apiKey: string; model: string; baseUrl: string }): LlmProvider {
  const base = opts.baseUrl.replace(/\/$/, '')
  return {
    name: 'openai-compatible',
    model: opts.model,
    async *stream(req: LlmRequest) {
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(opts.apiKey && { authorization: `Bearer ${opts.apiKey}` }) },
        body: JSON.stringify({
          model: opts.model,
          stream: true,
          temperature: req.temperature,
          max_tokens: req.maxOutputTokens,
          messages: [{ role: 'system', content: req.system }, ...req.messages.map((m) => ({ role: m.role, content: m.text }))],
        }),
        signal: req.signal,
      }).catch((err: unknown) => {
        if (req.signal.aborted) throw err
        throw new LlmError('unavailable', `Provedor inacessível: ${String(err)}`)
      })
      if (!res.ok || !res.body) throw await providerHttpError('Provedor OpenAI-compatível', res)

      for await (const data of readSseData(res.body)) {
        if (data.trim() === '[DONE]') return
        let chunk: ChatChunk
        try {
          chunk = JSON.parse(data) as ChatChunk
        } catch {
          throw new LlmError('bad_response', 'O provedor enviou um evento que não é JSON.')
        }
        const choice = chunk.choices?.[0]
        if (choice?.delta?.content) yield choice.delta.content
        if (choice?.finish_reason === 'content_filter') throw new LlmError('blocked', 'O provedor bloqueou a resposta (content_filter).')
      }
    },
  }
}
