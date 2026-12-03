import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { useSlidingIndicator } from './useSlidingIndicator'

export interface SegmentedItem<V extends string> {
  value: V
  label: ReactNode
  icon?: IconName
  /** Número pequeno ao lado do rótulo (ex.: alterações não salvas). */
  count?: number
}

const Root = styled.div<{ $block: boolean; $vertical: boolean }>`
  position: relative;
  display: ${(p) => (p.$block || p.$vertical ? 'flex' : 'inline-flex')};
  flex-direction: ${(p) => (p.$vertical ? 'column' : 'row')};
  gap: 2px;
  padding: 4px;
  border-radius: ${(p) => (p.$vertical ? t.radius.card : t.radius.pill)};
  background: ${t.c.sunken};
  max-width: 100%;
  overflow-x: ${(p) => (p.$vertical ? 'visible' : 'auto')};
  scrollbar-width: none;
  .pill {
    position: absolute;
    left: 0;
    top: 0;
    border-radius: ${t.radius.pill};
    background: ${t.c.ink};
    box-shadow: 0 6px 16px -8px rgba(var(--shadow-rgb), 0.5);
    opacity: 0;
    pointer-events: none;
  }
  button {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: ${(p) => (p.$vertical ? 'flex-start' : 'center')};
    gap: 7px;
    flex: ${(p) => (p.$block ? '1 0 auto' : 'none')};
    height: 36px;
    padding: 0 16px;
    border-radius: ${t.radius.pill};
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    color: ${t.c.text2};
    transition: color 0.25s ease;
  }
  button:hover { color: ${t.c.text}; }
  button[aria-pressed='true'] { color: ${t.c.onInk}; }
  .count {
    min-width: 20px;
    height: 20px;
    padding: 0 6px;
    display: inline-grid;
    place-items: center;
    border-radius: ${t.radius.pill};
    background: ${t.c.accent};
    color: ${t.c.onAccent};
    font-size: 11px;
    font-weight: 700;
    margin-left: auto;
  }
`

/** Abas em pill: o ativo fica em grafite e o fundo desliza até ele. */
export function Segmented<V extends string>({ items, value, onChange, block = false, vertical = false, 'aria-label': label }: {
  items: SegmentedItem<V>[]
  value: V
  onChange: (v: V) => void
  block?: boolean
  vertical?: boolean
  'aria-label'?: string
}) {
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  useSlidingIndicator(root, pill, 'button[aria-pressed="true"]', items.length)
  return (
    <Root ref={root} role="group" aria-label={label} $block={block} $vertical={vertical}>
      <span ref={pill} className="pill" aria-hidden />
      {items.map((it) => (
        <button key={it.value} type="button" aria-pressed={it.value === value} onClick={() => onChange(it.value)}>
          {it.icon && <Icon name={it.icon} size={16} />}
          {it.label}
          {!!it.count && <span className="count">{it.count}</span>}
        </button>
      ))}
    </Root>
  )
}
