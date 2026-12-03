import type { IdleConfidence, IdleDecisionStatus } from '../../api/types'
import { Tag, type TagTone } from '../ui'

/** Confiança da estimativa: alta em grafite, média neutra, baixa tracejada (como "Sem referência"). */
const CONFIDENCE_TONE: Record<IdleConfidence, TagTone> = { alta: 'ink', média: 'soft', baixa: 'dashed' }

export function ConfidencePill({ level, compact = false }: { level: IdleConfidence; compact?: boolean }) {
  return <Tag tone={CONFIDENCE_TONE[level]} title={`Confiança ${level}`}>{compact ? level : `Confiança ${level}`}</Tag>
}

/** Decisão da equipe: proposta em grafite (decidido), avaliação no acento suave, descarte apagado. */
const DECISION_TONE: Record<IdleDecisionStatus, TagTone> = { 'Reativação proposta': 'ink', 'Avaliar reativação': 'accentSoft', Descartado: 'muted' }

export function DecisionPill({ status }: { status: IdleDecisionStatus }) {
  return <Tag tone={DECISION_TONE[status]}>{status}</Tag>
}
