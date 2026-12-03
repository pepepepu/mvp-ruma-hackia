import type { IdleConfidence, IdleDecisionStatus } from '../../api/types'

/** Confiança da estimativa: alta em verde, média neutra, baixa em âmbar. */
export function ConfidencePill({ level, compact = false }: { level: IdleConfidence; compact?: boolean }) {
  const tone = level === 'alta' ? 'teal' : level === 'baixa' ? 'amber' : ''
  return <span className={'pill ' + tone} title={`Confiança ${level}`}>{compact ? level : `Confiança ${level}`}</span>
}

export function DecisionPill({ status }: { status: IdleDecisionStatus }) {
  const tone = status === 'Reativação proposta' ? 'teal' : status === 'Avaliar reativação' ? 'amber' : ''
  return <span className={'pill ' + tone}>{status}</span>
}
