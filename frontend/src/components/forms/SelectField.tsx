import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { gsap, prefersReducedMotion } from '../screen/motion'
import { ControlWrap, FieldRoot } from './Field.styles'

export interface SelectOption {
  value: string
  label: string
}

export interface SelectFieldProps {
  label?: ReactNode
  icon?: IconName
  options: SelectOption[]
  value: string
  onChange: (value: string) => void
  hint?: ReactNode
  className?: string
  disabled?: boolean
  id?: string
  'aria-label'?: string
}

/** Acima disso, o dropdown ganha uma busca. */
const SEARCH_FROM = 12

const Trigger = styled.button`
  display: flex;
  align-items: center;
  text-align: left;
  font-weight: 400 !important;
  cursor: pointer;
  .text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  &:disabled { cursor: default; opacity: 0.5; }
`
const Trail = styled.span<{ $open: boolean }>`
  svg { transition: transform 0.2s ease; transform: rotate(${(p) => (p.$open ? 180 : 0)}deg); }
`
const Menu = styled.div`
  position: fixed;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  padding: 6px;
  border-radius: ${t.radius.md};
  background: ${t.color.surface};
  border: 1px solid ${t.color.border};
  box-shadow: ${t.shadow.raised};
  transform-origin: top center;
  .search {
    margin: 0 0 6px;
    padding: 0 12px;
    height: 36px;
    border-radius: ${t.radius.sm};
    border: 1px solid ${t.color.border};
    background: ${t.color.tint};
    color: ${t.color.text};
    font: 13.5px ${t.font};
    &:focus { outline: none; border-color: ${t.color.primary}; background: ${t.color.surface}; }
  }
  ul { margin: 0; padding: 0; list-style: none; overflow-y: auto; max-height: 280px; outline: none; scrollbar-width: thin; scrollbar-color: ${t.color.border} transparent; }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 9px 10px;
    border-radius: 8px;
    font-size: 13.5px;
    color: ${t.color.text};
    cursor: pointer;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  li[data-active='true'] { background: ${t.color.tint}; }
  li[aria-selected='true'] { color: ${t.color.primaryText}; font-weight: 600; }
  li svg { flex: none; color: ${t.color.primary}; }
  .empty { padding: 10px; font-size: 13px; color: ${t.color.muted}; }
`

/** Select com dropdown próprio (sem o menu do sistema), com teclado e busca para listas longas. */
export function SelectField({ label, icon, options, value, onChange, hint, className, disabled, id: idProp, 'aria-label': ariaLabel }: SelectFieldProps) {
  const autoId = useId()
  const id = idProp ?? autoId
  const listId = `${id}-list`
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [rect, setRect] = useState<{ top?: number; bottom?: number; left: number; width: number; up: boolean } | null>(null)
  const current = options.find((o) => o.value === value)
  const searchable = options.length >= SEARCH_FROM
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options
  }, [options, query])

  const place = () => {
    const r = trigger.current?.getBoundingClientRect()
    if (!r) return
    const width = Math.max(r.width, 220)
    const up = r.bottom + 320 > innerHeight && r.top > 320
    setRect({ ...(up ? { bottom: innerHeight - r.top + 6 } : { top: r.bottom + 6 }), left: Math.max(8, Math.min(r.left, innerWidth - width - 8)), width, up })
  }
  const openMenu = () => {
    if (disabled) return
    place()
    setQuery('')
    setActive(Math.max(0, options.findIndex((o) => o.value === value)))
    setOpen(true)
  }
  const close = (focus = true) => {
    setOpen(false)
    if (focus) trigger.current?.focus()
  }
  const pick = (o: SelectOption | undefined) => {
    if (!o) return
    if (o.value !== value) onChange(o.value)
    close()
  }

  // Entrada do menu: fade + leve escala, no mesmo ritmo do resto da aplicação.
  useLayoutEffect(() => {
    if (!open || !menu.current) return
    if (!prefersReducedMotion()) gsap.fromTo(menu.current, { opacity: 0, y: rect?.up ? 4 : -4, scale: 0.98 }, { opacity: 1, y: 0, scale: 1, duration: 0.18, ease: 'power2.out' })
    if (searchable) menu.current.querySelector('input')?.focus()
    else list.current?.focus()
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active, open])

  useEffect(() => {
    if (!open) return
    const outside = (e: PointerEvent) => {
      const target = e.target as Node
      if (!menu.current?.contains(target) && !trigger.current?.contains(target)) close(false)
    }
    const reflow = () => place()
    document.addEventListener('pointerdown', outside)
    addEventListener('resize', reflow)
    addEventListener('scroll', reflow, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      removeEventListener('resize', reflow)
      removeEventListener('scroll', reflow, true)
    }
  }, [open])

  const onTriggerKey = (e: KeyboardEvent) => {
    if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
      e.preventDefault()
      openMenu()
    }
  }
  const onMenuKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(shown.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(shown.length - 1) }
    else if (e.key === 'Enter') { e.preventDefault(); pick(shown[active]) }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close() }
  }

  const control = (
    <ControlWrap $icon={!!icon} $invalid={false} $trailing>
      {icon && <span className="lead"><Icon name={icon} size={18} className="" /></span>}
      <Trigger
        ref={trigger}
        id={id}
        type="button"
        className="control"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? close() : openMenu())}
        onKeyDown={onTriggerKey}
      >
        <span className="text">{current?.label ?? 'Selecione'}</span>
      </Trigger>
      <Trail className="trail" $open={open}><Icon name="caretDown" size={14} weight="bold" className="" /></Trail>
    </ControlWrap>
  )

  const dropdown =
    open && rect &&
    createPortal(
      <Menu
        ref={menu}
        onKeyDown={onMenuKey}
        style={{ top: rect.top, bottom: rect.bottom, left: rect.left, width: rect.width, transformOrigin: rect.up ? 'bottom center' : undefined }}
      >
        {searchable && (
          <input className="search" type="search" placeholder="Buscar…" aria-label="Buscar opção" aria-controls={listId} value={query} onChange={(e) => { setQuery(e.target.value); setActive(0) }} />
        )}
        <ul ref={list} id={listId} role="listbox" tabIndex={-1} aria-label={ariaLabel ?? (typeof label === 'string' ? label : undefined)} aria-activedescendant={shown[active] ? `${id}-opt-${active}` : undefined}>
          {shown.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              data-index={i}
              role="option"
              aria-selected={o.value === value}
              data-active={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(o)}
              title={o.label}
            >
              <span>{o.label}</span>
              {o.value === value && <Icon name="check" size={15} className="" />}
            </li>
          ))}
        </ul>
        {!shown.length && <div className="empty">Nada encontrado.</div>}
      </Menu>,
      document.body,
    )

  if (!label && !hint)
    return (
      <span className={className} style={{ minWidth: 0 }}>
        {control}
        {dropdown}
      </span>
    )
  return (
    <FieldRoot as="div" className={className}>
      {label && <label className="label" htmlFor={id}>{label}</label>}
      {control}
      {hint && <span className="hint">{hint}</span>}
      {dropdown}
    </FieldRoot>
  )
}
