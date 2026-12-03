import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { MOBILE, numeric, t } from '../../theme/tokens'
import { gsap, prefersReducedMotion } from '../../motion'
import { Icon } from '../Icon'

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
  background: ${t.c.scrim};
  backdrop-filter: blur(3px);
`
const Panel = styled.div<{ $width: number }>`
  position: relative;
  width: min(${(p) => p.$width}px, 100%);
  max-height: calc(100dvh - 32px);
  display: flex;
  flex-direction: column;
  border-radius: ${t.radius.card};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.raised};
  color: ${t.c.text};
  overflow: hidden;
`
const Head = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 26px 26px 6px;
  .eyebrow { margin-bottom: 6px; font-size: 12.5px; font-weight: 500; color: ${t.c.muted}; }
  h2 { font-size: 24px; font-weight: 500; letter-spacing: -0.04em; }
  .close { display: grid; place-items: center; width: 38px; height: 38px; flex: none; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; color: ${t.c.text}; transition: background 0.2s ease; }
  .close:hover { background: ${t.c.sunkenStrong}; }
  ${MOBILE} { padding: 20px 18px 4px; }
`
const Body = styled.div`
  display: grid;
  gap: 14px;
  padding: 18px 26px 26px;
  overflow: auto;
  font-size: 14px;
  color: ${t.c.text2};
  h3 { margin-top: 8px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
  table { width: 100%; border-collapse: collapse; font-size: 13px; ${numeric} }
  th, td { padding: 11px 10px; text-align: left; border-bottom: 1px solid ${t.c.lineSoft}; white-space: nowrap; }
  th { font-size: 12px; font-weight: 500; color: ${t.c.muted}; }
  > button { justify-self: start; }
  ${MOBILE} { padding: 16px 18px 20px; }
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
        gsap.fromTo(panel.current, { autoAlpha: 0, y: 24, scale: 0.98 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.42, ease: 'power3.out' })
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
          <button type="button" className="close" aria-label="Fechar" onClick={onClose}><Icon name="close" size={17} /></button>
        </Head>
        <Body>{mounted && children}</Body>
      </Panel>
    </Dialog>,
    document.body,
  )
}
