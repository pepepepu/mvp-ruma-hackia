import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { gsap, prefersReducedMotion, useGSAP } from '../../motion'
import { t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'

type Tone = 'ink' | 'danger'

const Area = styled.div<{ $tone: Tone }>`
  min-height: 420px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 12px;
  padding: 56px 24px;
  border-radius: ${t.radius.card};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.card};
  h2 { margin-top: 10px; font-size: 26px; font-weight: 500; letter-spacing: -0.04em; color: ${t.c.text}; }
  p { max-width: 520px; font-size: 14.5px; color: ${t.c.muted}; }
`
const Badge = styled.span<{ $tone: Tone }>`
  display: grid;
  place-items: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: ${(p) => (p.$tone === 'danger' ? t.c.accent : t.c.ink)};
  color: ${(p) => (p.$tone === 'danger' ? t.c.onAccent : t.c.onInk)};
`
const Actions = styled.div`
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 16px;
`
interface StateProps {
  icon?: IconName
  title: string
  description?: ReactNode
  actions?: ReactNode
}

function StateArea({ tone, icon, title, description, actions, role }: StateProps & { tone: Tone; role?: string }) {
  return (
    <Area $tone={tone} data-reveal role={role}>
      {icon && <Badge $tone={tone}><Icon name={icon} size={30} /></Badge>}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {actions && <Actions>{actions}</Actions>}
    </Area>
  )
}

export function EmptyState({ icon = 'data', ...rest }: StateProps) {
  return <StateArea tone="ink" icon={icon} {...rest} />
}

export function ErrorState({ title = 'Não foi possível carregar', icon = 'alert', ...rest }: Partial<StateProps>) {
  return <StateArea tone="danger" icon={icon} title={title} role="alert" {...rest} />
}

const Pins = styled.div`
  position: relative;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 18px;
  height: 76px;
  padding: 0 14px;
  /* chão: uma linha curta sob os três pinos, como na marca */
  &::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 2px; background: ${t.c.lineSoft}; }
  .pin { display: flex; flex-direction: column; align-items: center; }
  .dot { width: 11px; height: 11px; border-radius: 50%; background: ${t.c.text}; box-shadow: 0 0 0 4px ${t.c.surface}; }
  .stem { width: 2px; border-radius: 2px; background: ${t.c.subtle}; }
  .pin.main .dot { width: 14px; height: 14px; background: ${t.c.accent}; box-shadow: 0 0 0 4px ${t.c.surface}, 0 0 0 9px ${t.c.accentSoft}; }
  .pin.main .stem { background: ${t.c.text}; }
`
/** Alturas da marca da Ruma: o pino do meio é o mais alto e leva o acento. */
const PINS = [
  { h: 30, cls: 'pin' },
  { h: 58, cls: 'pin main' },
  { h: 42, cls: 'pin' },
]

/** Carregando: os três pinos da marca sobem e descem em fase, como cavalos de bombeio. */
export function LoadingState({ label = 'Carregando dados…' }: { label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      const stems = gsap.utils.selector(ref)('.stem')
      const tl = gsap.timeline({ repeat: -1 })
      stems.forEach((el, i) => {
        const h = PINS[i]!.h
        tl.to(el, { height: h * 0.38, duration: 0.5, ease: 'sine.inOut', yoyo: true, repeat: 1 }, i * 0.16)
      })
      tl.to({}, { duration: 0.25 })
      gsap.fromTo(gsap.utils.selector(ref)('.pin.main .dot'), { scale: 1 }, { scale: 1.12, duration: 0.5, yoyo: true, repeat: -1, ease: 'sine.inOut' })
    },
    { scope: ref },
  )
  return (
    <Area $tone="ink" aria-busy="true" role="status">
      <Pins ref={ref} aria-hidden>
        {PINS.map((p, i) => (
          <span key={i} className={p.cls}><span className="dot" /><span className="stem" style={{ height: p.h }} /></span>
        ))}
      </Pins>
      <p style={{ marginTop: 22, fontSize: 13.5 }}>{label}</p>
    </Area>
  )
}
