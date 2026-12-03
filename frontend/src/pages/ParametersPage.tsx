import { useId, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { simulateParameters } from '../api/ruma'
import type { ParameterDefinition, ParameterKey, ParametersState, ParameterValues, QueueImpact } from '../api/types'
import { useApiData, useDebounced } from '../api/useApiData'
import { Badge } from '../components/Badge'
import { Card, CardMessage } from '../components/cards'
import { ControlWrap } from '../components/forms/Field.styles'
import { Icon, type IconName } from '../components/Icon'
import { ActionButton, LoadingState, MainScreenTemplate, ScrollColumn, Split } from '../components/screen'
import { gsap, prefersReducedMotion, useGSAP } from '../components/screen/motion'
import { useToast } from '../components/toast'
import { fmt, monthLabel, moneyShort } from '../domain/format'
import { formatParam, UNIT_SUFFIX } from '../domain/parameters'
import type { AlertState } from '../domain/types'
import { useRuma } from '../state/useRuma'
import { MOBILE, theme as t } from '../theme/tokens'

type Edits = Partial<Record<ParameterKey, string>>

/** Menu de seções, como numa tela de preferências. */
const Nav = styled.nav`
  display: grid;
  align-self: start;
  gap: 4px;
  padding: 8px;
  border: 1px solid ${t.color.border};
  border-radius: ${t.radius.lg};
  button { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border: 0; border-radius: 10px; background: none; text-align: left; font-size: 13.5px; font-weight: 600; color: ${t.color.muted}; cursor: pointer; transition: background 0.15s ease, color 0.15s ease; }
  button:hover { background: ${t.color.tint}; color: ${t.color.text}; }
  button[aria-current='true'] { background: ${t.color.primarySoft}; color: ${t.color.primaryText}; }
  .count { min-width: 20px; padding: 1px 6px; border-radius: 999px; font-size: 11px; font-weight: 700; text-align: center; background: ${t.color.primary}; color: #fff; }
  @media (max-width: 960px) { display: flex; overflow-x: auto; button { width: auto; white-space: nowrap; } }
`
/** Lista de preferências: rola por dentro do card. */
const Rows = styled.div`
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 8px;
  scrollbar-width: thin;
  scrollbar-color: ${t.color.border} transparent;
  ${MOBILE} { padding-inline: 16px; }
`
/** Uma preferência: nome e explicação à esquerda, campo e padrão à direita. */
const Row = styled.div<{ $changed: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 190px;
  gap: 8px 28px;
  align-items: start;
  padding: 18px 0;
  & + & { border-top: 1px solid ${t.color.borderSoft}; }
  .name { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14px; font-weight: 600; color: ${t.color.text}; }
  .name em { font-style: normal; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: ${t.color.primarySoft}; color: ${t.color.primaryText}; }
  .desc { margin: 4px 0 0; font-size: 12.5px; line-height: 1.5; color: ${t.color.muted}; }
  .control { display: grid; gap: 6px; }
  .control .trail { font-size: 12.5px; font-weight: 600; }
  .control input { font-variant-numeric: tabular-nums; }
  ${(p) => p.$changed && `.control input { border-color: ${t.color.primary}; }`}
  .meta { display: flex; justify-content: space-between; gap: 8px; font-size: 11.5px; color: ${t.color.subtle}; }
  .meta button { padding: 0; border: 0; background: none; color: ${t.color.primaryText}; font: inherit; font-weight: 600; cursor: pointer; }
  .error { font-size: 12px; font-weight: 600; color: ${t.color.danger}; }
  ${MOBILE} { grid-template-columns: 1fr; }
`
const Impact = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
  th { text-align: right; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.color.muted}; padding: 0 0 8px 10px; white-space: nowrap; }
  th:first-child { text-align: left; padding-left: 0; }
  td { padding: 9px 0 9px 10px; border-top: 1px solid ${t.color.borderSoft}; text-align: right; font-variant-numeric: tabular-nums; }
  td:first-child { text-align: left; padding-left: 0; }
  .up { color: ${t.color.amber}; font-weight: 700; }
  .down { color: ${t.color.primaryText}; font-weight: 700; }
  .same { color: ${t.color.subtle}; }
`
const Changes = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 6px;
  font-size: 12.5px;
  li { display: flex; justify-content: space-between; gap: 10px; color: ${t.color.muted}; }
  li b { color: ${t.color.text}; font-weight: 600; white-space: nowrap; }
`
const Note = styled.p`
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: ${t.color.muted};
`

type SectionId = 'triage' | 'value' | 'calculation' | 'idle' | 'display'
const SECTIONS: { id: SectionId; title: string; subtitle: string; icon: IconName; match: (d: ParameterDefinition) => boolean }[] = [
  { id: 'triage', title: 'Investigação', subtitle: 'Quem vai para Investigar, Observar ou Pode esperar.', icon: 'alert', match: (d) => d.group === 'triage' },
  { id: 'value', title: 'Valor em R$', subtitle: 'Mudam só os valores em reais. A ordem da fila continua a mesma.', icon: 'trend', match: (d) => d.group === 'value' },
  { id: 'calculation', title: 'Cálculo', subtitle: 'Poços parecidos, curva de declínio, operação e água. Raramente precisam mudar.', icon: 'sliders', match: (d) => d.group === 'advanced' && d.section !== 'display' },
  { id: 'idle', title: 'Poços parados', subtitle: 'Quem conta como parado, quem é vizinho e o desconto sem histórico. Não mudam a fila.', icon: 'power', match: (d) => d.group === 'idle' },
  { id: 'display', title: 'Destaques', subtitle: 'Cores e limites dos destaques. Não mudam a fila.', icon: 'eye', match: (d) => d.group === 'advanced' && d.section === 'display' },
]

/** Texto digitado → valor. Aceita vírgula ou ponto como separador decimal. */
const parse = (def: ParameterDefinition, raw: string): number | string => (def.type === 'text' ? raw.trim() : Number(raw.trim().replace(',', '.')))
const show = (v: number | string) => (typeof v === 'number' ? String(v).replace('.', ',') : v)

function validate(def: ParameterDefinition, raw: string): string | null {
  if (def.type === 'text') return raw.trim().length > def.maxLength ? `No máximo ${def.maxLength} caracteres.` : null
  if (!raw.trim()) return 'Informe um valor.'
  const n = parse(def, raw) as number
  if (!Number.isFinite(n)) return 'Use só números (ex.: 3,5).'
  if (n < def.min || n > def.max) return `Entre ${show(def.min)} e ${show(def.max)}.`
  if (def.integer && !Number.isInteger(n)) return 'Use um número inteiro.'
  return null
}

/** Regras entre parâmetros (as mesmas do servidor), para avisar antes de salvar. */
function crossErrors(v: ParameterValues): Partial<Record<ParameterKey, string>> {
  const e: Partial<Record<ParameterKey, string>> = {}
  if (v.observeDrop >= v.investigateDrop) e.observeDrop = 'Precisa ser menor que a queda para investigar.'
  if (v.curveMinMonths > v.trendWindow) e.curveMinMonths = 'Não pode passar da janela da curva de declínio.'
  if (v.newMonths > v.youngMonths) e.newMonths = 'Não pode passar da idade do poço jovem.'
  if (v.uptimeInvestigate >= v.uptimeTarget) e.uptimeInvestigate = 'Precisa ser menor que a meta de operação sem poços parecidos (Avançado).'
  return e
}

function ParamField({ def, raw, saved, error, onChange, onDefault }: {
  def: ParameterDefinition
  raw: string
  saved: number | string
  error?: string | null
  onChange: (raw: string) => void
  onDefault: () => void
}) {
  const id = useId()
  const value = parse(def, raw)
  const changed = !error && value !== saved
  const isDefault = value === def.default
  return (
    <Row $changed={changed} data-row>
      <div>
        <label className="name" htmlFor={id}>
          {def.label}
          {changed && <em>alterado</em>}
        </label>
        <p className="desc">{def.description}</p>
      </div>
      <div className="control">
        <ControlWrap $icon={false} $invalid={!!error} $trailing={def.type === 'number'}>
          <input
            id={id}
            type="text"
            inputMode={def.type === 'number' ? 'decimal' : 'text'}
            value={raw}
            maxLength={def.type === 'text' ? def.maxLength : 12}
            aria-invalid={!!error || undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {def.type === 'number' && <span className="trail">{UNIT_SUFFIX[def.unit]}</span>}
        </ControlWrap>
        {error && <span className="error">{error}</span>}
        <span className="meta">
          <span>Padrão: {formatParam(def.unit, def.default)}</span>
          {!isDefault && <button type="button" onClick={onDefault}>usar padrão</button>}
        </span>
      </div>
    </Row>
  )
}

function Delta({ now, next, money = false }: { now: number; next: number; money?: boolean }) {
  const d = next - now
  if (!d) return <span className="same">=</span>
  const text = money ? moneyShort(Math.abs(d)) : fmt(Math.abs(d))
  return <span className={d > 0 ? 'up' : 'down'}>{d > 0 ? '+' : '−'}{text}</span>
}

function ImpactTable({ current, preview }: { current: QueueImpact; preview: QueueImpact }) {
  const rows: AlertState[] = ['Investigar', 'Observar', 'Pode esperar', 'Sem referência']
  return (
    <Impact>
      <thead>
        <tr><th>Situação</th><th>Agora</th><th>Depois</th><th /></tr>
      </thead>
      <tbody>
        {rows.map((s) => (
          <tr key={s}>
            <td><Badge status={s} /></td>
            <td>{fmt(current.byAlert[s])}</td>
            <td><b>{fmt(preview.byAlert[s])}</b></td>
            <td><Delta now={current.byAlert[s]} next={preview.byAlert[s]} /></td>
          </tr>
        ))}
        <tr>
          <td>R$ em risco</td>
          <td>{moneyShort(current.loss)}</td>
          <td><b>{moneyShort(preview.loss)}</b></td>
          <td><Delta now={current.loss} next={preview.loss} money /></td>
        </tr>
        <tr>
          <td>Em Investigar</td>
          <td>{moneyShort(current.investigateLoss)}</td>
          <td><b>{moneyShort(preview.investigateLoss)}</b></td>
          <td><Delta now={current.investigateLoss} next={preview.investigateLoss} money /></td>
        </tr>
      </tbody>
    </Impact>
  )
}

function ParametersForm({ state }: { state: ParametersState }) {
  const { settings, period, saveParameters } = useRuma()
  const toast = useToast()
  const [edits, setEdits] = useState<Edits>({})
  const [section, setSection] = useState<SectionId>('triage')
  const rows = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const [serverErrors, setServerErrors] = useState<Partial<Record<ParameterKey, string>>>({})

  const defs = state.definitions
  const raw = (key: ParameterKey) => edits[key] ?? show(state.values[key])

  // Valores do formulário, erros de cada campo e o que mudou em relação ao salvo.
  const { values, errors, changes } = useMemo(() => {
    const values = { ...state.values } as Record<ParameterKey, number | string>
    const errors: Partial<Record<ParameterKey, string>> = {}
    for (const def of defs) {
      const text = edits[def.key] ?? show(state.values[def.key])
      const err = validate(def, text)
      if (err) errors[def.key] = err
      else values[def.key] = parse(def, text)
    }
    const typed = values as unknown as ParameterValues
    if (!Object.keys(errors).length) Object.assign(errors, crossErrors(typed))
    const changes: Partial<ParameterValues> = {}
    for (const def of defs) if (values[def.key] !== state.values[def.key]) (changes as Record<string, unknown>)[def.key] = values[def.key]
    return { values: typed, errors, changes }
  }, [defs, edits, state.values])

  const changedKeys = Object.keys(changes) as ParameterKey[]
  const invalid = Object.keys(errors).length > 0
  const affectsQueue = changedKeys.some((k) => {
    const def = defs.find((d) => d.key === k)
    return k !== 'barrelPriceNote' && def?.section !== 'display' && def?.group !== 'idle'
  })
  const debounced = useDebounced(JSON.stringify(changes), 400)
  const simulation = useApiData(
    settings.operator && affectsQueue && !invalid ? (signal) => simulateParameters(settings, JSON.parse(debounced) as Partial<ParameterValues>, signal) : null,
    [settings.operator, settings.field, debounced, affectsQueue, invalid],
  )

  const set = (key: ParameterKey, text: string) => {
    setEdits((e) => ({ ...e, [key]: text }))
    setServerErrors((e) => ({ ...e, [key]: undefined }))
  }
  const restoreDefaults = () => setEdits(Object.fromEntries(defs.map((d) => [d.key, show(d.default)])) as Edits)

  const save = async () => {
    if (invalid || !changedKeys.length) return
    setSaving(true)
    const ok = await saveParameters(changes)
    setSaving(false)
    if (ok) {
      setEdits({})
      setServerErrors({})
      toast.success('Parâmetros salvos', `${changedKeys.length} ${changedKeys.length === 1 ? 'parâmetro alterado' : 'parâmetros alterados'}. A fila foi recalculada para toda a equipe.`)
    }
  }

  const field = (def: ParameterDefinition) => (
    <ParamField
      key={def.key}
      def={def}
      raw={raw(def.key)}
      saved={state.values[def.key]}
      error={errors[def.key] ?? serverErrors[def.key]}
      onChange={(text) => set(def.key, text)}
      onDefault={() => set(def.key, show(def.default))}
    />
  )
  const customizedCount = state.customized.length
  const active = SECTIONS.find((x) => x.id === section)!

  // Troca de seção: as linhas entram com um fade curto e a lista volta ao topo.
  useGSAP(
    () => {
      rows.current?.scrollTo({ top: 0 })
      if (prefersReducedMotion() || !rows.current) return
      const items = rows.current.querySelectorAll('[data-row]')
      if (items.length) gsap.fromTo(items, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out', stagger: 0.03, overwrite: true, clearProps: 'transform' })
    },
    { dependencies: [section] },
  )

  return (
    <MainScreenTemplate
      fit
      title="Parâmetros da fila"
      subtitle={
        customizedCount
          ? `${customizedCount} ${customizedCount === 1 ? 'parâmetro diferente' : 'parâmetros diferentes'} do padrão · última alteração em ${new Date(state.updatedAt!).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
          : 'Todos os parâmetros estão no padrão.'
      }
      actions={
        <>
          <ActionButton variant="ghost" icon="undo" onClick={restoreDefaults}>Restaurar padrões</ActionButton>
          {changedKeys.length > 0 && <ActionButton icon="close" onClick={() => { setEdits({}); setServerErrors({}) }}>Descartar</ActionButton>}
          <ActionButton variant="primary" icon="check" disabled={saving || invalid || !changedKeys.length} onClick={save}>
            {saving ? 'Salvando…' : changedKeys.length ? `Salvar ${changedKeys.length} ${changedKeys.length === 1 ? 'alteração' : 'alterações'}` : 'Salvar'}
          </ActionButton>
        </>
      }
    >
      <Split $cols="196px minmax(0, 1fr) minmax(340px, 380px)">
        <Nav aria-label="Seções dos parâmetros" data-reveal>
            {SECTIONS.map((x) => {
              const n = changedKeys.filter((k) => x.match(defs.find((d) => d.key === k)!)).length
              return (
                <button key={x.id} type="button" aria-current={section === x.id} onClick={() => setSection(x.id)}>
                  <Icon name={x.icon} size={17} className="" />
                  <span>{x.title}</span>
                  {n > 0 && <span className="count" title={`${n} não salvo(s)`}>{n}</span>}
                </button>
              )
            })}
          </Nav>

        <Card fill padding="none" title={active.title} subtitle={active.subtitle}>
          <Rows ref={rows}>{defs.filter(active.match).map(field)}</Rows>
        </Card>

        <ScrollColumn>
          <Card title="Impacto na fila" subtitle={settings.operator ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''}${period ? ' · ' + monthLabel(period) : ''}` : undefined}>
            {!settings.operator ? (
              <Note>Importe dados em Dados e fontes para ver o impacto das alterações na fila.</Note>
            ) : !changedKeys.length ? (
              <Note>Altere um valor para ver, antes de salvar, quantos poços mudam de situação e quanto muda o R$ em risco.</Note>
            ) : invalid ? (
              <Note>Corrija os campos marcados para ver o impacto.</Note>
            ) : !affectsQueue ? (
              <Note>As alterações só mudam textos e destaques das telas. A fila continua igual.</Note>
            ) : simulation.data ? (
              <div style={{ opacity: simulation.loading ? 0.55 : 1, transition: 'opacity 0.2s' }}>
                <ImpactTable current={simulation.data.current} preview={simulation.data.preview} />
              </div>
            ) : simulation.error ? (
              <CardMessage icon="alert">{simulation.error}</CardMessage>
            ) : (
              <Note>Calculando…</Note>
            )}
          </Card>

          {changedKeys.length > 0 && (
            <Card title="Alterações não salvas">
              <Changes>
                {changedKeys.map((k) => {
                  const def = defs.find((d) => d.key === k)!
                  return (
                    <li key={k}>
                      <span>{def.label}</span>
                      <b>{formatParam(def.unit, state.values[k])} → {formatParam(def.unit, values[k])}</b>
                    </li>
                  )
                })}
              </Changes>
              <Note style={{ marginTop: 12 }}>Ao salvar, a mudança vale na hora para toda a equipe: a fila, as perdas e os relatórios são recalculados.</Note>
            </Card>
          )}
        </ScrollColumn>
      </Split>
    </MainScreenTemplate>
  )
}

export function ParametersPage() {
  const { parameters, status, error, reload } = useRuma()
  if (!parameters)
    return (
      <MainScreenTemplate title="Parâmetros da fila" status={status === 'error' ? 'error' : 'loading'} error={error} onRefresh={reload}>
        <LoadingState />
      </MainScreenTemplate>
    )
  return <ParametersForm state={parameters} />
}
