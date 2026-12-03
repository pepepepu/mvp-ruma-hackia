import { useEffect, useState, type ReactNode } from 'react'
import styled from 'styled-components'
import { streamDossier, type DossierInput } from '../../api/idle'
import { errorMessage, isAbort } from '../../api/client'
import { theme as t } from '../../theme/tokens'
import { Icon } from '../Icon'
import { Modal } from '../Modal'
import { ActionButton } from '../screen'

const Source = styled.p`
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: ${t.color.muted};
  svg { color: ${t.color.primaryText}; }
`
const Notice = styled.p`
  padding: 10px 12px;
  border-radius: ${t.radius.sm};
  background: ${t.color.amberSoft};
  color: ${t.color.amber};
  font-size: 13px;
`
const Text = styled.div`
  display: grid;
  gap: 12px;
  font-size: 14px;
  line-height: 1.6;
  color: ${t.color.text};
  white-space: pre-wrap;
  p { margin: 0; }
  .caret { display: inline-block; width: 7px; height: 15px; margin-left: 2px; vertical-align: -2px; background: ${t.color.primary}; animation: blink 1s steps(2) infinite; }
  @keyframes blink { 50% { opacity: 0; } }
  @media (prefers-reduced-motion: reduce) { .caret { animation: none; } }
`
const Buttons = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  @media print { display: none; }
`

type State = { text: string; source: 'ia' | 'modelo' | null; notice: string | null; done: boolean; error: string | null }
const EMPTY: State = { text: '', source: null, notice: null, done: false, error: null }

/**
 * Dossiê de reativação: o texto chega em streaming (IA) ou de uma vez (texto padrão). Os números são do Ruma nos
 * dois casos; o rótulo de origem diz quem redigiu. `children` vem depois do texto (ex.: tabela dos melhores poços).
 */
export function DossierModal({ open, onClose, input, title, eyebrow, children }: { open: boolean; onClose: () => void; input: DossierInput; title: string; eyebrow: string; children?: ReactNode }) {
  const [state, setState] = useState<State>(EMPTY)
  const [attempt, setAttempt] = useState(0)
  const key = JSON.stringify(input)

  // Cada abertura é um pedido novo: o estado do pedido anterior é descartado no primeiro evento que chega.
  useEffect(() => {
    if (!open) return
    const ctrl = new AbortController()
    let fresh = true
    const update = (f: (s: State) => State) =>
      setState((s) => {
        const base = fresh ? EMPTY : s
        fresh = false
        return f(base)
      })
    streamDossier(
      JSON.parse(key) as DossierInput,
      (ev) =>
        update((s) => {
          if (ev.type === 'start') return { ...s, source: ev.source }
          if (ev.type === 'delta') return { ...s, text: s.text + ev.text }
          if (ev.type === 'replace') return { ...s, text: ev.text, source: ev.source, notice: ev.notice }
          return { ...s, done: true }
        }),
      ctrl.signal,
    ).catch((err: unknown) => {
      if (!isAbort(err)) update((s) => ({ ...s, done: true, error: errorMessage(err) }))
    })
    return () => ctrl.abort()
  }, [open, key, attempt])

  const paragraphs = state.text.trim().split(/\n\s*\n/)
  return (
    <Modal open={open} onClose={onClose} title={title} eyebrow={eyebrow} width={760}>
      {state.source && (
        <Source>
          <Icon name={state.source === 'ia' ? 'radar' : 'report'} size={14} className="" />
          {state.source === 'ia'
            ? 'Redigido pelo assistente de IA a partir dos números do Ruma. Motivos da parada são hipóteses.'
            : 'Texto padrão do Ruma, com os números calculados. Motivos da parada são hipóteses.'}
        </Source>
      )}
      {state.notice && <Notice>{state.notice}</Notice>}
      {state.error ? (
        <Notice role="alert">{state.error}</Notice>
      ) : (
        <Text aria-live="polite" aria-busy={!state.done}>
          {!state.text && !state.done && <p>Preparando o dossiê…<span className="caret" /></p>}
          {state.text && paragraphs.map((p, i) => <p key={i}>{p}{!state.done && i === paragraphs.length - 1 && <span className="caret" />}</p>)}
        </Text>
      )}
      {state.done && !state.error && children}
      <Buttons>
        <ActionButton icon="print" variant="primary" disabled={!state.done || !!state.error} onClick={() => window.print()}>Imprimir ou salvar PDF</ActionButton>
        {state.error && <ActionButton icon="undo" onClick={() => setAttempt((a) => a + 1)}>Tentar de novo</ActionButton>}
      </Buttons>
    </Modal>
  )
}
