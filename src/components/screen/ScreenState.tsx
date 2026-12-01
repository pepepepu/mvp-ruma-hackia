import { useRef, type ReactNode } from 'react'
import styled from 'styled-components'
import { theme as t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { gsap, prefersReducedMotion, useGSAP } from './motion'

type Tone = 'primary' | 'danger'

const Area = styled.div<{ $tone: Tone }>`
  flex: 1;
  min-height: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
  padding: 48px 24px;
  border: 2px dashed color-mix(in srgb, ${(p) => (p.$tone === 'danger' ? t.color.danger : t.color.primary)} 45%, transparent);
  border-radius: ${t.radius.lg};
  background: transparent;
  color: ${(p) => (p.$tone === 'danger' ? t.color.danger : t.color.primaryText)};
  h2 { margin: 8px 0 0; font-size: 20px; letter-spacing: -0.02em; color: inherit; }
  p { margin: 0; max-width: 480px; font-size: 14.5px; color: inherit; opacity: 0.85; }
`
const Badge = styled.span<{ $tone: Tone }>`
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 20px;
  background: color-mix(in srgb, ${(p) => (p.$tone === 'danger' ? t.color.danger : t.color.primary)} 12%, transparent);
  color: inherit;
`
const Actions = styled.div`
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  justify-content: center;
  margin-top: 14px;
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
      {icon && <Badge $tone={tone}><Icon name={icon} size={30} weight="duotone" className="" /></Badge>}
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      {actions && <Actions>{actions}</Actions>}
    </Area>
  )
}

export function EmptyState({ icon = 'data', ...rest }: StateProps) {
  return <StateArea tone="primary" icon={icon} {...rest} />
}

export function ErrorState({ title = 'Não foi possível carregar', icon = 'alert', ...rest }: Partial<StateProps>) {
  return <StateArea tone="danger" icon={icon} title={title} role="alert" {...rest} />
}

const Pulse = styled.div`
  display: flex;
  gap: 8px;
  span { width: 10px; height: 10px; border-radius: 50%; background: currentColor; opacity: 0.35; }
`
export function LoadingState({ label = 'Carregando dados…' }: { label?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useGSAP(
    () => {
      if (prefersReducedMotion()) return
      gsap.to(gsap.utils.selector(ref)('span'), { opacity: 1, scale: 1.35, duration: 0.45, ease: 'sine.inOut', yoyo: true, repeat: -1, stagger: 0.15 })
    },
    { scope: ref },
  )
  return (
    <Area $tone="primary" aria-busy="true" role="status">
      <Pulse ref={ref} aria-hidden="true"><span /><span /><span /></Pulse>
      <p>{label}</p>
    </Area>
  )
}
