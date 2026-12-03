import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { gsap, prefersReducedMotion } from '../../motion'
import { t } from '../../theme/tokens'

const Panel = styled.div`
  position: fixed;
  z-index: 70;
  border-radius: ${t.radius.card};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.raised}, inset 0 0 0 1px ${t.c.lineSoft};
  transform-origin: top right;
  overflow: hidden;
`

/**
 * Painel flutuante preso a um botão (menus do topo). Entra com fade + leve escala,
 * fecha com clique fora ou Esc.
 */
export function Popover({ anchor, open, onClose, width = 320, align = 'end', children }: {
  anchor: RefObject<HTMLElement | null>
  open: boolean
  onClose: () => void
  width?: number
  align?: 'start' | 'end'
  children: ReactNode
}) {
  const panel = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)

  useLayoutEffect(() => {
    if (!open) return setPos(null)
    const place = () => {
      const r = anchor.current?.getBoundingClientRect()
      if (!r) return
      const w = Math.min(width, innerWidth - 16)
      const left = align === 'end' ? r.right - w : r.left
      setPos({ top: r.bottom + 10, left: Math.max(8, Math.min(left, innerWidth - w - 8)) })
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [open, anchor, width, align])

  useLayoutEffect(() => {
    if (!pos || !panel.current || prefersReducedMotion()) return
    gsap.fromTo(panel.current, { autoAlpha: 0, y: -8, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.3, ease: 'power3.out' })
    gsap.fromTo(panel.current.querySelectorAll('[data-pop-item]'), { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.3, stagger: 0.03, delay: 0.05, ease: 'power2.out' })
  }, [pos === null]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      const target = e.target as Node
      if (panel.current?.contains(target) || anchor.current?.contains(target)) return
      // Menus de seleção abertos de dentro do painel vivem num portal próprio.
      if ((target as Element).closest?.('[role="listbox"], [data-portal-menu]')) return
      onClose()
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down)
      document.removeEventListener('keydown', key)
    }
  }, [open, onClose, anchor])

  if (!open || !pos) return null
  return createPortal(
    <Panel ref={panel} role="dialog" style={{ top: pos.top, left: pos.left, width: Math.min(width, innerWidth - 16), transformOrigin: align === 'end' ? 'top right' : 'top left' }}>
      {children}
    </Panel>,
    document.body,
  )
}
