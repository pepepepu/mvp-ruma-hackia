import { useCallback, useEffect, useRef, useState } from 'react'
import { findTopic, HELP_TOPICS, STARTER_TOPICS, topicById, type HelpTopic } from '../../domain/help'
import { prefersReducedMotion } from '../screen/motion'

export interface ChatMessage {
  id: number
  from: 'bot' | 'user'
  text?: string
  topic?: HelpTopic
  suggestions?: string[]
}

const WELCOME: ChatMessage = {
  id: 0,
  from: 'bot',
  text: 'Olá! Sou o guia do Ruma. Escolha uma pergunta ou escreva com suas palavras que eu mostro o caminho.',
  suggestions: STARTER_TOPICS,
}

export function useHelpChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME])
  const [typing, setTyping] = useState(false)
  const nextId = useRef(1)
  const asked = useRef(new Set<string>())
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const ask = useCallback((text: string, topicId?: string) => {
    const question = text.trim()
    if (!question && !topicId) return
    const topic = topicId ? topicById(topicId) : findTopic(question)
    const unseen = (exclude?: string) => HELP_TOPICS.map((t) => t.id).filter((id) => id !== exclude && !asked.current.has(id))

    setMessages((m) => [...m, { id: nextId.current++, from: 'user', text: topic && topicId ? topic.question : question }])
    let reply: ChatMessage
    if (topic) {
      asked.current.add(topic.id)
      reply = { id: nextId.current++, from: 'bot', topic, suggestions: unseen(topic.id).slice(0, 3) }
    } else {
      reply = {
        id: nextId.current++,
        from: 'bot',
        text: 'Não encontrei isso no manual. Talvez uma destas perguntas ajude:',
        suggestions: unseen().slice(0, 5),
      }
    }
    window.clearTimeout(timer.current)
    setTyping(true)
    timer.current = window.setTimeout(() => {
      setTyping(false)
      setMessages((m) => [...m, reply])
    }, prefersReducedMotion() ? 0 : 550)
  }, [])

  const reset = useCallback(() => {
    window.clearTimeout(timer.current)
    asked.current.clear()
    setTyping(false)
    setMessages([WELCOME])
  }, [])

  return { messages, typing, ask, reset }
}

export type HelpChatState = ReturnType<typeof useHelpChat>
