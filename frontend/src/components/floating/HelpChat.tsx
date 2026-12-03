import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import styled, { css } from 'styled-components'
import { paragraphsOf, type HelpAction } from '../../domain/help'
import { fillParams } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { t } from '../../theme/tokens'
import { TextField } from '../forms'
import { Icon } from '../Icon'
import { Button } from '../ui'
import { FloatingPanel } from './FloatingPanel'
import { clock, type ChatMessage, type HelpChatState } from './useHelpChat'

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
  .act a:hover, .act button:hover { opacity: 0.88; }
  .act button:disabled { opacity: 0.55; cursor: not-allowed; background: ${t.c.sunkenStrong}; color: ${t.c.muted}; }
  .caret {
    display: inline-block; width: 7px; height: 1em; margin-left: 2px; vertical-align: -2px; border-radius: 1px;
    background: ${t.c.accent}; animation: help-caret 1s steps(2, start) infinite;
  }
  @keyframes help-caret { to { visibility: hidden; } }
  @media (prefers-reduced-motion: reduce) { .caret { animation: none; } }
  .seal {
    display: inline-flex; align-items: center; gap: 5px; margin-top: 9px; padding: 3px 8px; border-radius: ${t.radius.pill};
    background: ${t.c.accentSoft}; color: ${t.c.accentText}; font-size: 11px; font-weight: 600;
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
  .reset { flex: none; }
  > :first-child { flex: 1; min-width: 0; }
  > :first-child > * { width: 100%; }
`
const Paused = styled.p`
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 0 9px;
  font-size: 12px;
  color: ${t.c.muted};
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

interface MessageProps {
  m: ChatMessage
  chat: HelpChatState
  onAction: HelpChatProps['onAction']
}

function Message({ m, chat, onAction }: MessageProps) {
  // Os textos da ajuda citam os parâmetros como {chave}; aqui entram os valores salvos.
  const { parameters } = useRuma()
  const { cooldownLeft, busy } = chat
  const paused = cooldownLeft > 0
  return (
    <>
      <Bubble $user={m.from === 'user'} data-msg>
        {m.topic ? (
          <>
            <strong>{m.topic.question}</strong>
            {m.topic.answer.map((p) => <p key={p}>{fillParams(p, parameters)}</p>)}
            {m.topic.action && <div className="act"><ActionLink action={m.topic.action} onAction={onAction} /></div>}
          </>
        ) : m.ai ? (
          <>
            {/* Texto puro: o React escapa tudo; nada do modelo vira HTML. */}
            {paragraphsOf(m.text ?? '').map((p, i, all) => (
              <p key={i}>
                {p}
                {m.streaming && i === all.length - 1 && <span className="caret" aria-hidden />}
              </p>
            ))}
            {m.streaming && !m.text && <p><span className="caret" aria-hidden /></p>}
            {!m.streaming && (
              <span className="seal">
                <Icon name="radar" size={12} weight="fill" className="" /> Gerada por IA · confira os números na fila
              </span>
            )}
          </>
        ) : (
          <p>{m.text}</p>
        )}
        {m.retry && (
          <div className="act">
            <button type="button" disabled={paused || busy} onClick={() => chat.retry(m.id, m.retry!)}>
              <Icon name="undo" size={13} weight="bold" className="" />
              {paused ? `Tentar de novo em ${clock(cooldownLeft)}` : 'Tentar de novo'}
            </button>
          </div>
        )}
      </Bubble>
      {!!m.suggestions?.length && (
        <Chips data-msg>
          {m.suggestions.map((id) => {
            const topic = chat.topicById(id)
            return topic && <button key={id} type="button" onClick={() => chat.ask('', id)}>{topic.question}</button>
          })}
        </Chips>
      )}
    </>
  )
}

export function HelpChat({ chat, onClose, onAction }: HelpChatProps) {
  const { messages, typing, busy, cooldownLeft, ask, reset } = chat
  const [text, setText] = useState('')
  const threadRef = useRef<HTMLDivElement>(null)
  const seen = useRef(messages.length)
  // A resposta da IA cresce sem mudar a quantidade de mensagens: o tamanho dela também rola a conversa.
  const lastLength = messages.at(-1)?.text?.length ?? 0

  useLayoutEffect(() => {
    const body = threadRef.current?.closest('[data-panel-body]')
    body?.scrollTo({ top: body.scrollHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  }, [messages.length, typing, lastLength])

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
    if (busy) return
    ask(text)
    setText('')
  }

  return (
    <FloatingPanel
      icon="question"
      title="Ajuda da Ruma"
      subtitle="Manual de uso · assistente técnico"
      onClose={onClose}
      titleId="panel-help-title"
      footer={
        <>
        {cooldownLeft > 0 && (
          <Paused role="status">
            <Icon name="clock" size={14} className="" /> Assistente em pausa · tente de novo em {clock(cooldownLeft)}. As perguntas prontas seguem funcionando.
          </Paused>
        )}
        <Composer onSubmit={submit}>
          <TextField icon="search" aria-label="Escreva sua dúvida" placeholder="Como faço para…" maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="solid" icon="send" aria-label="Enviar" disabled={!text.trim() || busy} />
          {messages.length > 1 && <Button className="reset" variant="ghost" icon="undo" aria-label="Recomeçar conversa" title="Recomeçar" onClick={reset} />}
        </Composer>
        </>
      }
    >
      <Thread ref={threadRef} aria-live="polite">
        {messages.map((m) => <Message key={m.id} m={m} chat={chat} onAction={onAction} />)}
        {typing && <Typing aria-label="Digitando"><i data-dot /><i data-dot /><i data-dot /></Typing>}
      </Thread>
    </FloatingPanel>
  )
}
