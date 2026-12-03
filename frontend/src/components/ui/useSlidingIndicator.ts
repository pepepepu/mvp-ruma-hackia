import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'
import { gsap, prefersReducedMotion } from '../../motion'

/**
 * Faz um "pill" de fundo deslizar até o item ativo de um grupo (abas, navegação, filtros).
 * O item ativo é achado pelo seletor; o indicador mede posição e largura dele.
 */
export function useSlidingIndicator(container: RefObject<HTMLElement | null>, indicator: RefObject<HTMLElement | null>, selector: string, key: unknown) {
  const placed = useRef(false)

  const place = (animate: boolean) => {
    const box = container.current
    const pill = indicator.current
    if (!box || !pill) return
    const el = box.querySelector<HTMLElement>(selector)
    if (!el) {
      gsap.to(pill, { autoAlpha: 0, duration: 0.15 })
      placed.current = false
      return
    }
    const vars = { x: el.offsetLeft, y: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight, autoAlpha: 1 }
    if (!animate || !placed.current || prefersReducedMotion()) gsap.set(pill, vars)
    else gsap.to(pill, { ...vars, duration: 0.45, ease: 'power3.out', overwrite: true })
    placed.current = true
  }

  useLayoutEffect(() => {
    place(true)
  })

  useEffect(() => {
    const box = container.current
    if (!box) return
    const ro = new ResizeObserver(() => place(false))
    ro.observe(box)
    // Fontes carregando mudam a largura dos itens.
    void document.fonts?.ready.then(() => place(false))
    return () => ro.disconnect()
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
}
