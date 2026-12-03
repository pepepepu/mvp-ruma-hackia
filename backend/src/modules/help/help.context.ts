import type { ParamValues } from '../parameters/parameters.definitions.ts'
import type { QueueService } from '../queue/queue.service.ts'
import type { QueueItem } from '../queue/queue.types.ts'
import { parametersText } from './help.knowledge.ts'

/** ~8 mil tokens (≈ 4 caracteres por token em português). */
export const MAX_CONTEXT_CHARS = 32_000
export const QUEUE_ROWS = 10
export const SERIES_MONTHS = 12
export const MAX_WELLS_IN_QUESTION = 2

export interface HelpScope {
  operator?: string
  field?: string
}

export interface DataContext {
  text: string
  /** Havia operadora selecionada com poços na fila. */
  hasScope: boolean
  /** Poços citados na pergunta que entraram no contexto. */
  wells: string[]
}

/**
 * Remove o que poderia fechar ou imitar as marcações do prompt. Os dados vêm de CSVs enviados por
 * usuários (nomes de poço, campo, operadora), então são tratados como texto não confiável.
 */
export const clean = (s: string, max = 120) =>
  s
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[<>{}`]/g, '')
    .slice(0, max)
    .trim()

const num = (n: number | null, d = 1) => (n === null ? '—' : n.toLocaleString('pt-BR', { maximumFractionDigits: d }))
const pct = (n: number | null) => (n === null ? '—' : `${num(n * 100, 1)}%`)
const brl = (n: number) => `R$ ${num(n, 0)}`

function queueRow(i: QueueItem): string {
  const parts = [
    `#${i.rank}`,
    clean(i.wellId),
    `campo ${clean(i.field)}`,
    `situação ${i.status}${i.decision ? ` (alerta calculado: ${i.alert})` : ''}`,
    `R$ em risco ${brl(i.loss)}`,
    `vs. esperado ${i.dev === null ? '—' : pct(i.dev)}`,
    `vazão real ${num(i.rate)} bbl/dia produzido`,
    `vazão esperada ${num(i.expectedRate)} bbl/dia produzido`,
    `petróleo ${num(i.petroleum)} bbl/dia`,
    `tempo produzindo ${pct(i.uptime)}`,
    `BSW ${pct(i.bsw)}`,
    `confiança ${i.confianca}${i.motivo_confianca ? ` (${clean(i.motivo_confianca)})` : ''}`,
  ]
  if (i.reasons.length) parts.push(`motivos: ${i.reasons.map((r) => clean(r.text, 160)).join('; ')}`)
  return parts.join(' | ')
}

/** Códigos de poço citados na pergunta que existem na fila do escopo (comparação sem traços nem caixa). */
export function wellsInQuestion(question: string, wellIds: readonly string[]): string[] {
  const compact = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
  const tokens = new Set((question.match(/[0-9A-Za-z]+(?:-[0-9A-Za-z]+){2,}/g) ?? []).map(compact))
  if (!tokens.size) return []
  return wellIds.filter((id) => tokens.has(compact(id))).slice(0, MAX_WELLS_IN_QUESTION)
}

/**
 * Monta o retrato de dados que a IA recebe: parâmetros, mês, resumo e top da fila do escopo escolhido e,
 * se a pergunta citar poços, a série deles. Nada além disso. Sem operadora, só os parâmetros.
 * Se passar do limite, corta primeiro as séries dos poços e depois linhas da fila (das últimas para as primeiras).
 */
export function buildDataContext(queue: QueueService, values: ParamValues, scope: HelpScope, question: string): DataContext {
  const header = `Parâmetros atuais da fila:\n${parametersText(values)}`
  if (!scope.operator) return { text: `${header}\n\nNenhuma operadora selecionada: não há dados de poços neste contexto.`, hasScope: false, wells: [] }

  const q = { operator: scope.operator, field: scope.field }
  const summary = queue.summary(q)
  const label = `${clean(summary.operator)}${summary.field ? ` · campo ${clean(summary.field)}` : ' · todos os campos'}`
  if (!summary.totals.wells)
    return { text: `${header}\n\nA operadora selecionada (${label}) não tem poços na fila.`, hasScope: false, wells: [] }

  const t = summary.totals
  const overview = [
    `Escopo: ${label}. Mês da fila: ${summary.period ?? '—'} (mês anterior: ${summary.previousPeriod ?? 'nenhum'}).`,
    `Poços na fila: ${t.wells} (${t.producing} produzindo). Petróleo total ${num(t.petroleum)} bbl/dia, BSW ${pct(t.bsw)}.`,
    `Por situação: ${Object.entries(t.byStatus).map(([s, n]) => `${s} ${n}`).join(', ')}. Com decisão registrada: ${t.decided}.`,
    `R$ em risco total no mês: ${brl(t.loss)}; dos poços em Investigar: ${brl(t.investigateLoss)}.`,
  ].join('\n')

  const page = queue.list({ ...q, page: 1, pageSize: QUEUE_ROWS, status: 'all', dir: 'desc' })
  const rows = page.data.map(queueRow)

  const ids = queue.wellOptions(q).data.map((w) => w.wellId)
  const wells = wellsInQuestion(question, ids)
  const series = wells.map((id) => {
    const d = queue.detail(q, id)
    const months = d.series.slice(-SERIES_MONTHS).map(
      (s) => `  ${s.period}: petróleo ${num(s.petroleum)} bbl/dia, água ${num(s.water)} bbl/dia, tempo produzindo ${pct(s.uptime)}, vazão ${num(s.rate)} bbl/dia produzido`,
    )
    return `Poço ${clean(d.wellId)} (posição ${d.rank} de ${d.queueSize}): ${queueRow(d)}\nIdade: ${d.age === null ? 'desconhecida (produzia antes do primeiro mês do banco)' : `${d.age} meses`}. Origem do esperado: ${d.expectedSource}. Critério dos parecidos: ${d.peers.criterion}.\nSérie mensal:\n${months.join('\n')}`
  })

  const compose = (r: string[], s: string[]) =>
    [
      header,
      overview,
      `Primeiros ${r.length} poços da fila (ordem da fila):\n${r.join('\n')}`,
      ...(s.length ? [`Poços citados na pergunta:\n${s.join('\n\n')}`] : []),
    ].join('\n\n')

  let text = compose(rows, series)
  while (text.length > MAX_CONTEXT_CHARS && series.length) {
    series.pop()
    wells.pop()
    text = compose(rows, series)
  }
  while (text.length > MAX_CONTEXT_CHARS && rows.length) {
    rows.pop()
    text = compose(rows, series)
  }
  return { text, hasScope: true, wells }
}
