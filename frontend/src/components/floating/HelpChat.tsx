import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import styled, { css } from 'styled-components'
import { topicById, type HelpAction } from '../../domain/help'
import { fillParams } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { t } from '../../theme/tokens'
import { TextField } from '../forms'
import { Icon } from '../Icon'
import { Button } from '../ui'
import { FloatingPanel } from './FloatingPanel'
import type { ChatMessage, HelpChatState } from './useHelpChat'

export interface HelpChatProps {
  chat: HelpChatState
  onClose: () => void
  onAction: (action: HelpAction) => void
}

const Thread = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 18px 20px;
`
const Bubble = styled.div<{ $user: boolean }>`
  max-width: 88%;
  padding: 12px 15px;
  font-size: 13.5px;
  line-height: 1.55;
  ${(p) =>
    p.$user
      ? css`
          align-self: flex-end;
          border-radius: 20px 20px 6px 20px;
          background: ${t.c.ink};
          color: ${t.c.onInk};
        `
      : css`
          align-self: flex-start;
          border-radius: 20px 20px 20px 6px;
          background: ${t.c.sunken};
          color: ${t.c.text2};
        `}
  strong { display: block; margin-bottom: 4px; color: ${t.c.text}; font-size: 14px; font-weight: 600; }
  p { margin: 0; }
  p + p { margin-top: 8px; }
  .act { margin-top: 12px; }
  .act a, .act button {
    display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 14px; border-radius: ${t.radius.pill};
    background: ${t.c.ink}; color: ${t.c.onInk}; font-size: 12.5px; font-weight: 600; text-decoration: none; cursor: pointer;
  }
`
const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  button {
    padding: 8px 13px;
    border-radius: ${t.radius.pill};
    box-shadow: inset 0 0 0 1px ${t.c.line};
    color: ${t.c.text2};
    font-size: 12.5px;
    font-weight: 500;
    line-height: 1.25;
    text-align: left;
    transition: background 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
  }
  button:hover { background: ${t.c.ink}; color: ${t.c.onInk}; box-shadow: none; }
`
const Typing = styled.div`
  align-self: flex-start;
  display: flex;
  gap: 5px;
  padding: 14px 16px;
  border-radius: 20px 20px 20px 6px;
  background: ${t.c.sunken};
  i { width: 7px; height: 7px; border-radius: 50%; background: ${t.c.text2}; opacity: 0.4; }
`
const Composer = styled.form`
  display: flex;
  gap: 8px;
  align-items: center;
  > :first-child { flex: 1; }
`
function ActionLink({ action, onAction }: { action: HelpAction; onAction: HelpChatProps['onAction'] }) {
  if (action.kind === 'link')
    return (
      <a href={action.href} target="_blank" rel="noreferrer">
        {action.label} <Icon name="next" size={13} weight="bold" />
      </a>
    )
  return (
    <button type="button" onClick={() => onAction(action)}>
      {action.label} <Icon name="next" size={13} weight="bold" />
    </button>
  )
}

function Message({ m, onAction, onPick }: { m: ChatMessage; onAction: HelpChatProps['onAction']; onPick: (id: string) => void }) {
  // Os textos da ajuda citam os parâmetros como {chave}; aqui entram os valores salvos.
  const { parameters } = useRuma()
  return (
    <>
      <Bubble $user={m.from === 'user'} data-msg>
        {m.topic ? (
          <>
            <strong>{m.topic.question}</strong>
            {m.topic.answer.map((p) => <p key={p}>{fillParams(p, parameters)}</p>)}
            {m.topic.action && <div className="act"><ActionLink action={m.topic.action} onAction={onAction} /></div>}
          </>
        ) : (
          <p>{m.text}</p>
        )}
      </Bubble>
      {!!m.suggestions?.length && (
        <Chips data-msg>
          {m.suggestions.map((id) => {
            const topic = topicById(id)
            return topic && <button key={id} type="button" onClick={() => onPick(id)}>{topic.question}</button>
          })}
        </Chips>
      )}
    </>
  )
}

export function HelpChat({ chat, onClose, onAction }: HelpChatProps) {
  const { messages, typing, ask, reset } = chat
  const [text, setText] = useState('')
  const threadRef = useRef<HTMLDivElement>(null)
  const seen = useRef(messages.length)

  useLayoutEffect(() => {
    const body = threadRef.current?.closest('[data-panel-body]')
    body?.scrollTo({ top: body.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [messages.length, typing])

  useGSAP(
    () => {
      const items = threadRef.current?.querySelectorAll('[data-msg]')
      if (!items || prefersReducedMotion()) return
      const fresh = [...items].slice(Math.max(0, items.length - (messages.length - seen.current) * 2))
      seen.current = messages.length
      if (fresh.length && fresh.length < items.length) gsap.from(fresh, { autoAlpha: 0, y: 8, duration: 0.3, stagger: 0.05, ease: 'power2.out' })
    },
    { dependencies: [messages.length], scope: threadRef },
  )
  useGSAP(
    () => {
      if (!typing || prefersReducedMotion()) return
      gsap.to('[data-dot]', { opacity: 1, y: -3, duration: 0.35, stagger: 0.12, yoyo: true, repeat: -1, ease: 'sine.inOut' })
    },
    { dependencies: [typing], scope: threadRef, revertOnUpdate: true },
  )

  const submit = (e: FormEvent) => {
    e.preventDefault()
    ask(text)
    setText('')
  }

  return (
    <FloatingPanel
      icon="question"
      title="Ajuda da Ruma"
      subtitle="Manual de uso, com respostas prontas"
      onClose={onClose}
      titleId="panel-help-title"
      footer={
        <Composer onSubmit={submit}>
          <TextField icon="search" aria-label="Escreva sua dúvida" placeholder="Como faço para…" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="solid" icon="send" aria-label="Enviar" disabled={!text.trim()} />
          {messages.length > 1 && <Button variant="ghost" icon="undo" aria-label="Recomeçar conversa" title="Recomeçar" onClick={reset} />}
        </Composer>
      }
    >
      <Thread ref={threadRef} aria-live="polite">
        {messages.map((m) => <Message key={m.id} m={m} onAction={onAction} onPick={(id) => ask('', id)} />)}
        {typing && <Typing aria-label="Digitando"><i data-dot /><i data-dot /><i data-dot /></Typing>}
      </Thread>
    </FloatingPanel>
  )
}
