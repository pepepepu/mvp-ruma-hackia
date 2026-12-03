import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import styled, { css } from 'styled-components'
import { paragraphsOf, type HelpAction } from '../../domain/help'
import { fillParams } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { theme as t } from '../../theme/tokens'
import { TextField } from '../forms'
import { Icon } from '../Icon'
import { ActionButton } from '../screen'
import { gsap, prefersReducedMotion, useGSAP } from '../screen/motion'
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
  padding: 16px 16px 18px;
`
const Bubble = styled.div<{ $user: boolean }>`
  max-width: 88%;
  padding: 11px 14px;
  font-size: 13.5px;
  line-height: 1.5;
  ${(p) =>
    p.$user
      ? css`
          align-self: flex-end;
          border-radius: 16px 16px 4px 16px;
          background: ${t.color.primary};
          color: #fff;
        `
      : css`
          align-self: flex-start;
          border-radius: 16px 16px 16px 4px;
          background: ${t.color.tint};
          border: 1px solid ${t.color.borderSoft};
          color: ${t.color.text};
        `}
  strong { display: block; margin-bottom: 4px; color: ${t.color.primaryText}; font-size: 13.5px; }
  p { margin: 0; }
  p + p { margin-top: 8px; }
  .act { margin-top: 10px; }
  .act a, .act button {
    display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px; border-radius: 9px;
    border: 1px solid ${t.color.primaryBorder}; background: ${t.color.surface}; color: ${t.color.primaryText};
    font: 600 12.5px ${t.font}; text-decoration: none; cursor: pointer;
  }
  .act a:hover, .act button:hover { background: ${t.color.primarySoft}; }
  .act button:disabled { opacity: 0.55; cursor: not-allowed; background: ${t.color.surface}; }
  .caret {
    display: inline-block; width: 7px; height: 1em; margin-left: 2px; vertical-align: -2px; border-radius: 1px;
    background: ${t.color.primary}; animation: help-caret 1s steps(2, start) infinite;
  }
  @keyframes help-caret { to { visibility: hidden; } }
  @media (prefers-reduced-motion: reduce) { .caret { animation: none; } }
  .seal {
    display: inline-flex; align-items: center; gap: 5px; margin-top: 9px; padding: 3px 8px; border-radius: 999px;
    background: ${t.color.primarySoft}; color: ${t.color.primaryText}; font-size: 11px; font-weight: 600;
  }
`
const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  button {
    padding: 7px 11px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, ${t.color.primary} 35%, transparent);
    background: transparent;
    color: ${t.color.primaryText};
    font: 600 12.5px/1.25 ${t.font};
    text-align: left;
    transition: background 0.2s ease, border-color 0.2s ease;
  }
  button:hover { background: ${t.color.primarySoft}; border-color: ${t.color.primary}; }
`
const Typing = styled.div`
  align-self: flex-start;
  display: flex;
  gap: 5px;
  padding: 13px 15px;
  border-radius: 16px 16px 16px 4px;
  background: ${t.color.tint};
  border: 1px solid ${t.color.borderSoft};
  i { width: 7px; height: 7px; border-radius: 50%; background: ${t.color.primary}; opacity: 0.4; }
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
  color: ${t.color.muted};
`
function ActionLink({ action, onAction }: { action: HelpAction; onAction: HelpChatProps['onAction'] }) {
  if (action.kind === 'link')
    return (
      <a href={action.href} target="_blank" rel="noreferrer">
        {action.label} <Icon name="next" size={13} weight="bold" className="" />
      </a>
    )
  return (
    <button type="button" onClick={() => onAction(action)}>
      {action.label} <Icon name="next" size={13} weight="bold" className="" />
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
      title="Ajuda do Ruma"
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
          <ActionButton type="submit" variant="primary" icon="send" aria-label="Enviar" disabled={!text.trim() || busy} />
          {messages.length > 1 && <ActionButton className="reset" variant="ghost" icon="undo" aria-label="Recomeçar conversa" title="Recomeçar" onClick={reset} />}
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
