import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { askHelp, getHelpTopics, HelpRequestError, type HelpHistoryTurn, type HelpStreamEvent } from '../../api/help'
import { findTopic, STARTER_FALLBACK, STARTER_TOPICS, type HelpTopic } from '../../domain/help'
import { fillParams } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { prefersReducedMotion } from '../screen/motion'

export interface ChatMessage {
  id: number
  from: 'bot' | 'user'
  text?: string
  topic?: HelpTopic
  suggestions?: string[]
  /** Resposta escrita pela IA (o texto está em `text`). */
  ai?: boolean
  /** A resposta da IA ainda está chegando. */
  streaming?: boolean
  /** Falha do assistente: oferece "Tentar de novo" com esta pergunta. */
  retry?: string
}

/** Pausa do assistente depois da segunda falha seguida, em segundos. */
export const COOLDOWN_SECONDS = 60
const HISTORY_TURNS = 5

const WELCOME: ChatMessage = {
  id: 0,
  from: 'bot',
  text: 'Olá! Sou o guia do Ruma. Escolha uma pergunta ou escreva com suas palavras que eu mostro o caminho.',
  suggestions: STARTER_TOPICS,
}
const NOT_FOUND = 'Não encontrei isso no manual. Talvez uma destas perguntas ajude:'
const FAILED = 'O assistente está indisponível no momento. Tente novamente em alguns instantes.'
const FAILED_AGAIN =
  'O assistente continua indisponível. Aguarde um pouco antes de tentar de novo; enquanto isso, as perguntas prontas seguem funcionando.'

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export function useHelpChat() {
  const { settings, parameters } = useRuma()
  const [topics, setTopics] = useState<HelpTopic[]>(STARTER_FALLBACK)
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME])
  const [typing, setTyping] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const nextId = useRef(1)
  const asked = useRef(new Set<string>())
  const timer = useRef<number | undefined>(undefined)
  const inflight = useRef<AbortController | null>(null)
  const failures = useRef(0)
  // Valores atuais para os callbacks assíncronos (stream), que vivem mais que o render que os criou.
  const latest = useRef({ messages, topics, settings, parameters, cooldownUntil })
  useLayoutEffect(() => {
    latest.current = { messages, topics, settings, parameters, cooldownUntil }
  })

  // Dataset completo do backend. Até chegar (ou se o backend estiver fora), valem as perguntas iniciais embutidas.
  useEffect(() => {
    const ctrl = new AbortController()
    getHelpTopics(ctrl.signal)
      .then((r) => r.data.length && setTopics(r.data))
      .catch(() => {})
    return () => {
      ctrl.abort()
      window.clearTimeout(timer.current)
      inflight.current?.abort()
    }
  }, [])

  // Contagem regressiva da pausa.
  useEffect(() => {
    if (!cooldownUntil) return
    const id = window.setInterval(() => {
      const t = Date.now()
      setNow(t)
      if (t >= cooldownUntil) setCooldownUntil(null)
    }, 1000)
    return () => window.clearInterval(id)
  }, [cooldownUntil])

  const cooldownLeft = cooldownUntil ? Math.max(0, Math.ceil((cooldownUntil - now) / 1000)) : 0

  const topicById = useCallback(
    (id: string) => latest.current.topics.find((t) => t.id === id) ?? STARTER_FALLBACK.find((t) => t.id === id),
    [],
  )
  const unseen = (exclude?: string) => latest.current.topics.map((t) => t.id).filter((id) => id !== exclude && !asked.current.has(id))

  const push = (...m: Omit<ChatMessage, 'id'>[]) => setMessages((all) => [...all, ...m.map((x) => ({ ...x, id: nextId.current++ }))])
  /** Cria ou substitui por completo a mensagem `id` (substituir descarta o texto parcial da IA). */
  const put = (id: number, m: Omit<ChatMessage, 'id' | 'from'>) =>
    setMessages((all) => (all.some((x) => x.id === id) ? all.map((x) => (x.id === id ? { id, from: 'bot', ...m } : x)) : [...all, { id, from: 'bot', ...m }]))
  const patch = (id: number, f: (m: ChatMessage) => ChatMessage) => setMessages((all) => all.map((x) => (x.id === id ? f(x) : x)))

  /** Últimas trocas completas (pergunta + resposta), para a IA entender perguntas de continuação. */
  function history(): HelpHistoryTurn[] {
    const { messages: all, parameters: p } = latest.current
    const turns: HelpHistoryTurn[] = []
    for (let i = 0; i < all.length - 1; i++) {
      const q = all[i]!
      const a = all[i + 1]!
      if (q.from !== 'user' || a.from !== 'bot' || a.retry || a.streaming) continue
      const answer = a.topic ? a.topic.answer.map((x) => fillParams(x, p)).join(' ') : (a.text ?? '')
      if (q.text && answer) turns.push({ question: q.text, answer })
    }
    return turns.slice(-HISTORY_TURNS)
  }

  /** Resposta pronta, com uma pequena espera para a conversa não parecer instantânea demais. */
  function replyTopic(topic: HelpTopic) {
    asked.current.add(topic.id)
    window.clearTimeout(timer.current)
    setTyping(true)
    timer.current = window.setTimeout(
      () => {
        setTyping(false)
        push({ from: 'bot', topic, suggestions: unseen(topic.id).slice(0, 3) })
      },
      prefersReducedMotion() ? 0 : 550,
    )
  }

  async function askAssistant(question: string) {
    inflight.current?.abort()
    const ctrl = new AbortController()
    inflight.current = ctrl
    const botId = nextId.current++
    let failed = false

    const fail = (retryAfter: number | null) => {
      failed = true
      failures.current++
      if (failures.current >= 2) {
        setNow(Date.now())
        setCooldownUntil(Date.now() + Math.max(COOLDOWN_SECONDS, retryAfter ?? 0) * 1000)
        put(botId, { text: FAILED_AGAIN, retry: question })
      } else put(botId, { text: FAILED, retry: question })
    }

    const onEvent = (ev: HelpStreamEvent) => {
      if (ctrl.signal.aborted) return
      switch (ev.type) {
        case 'topic': {
          const topic = topicById(ev.topicId)
          if (topic) {
            asked.current.add(topic.id)
            put(botId, { topic, suggestions: unseen(topic.id).slice(0, 3) })
          }
          break
        }
        case 'start':
          setTyping(false)
          put(botId, { ai: true, streaming: true, text: '' })
          break
        case 'delta':
          patch(botId, (m) => ({ ...m, text: (m.text ?? '') + ev.text }))
          break
        case 'refusal':
          put(botId, { text: ev.message, suggestions: unseen().slice(0, 3) })
          break
        case 'unavailable':
          put(botId, { text: NOT_FOUND, suggestions: unseen().slice(0, 5) })
          break
        case 'error':
          fail(null)
          break
        case 'done':
          patch(botId, (m) => ({ ...m, streaming: false }))
          break
      }
      if (ev.type !== 'error' && ev.type !== 'delta' && ev.type !== 'start' && ev.type !== 'done') setTyping(false)
    }

    setTyping(true)
    setBusy(true)
    try {
      const { settings: s } = latest.current
      await askHelp({ question, history: history(), operator: s.operator, field: s.field }, onEvent, ctrl.signal)
      if (!failed) failures.current = 0
    } catch (err) {
      if (ctrl.signal.aborted) return
      fail(err instanceof HelpRequestError ? err.retryAfter : null)
    } finally {
      if (inflight.current === ctrl) {
        inflight.current = null
        setTyping(false)
        setBusy(false)
        patch(botId, (m) => ({ ...m, streaming: false }))
      }
    }
  }

  /** Pergunta livre (`text`) ou chip (`topicId`). O que não está no dataset vai para o assistente. */
  const ask = (text: string, topicId?: string) => {
    const question = text.trim()
    if (!question && !topicId) return
    const topic = topicId ? topicById(topicId) : findTopic(question, latest.current.topics)
    if (topic) {
      push({ from: 'user', text: topicId ? topic.question : question })
      return replyTopic(topic)
    }
    if (!question) return
    push({ from: 'user', text: question })
    const { cooldownUntil: until } = latest.current
    if (until && until > Date.now()) {
      const left = Math.ceil((until - Date.now()) / 1000)
      push({ from: 'bot', text: `O assistente está em pausa. Tente novamente em ${clock(left)}. As perguntas prontas seguem funcionando:`, suggestions: unseen().slice(0, 3) })
      return
    }
    void askAssistant(question)
  }

  /** "Tentar de novo": tira a mensagem de falha e reenvia a mesma pergunta. */
  const retry = (messageId: number, question: string) => {
    const { cooldownUntil: until } = latest.current
    if (busy || (until && until > Date.now())) return
    setMessages((all) => all.filter((m) => m.id !== messageId))
    void askAssistant(question)
  }

  const reset = () => {
    window.clearTimeout(timer.current)
    inflight.current?.abort()
    inflight.current = null
    asked.current.clear()
    setTyping(false)
    setBusy(false)
    setMessages([WELCOME])
  }

  return { messages, typing, busy, cooldownLeft, ask, retry, reset, topicById }
}

export type HelpChatState = ReturnType<typeof useHelpChat>
