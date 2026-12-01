import { useGSAP } from '@gsap/react'
import gsap from 'gsap'
import { useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import logo from '../../assets/ruma.png'
import mark from '../../assets/mark.svg'
import { statusOf } from '../../domain/analysis'
import { useRuma } from '../../state/useRuma'
import { Icon } from '../Icon'
import { VIEWS } from '../routes'
import * as S from './Sidebar.styles'
import { SIDEBAR, WIDTH_VAR } from './tokens'
import { useTheme } from '../../theme/useTheme'

const SQUARE = 44
const SQUARE_X = 4
const EXPANDED_INNER = SIDEBAR.expanded - 25

gsap.registerPlugin(useGSAP)

export interface SidebarProps {
  collapsed: boolean
  isMobile: boolean
  onToggleCollapsed: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

const sections = VIEWS.reduce<{ title: string; items: typeof VIEWS }[]>((acc, v) => {
  if (v.section || !acc.length) acc.push({ title: v.section ?? '', items: [] })
  acc[acc.length - 1].items.push(v)
  return acc
}, [])

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function Sidebar({ collapsed, isMobile, onToggleCollapsed, mobileOpen, onCloseMobile }: SidebarProps) {
  const { ranked, decisions } = useRuma()
  const { pathname } = useLocation()
  const asideRef = useRef<HTMLElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const indicatorRef = useRef<HTMLSpanElement>(null)
  const tl = useRef<gsap.core.Timeline>(null)
  const prev = useRef<{ collapsed: boolean; isMobile: boolean } | null>(null)
  const placed = useRef(false)
  const [tooltips, setTooltips] = useState(collapsed && !isMobile)
  const { theme, toggle: toggleTheme } = useTheme()
  const themeRef = useRef<HTMLButtonElement>(null)
  const themeReady = useRef(false)
  const toInvestigate = ranked.filter((r) => statusOf(r, decisions) === 'Investigar').length
  const target = collapsed && !isMobile

  useGSAP(
    () => {
      gsap.to('[data-glow="ambient"]', { xPercent: 5, yPercent: -4, duration: 12, repeat: -1, yoyo: true, ease: 'sine.inOut' })
    },
    { scope: asideRef },
  )

  useGSAP(
    () => {
      const q = gsap.utils.selector(asideRef)
      const root = document.documentElement
      const fades = q('[data-fade]')
      const first = prev.current === null || prev.current.isMobile !== isMobile
      const changed = !prev.current || prev.current.collapsed !== target || first
      prev.current = { collapsed: target, isMobile }
      if (!changed) return

      tl.current?.kill()
      const float = gsap.getTweensOf(q('[data-glow="ambient"]')).find((tw) => tw.vars.repeat === -1)
      float?.pause()
      if (first) gsap.set(root, { [WIDTH_VAR]: (target ? SIDEBAR.collapsed : SIDEBAR.expanded) + 'px' })
      const t = gsap.timeline({ defaults: { ease: 'power3.inOut' } })
      tl.current = t

      const squares = q('[data-square]')
      const D = 0.45
      const EASE = 'power2.inOut'
      if (target) {
        t.to(fades, { autoAlpha: 0, duration: 0.2, ease: 'power1.out' }, 0)
          .to(q('[data-glow="sweep"]'), { opacity: 0, duration: 0.2 }, 0)
          .to(q('[data-glow="ambient"]'), { opacity: 0.2, duration: D }, 0)
          .to(root, { [WIDTH_VAR]: SIDEBAR.collapsed + 'px', duration: D, ease: EASE }, 0)
          .to(squares, { width: SQUARE, marginLeft: SQUARE_X, duration: D, ease: EASE }, 0)
          .to(q('[data-footer]'), { height: 109, duration: D, ease: EASE }, 0)
          .to(q('[data-collapse]'), { x: -9, y: 45, duration: D, ease: EASE }, 0)
          .to(q('[data-mono], [data-divider], [data-dot]'), { autoAlpha: 1, duration: 0.3, ease: 'power1.out' }, D - 0.2)
          .call(() => setTooltips(true))
          .call(() => void float?.resume())
      } else {
        t.call(() => setTooltips(false))
          .to(q('[data-mono], [data-divider], [data-dot]'), { autoAlpha: 0, duration: 0.15, ease: 'power1.in' }, 0)
          .to(root, { [WIDTH_VAR]: SIDEBAR.expanded + 'px', duration: D, ease: EASE }, 0)
          .to(squares, { width: EXPANDED_INNER, marginLeft: 0, duration: D, ease: EASE, clearProps: 'width' }, 0)
          .to(q('[data-footer]'), { height: 64, duration: D, ease: EASE }, 0)
          .to(q('[data-collapse]'), { x: 0, y: 0, duration: D, ease: EASE }, 0)
          .fromTo(
            q('[data-glow="sweep"]'),
            { opacity: 0, backgroundPosition: '100% 0' },
            { keyframes: [{ opacity: 0.6, duration: 0.3, ease: 'sine.out' }, { backgroundPosition: '0% 0', duration: 1.2, ease: 'sine.inOut' }, { opacity: 0, duration: 0.6, ease: 'sine.in' }] },
            0,
          )
          .to(q('[data-glow="ambient"]'), { opacity: 1, duration: 0.8, ease: 'sine.out' }, 0.1)
          .to(fades, { autoAlpha: 1, duration: 0.3, stagger: 0.008, ease: 'power1.out' }, D * 0.55)
          .call(() => void float?.resume(), [], D)
      }

      if (first || reducedMotion()) {
        t.progress(1)
      }
    },
    { scope: asideRef, dependencies: [target, isMobile] },
  )

  useGSAP(
    () => {
      const el = navRef.current?.querySelector<HTMLElement>('a.active')
      if (!el || !indicatorRef.current) {
        placed.current = false
        gsap.set(indicatorRef.current, { autoAlpha: 0 })
        return
      }
      if (!placed.current || reducedMotion()) {
        placed.current = true
        gsap.set(indicatorRef.current, { y: el.offsetTop, autoAlpha: 1 })
      }
      else
        gsap.to(indicatorRef.current, { y: el.offsetTop, duration: 0.4, ease: 'power2.out' })
    },
    { dependencies: [pathname] },
  )

  useGSAP(
    () => {
      const q = gsap.utils.selector(themeRef)
      const dark = theme === 'dark'
      const d = !themeReady.current || reducedMotion() ? 0 : 1
      themeReady.current = true
      gsap.to(q(`[data-theme-icon="${dark ? 'dark' : 'light'}"]`), { autoAlpha: 1, rotate: 0, scale: 1, duration: 0.5 * d, ease: 'power2.out' })
      gsap.to(q(`[data-theme-icon="${dark ? 'light' : 'dark'}"]`), { autoAlpha: 0, rotate: dark ? 90 : -90, scale: 0.5, duration: 0.35 * d, ease: 'power2.in' })
      gsap.to(q('[data-switch] i'), { x: dark ? 16 : 0, duration: 0.45 * d, ease: 'power2.inOut' })
      gsap.to(q('[data-switch]'), { backgroundColor: dark ? '#2f8a80' : '#2c3a3b', duration: 0.45 * d, ease: 'power2.inOut' })
    },
    { dependencies: [theme] },
  )

  useGSAP(
    () => {
      const aside = asideRef.current
      const backdrop = backdropRef.current
      if (!isMobile) {
        gsap.set(aside, { clearProps: 'transform' })
        gsap.set(backdrop, { autoAlpha: 0 })
        return
      }
      const d = reducedMotion() ? 0 : 1
      gsap.to(backdrop, { autoAlpha: mobileOpen ? 1 : 0, duration: 0.3 * d })
      gsap.to(aside, { xPercent: mobileOpen ? 0 : -100, duration: (mobileOpen ? 0.45 : 0.3) * d, ease: mobileOpen ? 'power3.out' : 'power2.inOut' })
      if (mobileOpen)
        gsap.fromTo(
          gsap.utils.selector(aside)('nav a'),
          { autoAlpha: 0 },
          { autoAlpha: 1, duration: 0.3 * d, stagger: 0.02 * d, delay: 0.1 * d, ease: 'power1.out' },
        )
    },
    { dependencies: [mobileOpen, isMobile] },
  )

  return (
    <>
      <S.Backdrop ref={backdropRef} onClick={onCloseMobile} aria-hidden="true" />
      <S.Aside ref={asideRef} id="side" aria-label="Barra lateral">
        <S.Ambient data-glow="ambient" />
        <S.Sweep data-glow="sweep" />

        <S.Brand>
          <img src={logo} alt="Ruma" data-fade />
          <S.Monogram data-mono aria-hidden="true"><img src={mark} alt="" /></S.Monogram>
        </S.Brand>

        <S.Nav ref={navRef} aria-label="Menu principal">
          <S.Indicator ref={indicatorRef} data-square />
          {sections.map((sec) => (
            <div key={sec.title}>
              <S.Section>
                <span data-fade>{sec.title}</span>
                <i data-divider />
              </S.Section>
              {sec.items.map((v) => (
                <S.Item key={v.path} to={v.path} data-square data-label={v.title} data-tip={tooltips} onClick={onCloseMobile}>
                  {({ isActive }) => (
                    <>
                      <Icon name={v.icon} size={20} weight={isActive ? 'duotone' : 'regular'} className="" />
                      <span data-fade>{v.title}</span>
                      {v.path === '/fila' && toInvestigate > 0 && (
                        <>
                          <S.Count data-fade aria-label={`${toInvestigate} para investigar`}>{toInvestigate}</S.Count>
                          <S.Dot data-dot aria-hidden="true" />
                        </>
                      )}
                    </>
                  )}
                </S.Item>
              ))}
            </div>
          ))}
        </S.Nav>

        <S.ThemeRow
          ref={themeRef}
          type="button"
          data-square
          role="switch"
          aria-checked={theme === 'dark'}
          aria-label="Modo noite"
          title={target ? 'Modo noite' : undefined}
          onClick={() => toggleTheme(themeRef.current)}
        >
          <span className="ico" aria-hidden="true">
            <span data-theme-icon="dark"><Icon name="moon" size={20} weight="duotone" className="" /></span>
            <span data-theme-icon="light"><Icon name="sun" size={20} weight="duotone" className="" /></span>
          </span>
          <span data-fade>Modo noite</span>
          <S.Switch data-fade data-switch aria-hidden="true"><i /></S.Switch>
        </S.ThemeRow>

        <S.Footer data-footer>
          <S.FooterRow>
            <S.Avatar>EP</S.Avatar>
            <S.User data-fade>
              <strong>Eng. de produção</strong>
              <small>Área de operação</small>
            </S.User>
          </S.FooterRow>
          <S.CollapseButton
            data-collapse
            type="button"
            onClick={isMobile ? onCloseMobile : onToggleCollapsed}
            aria-label={target ? 'Expandir menu' : 'Recolher menu'}
            title={target ? 'Expandir (Ctrl+B)' : 'Recolher (Ctrl+B)'}
          >
            <Icon name="sidebar" size={18} className="" />
          </S.CollapseButton>
        </S.Footer>
      </S.Aside>
    </>
  )
}
