import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { MOBILE, theme as t } from '../theme/tokens'
import { Icon } from './Icon'
import { gsap, prefersReducedMotion } from './screen/motion'

/**
 * O <dialog> ocupa a tela inteira e fica transparente: o fundo escuro e o painel são nossos,
 * para poder animar a entrada e a saída (o ::backdrop nativo não anima).
 */
const Dialog = styled.dialog`
  &&& {
    position: fixed;
    inset: 0;
    width: 100vw;
    max-width: none;
    height: 100dvh;
    max-height: none;
    margin: 0;
    padding: 16px;
    border: 0;
    border-radius: 0;
    background: transparent;
    display: grid;
    place-items: center;
    overflow: auto;
  }
  &:not([open]) { display: none !important; }
  &::backdrop { background: transparent; }
  @media print {
    &&& { position: static; display: block; width: 100%; height: auto; padding: 0; overflow: visible; }
    [data-backdrop], .close { display: none !important; }
    [data-panel] { width: 100%; max-height: none; border: 0; box-shadow: none; overflow: visible; opacity: 1 !important; visibility: visible !important; transform: none !important; }
    [data-panel] > div { overflow: visible; }
  }
`
const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  background: color-mix(in srgb, #0b1414 55%, transparent);
  backdrop-filter: blur(2px);
`
const Panel = styled.div<{ $width: number }>`
  position: relative;
  width: min(${(p) => p.$width}px, 100%);
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  border-radius: ${t.radius.lg};
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: 0 24px 60px rgba(10, 25, 25, 0.22);
  color: ${t.color.text};
  overflow: hidden;
`
const Head = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 16px;
  background: ${t.color.surfaceAlt};
  border-bottom: 1px solid ${t.color.borderSoft};
  .eyebrow { margin-bottom: 4px; font-size: 10.5px; font-weight: 700; letter-spacing: 0.13em; text-transform: uppercase; color: ${t.color.muted}; }
  h2 { margin: 0; font-size: 18px; letter-spacing: -0.03em; }
  .close { display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border-radius: 10px; color: ${t.color.muted}; }
  .close:hover { color: ${t.color.text}; }
  ${MOBILE} { padding-inline: 16px; }
`
const Body = styled.div`
  display: grid;
  gap: 12px;
  padding: 20px;
  overflow: auto;
  p, h3 { margin: 0; }
  h3 { margin-top: 6px; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.color.subtle}; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
  th, td { padding: 9px 10px; text-align: left; border-bottom: 1px solid ${t.color.borderSoft}; white-space: nowrap; }
  th { font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: ${t.color.subtle}; background: ${t.color.surfaceAlt}; }
  > button { justify-self: start; }
  ${MOBILE} { padding: 16px; }
`

export interface ModalProps {
  open: boolean
  title: ReactNode
  eyebrow?: ReactNode
  onClose: () => void
  width?: number
  children: ReactNode
}

/** Modal da aplicação: entra com fade + leve subida e sai com a animação inversa antes de fechar. */
export function Modal({ open, title, eyebrow, onClose, width = 520, children }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const backdrop = useRef<HTMLDivElement>(null)
  // Mantém o conteúdo montado durante a animação de saída.
  const [mounted, setMounted] = useState(open)
  if (open && !mounted) setMounted(true)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    const reduced = prefersReducedMotion()
    if (open) {
      if (!d.open) d.showModal()
      if (!reduced) {
        gsap.fromTo(backdrop.current, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.2, ease: 'power1.out' })
        gsap.fromTo(panel.current, { autoAlpha: 0, y: 16, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' })
      }
      return
    }
    if (!d.open) return
    const done = () => {
      d.close()
      setMounted(false)
    }
    if (reduced) return done()
    gsap.to(backdrop.current, { autoAlpha: 0, duration: 0.18, ease: 'power1.in' })
    const tween = gsap.to(panel.current, { autoAlpha: 0, y: 10, scale: 0.98, duration: 0.18, ease: 'power2.in', onComplete: done })
    return () => void tween.kill()
  }, [open])

  // No <body>, fora de #screen: a impressão esconde a tela e deixa só o modal aberto.
  return createPortal(
    <Dialog
      ref={ref}
      aria-labelledby="modal-title"
      // Esc: o navegador fecharia na hora; cancelamos para animar a saída.
      onCancel={(e) => { e.preventDefault(); onClose() }}
    >
      <Backdrop ref={backdrop} data-backdrop onClick={onClose} />
      <Panel ref={panel} $width={width} role="document" data-panel>
        <Head>
          <div>
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            <h2 id="modal-title">{title}</h2>
          </div>
          <button type="button" className="close" aria-label="Fechar" onClick={onClose}><Icon name="close" size={18} className="" /></button>
        </Head>
        <Body>{mounted && children}</Body>
      </Panel>
    </Dialog>,
    document.body,
  )
}
