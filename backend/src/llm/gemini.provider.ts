import { LlmError, providerHttpError, type LlmProvider, type LlmRequest } from './llm.types.ts'
import { readSseData } from './sse.ts'

export const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta'

interface GeminiChunk {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]
  promptFeedback?: { blockReason?: string }
}

/** Motivos de término que significam resposta bloqueada pelo filtro do próprio Gemini. */
const BLOCKED = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII'])

/**
 * Adaptador da API nativa do Gemini (streamGenerateContent com SSE).
 * As instruções vão em `systemInstruction`, separadas do conteúdo do usuário.
 * A chave vai no header x-goog-api-key, e não na URL, para não aparecer em logs de proxy.
 */
export function createGeminiProvider(opts: { apiKey: string; model: string; baseUrl?: string }): LlmProvider {
  const base = (opts.baseUrl || GEMINI_BASE_URL).replace(/\/$/, '')
  return {
    name: 'gemini',
    model: opts.model,
    async *stream(req: LlmRequest) {
      const res = await fetch(`${base}/models/${encodeURIComponent(opts.model)}:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': opts.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: req.system }] },
          contents: req.messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
          generationConfig: { temperature: req.temperature, maxOutputTokens: req.maxOutputTokens },
        }),
        signal: req.signal,
      }).catch((err: unknown) => {
        if (req.signal.aborted) throw err
        throw new LlmError('unavailable', `Gemini inacessível: ${String(err)}`)
      })
      if (!res.ok || !res.body) throw await providerHttpError('Gemini', res)

      for await (const data of readSseData(res.body)) {
        let chunk: GeminiChunk
        try {
          chunk = JSON.parse(data) as GeminiChunk
        } catch {
          throw new LlmError('bad_response', 'Gemini enviou um evento que não é JSON.')
        }
        if (chunk.promptFeedback?.blockReason) throw new LlmError('blocked', `Gemini bloqueou a pergunta: ${chunk.promptFeedback.blockReason}`)
        const candidate = chunk.candidates?.[0]
        for (const part of candidate?.content?.parts ?? []) if (part.text && !part.thought) yield part.text
        if (candidate?.finishReason && BLOCKED.has(candidate.finishReason))
          throw new LlmError('blocked', `Gemini interrompeu a resposta: ${candidate.finishReason}`)
      }
    },
  }
}
