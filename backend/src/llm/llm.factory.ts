import type { LlmConfig } from '../config/env.ts'
import { createGeminiProvider } from './gemini.provider.ts'
import type { LlmProvider } from './llm.types.ts'
import { createOpenAiCompatibleProvider } from './openai-compatible.provider.ts'

/**
 * Escolhe o adaptador pela configuração. Devolve null quando a IA não está configurada:
 * o backend sobe normalmente e a ajuda responde só com o manual.
 */
export function createLlmProvider(config: LlmConfig): LlmProvider | null {
  if (config.provider === 'none') return null
  if (config.provider === 'gemini') {
    if (!config.apiKey) return null
    return createGeminiProvider({ apiKey: config.apiKey, model: config.model, baseUrl: config.baseUrl })
  }
  // openai-compatible: a chave é opcional (Ollama local não usa), a URL é obrigatória.
  if (!config.baseUrl) return null
  return createOpenAiCompatibleProvider({ apiKey: config.apiKey, model: config.model, baseUrl: config.baseUrl })
}
