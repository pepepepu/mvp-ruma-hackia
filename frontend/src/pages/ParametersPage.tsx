import { useId, useMemo, useState } from 'react'
import styled from 'styled-components'
import { simulateParameters } from '../api/ruma'
import type { ParameterDefinition, ParameterKey, ParametersState, ParameterValues, QueueImpact } from '../api/types'
import { useApiData, useDebounced } from '../api/useApiData'
import { Badge } from '../components/Badge'
import { Card, CardMessage } from '../components/cards'
import { ControlWrap, FieldRoot } from '../components/forms/Field.styles'
import { ActionButton, LoadingState, MainScreenTemplate } from '../components/screen'
import { useToast } from '../components/toast'
import { fmt, monthLabel, moneyShort } from '../domain/format'
import { formatParam, UNIT_SUFFIX } from '../domain/parameters'
import type { AlertState } from '../domain/types'
import { useRuma } from '../state/useRuma'
import { MOBILE, theme as t } from '../theme/tokens'

type Edits = Partial<Record<ParameterKey, string>>

const Layout = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(300px, 1fr);
  gap: 16px;
  align-items: start;
  @media (max-width: 1100px) { grid-template-columns: 1fr; }
`
const Column = styled.div`
  display: grid;
  gap: 16px;
  min-width: 0;
`
const Sticky = styled.div`
  position: sticky;
  top: 70px;
  display: grid;
  gap: 16px;
  @media (max-width: 1100px) { position: static; }
`
const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px 20px;
  ${MOBILE} { grid-template-columns: 1fr; }
  .full { grid-column: 1 / -1; }
`
const Subhead = styled.h3`
  margin: 22px 0 12px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.13em;
  text-transform: uppercase;
  color: ${t.color.muted};
  &:first-child { margin-top: 0; }
`
const FieldBox = styled(FieldRoot)<{ $changed: boolean }>`
  .label { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .label em { font-style: normal; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 999px; background: ${t.color.primarySoft}; color: ${t.color.primaryText}; }
  .trail { font-size: 12.5px; font-weight: 600; }
  input { font-variant-numeric: tabular-nums; }
  ${(p) => p.$changed && `input { border-color: ${t.color.primary}; }`}
  .meta { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: ${t.color.muted}; }
  .meta button { padding: 0; border: 0; background: none; color: ${t.color.primaryText}; font: inherit; font-weight: 600; cursor: pointer; text-decoration: underline; }
  .desc { font-size: 12.5px; line-height: 1.45; color: ${t.color.muted}; }
`
const Impact = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  th { text-align: right; font-size: 11px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.color.muted}; padding: 0 0 8px; }
  th:first-child { text-align: left; }
  td { padding: 9px 0; border-top: 1px solid ${t.color.borderSoft}; text-align: right; font-variant-numeric: tabular-nums; }
  td:first-child { text-align: left; }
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

const GROUPS: { group: ParameterDefinition['group']; title: string; subtitle: string; icon: 'alert' | 'trend' }[] = [
  { group: 'triage', title: 'Quem vai para a investigação', subtitle: 'Mudam a situação dos poços: quantos ficam em Investigar, Observar ou Pode esperar.', icon: 'alert' },
  { group: 'value', title: 'Valor do R$ em risco', subtitle: 'Mudam só os valores em reais. A ordem da fila e as situações continuam as mesmas.', icon: 'trend' },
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
    <FieldBox htmlFor={id} $changed={changed} className={def.type === 'text' ? 'full' : undefined}>
      <span className="label">
        {def.label}
        {changed && <em>alterado</em>}
      </span>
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
      {error ? <span className="error">{error}</span> : <span className="desc">{def.description}</span>}
      <span className="meta">
        <span>Padrão: {formatParam(def.unit, def.default)}</span>
        {!isDefault && (
          <button type="button" onClick={(e) => { e.preventDefault(); onDefault() }}>
            usar padrão
          </button>
        )}
      </span>
    </FieldBox>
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
        <tr><th>Situação</th><th>Agora</th><th>Com as alterações</th><th>Diferença</th></tr>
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
          <td>R$ em risco/mês</td>
          <td>{moneyShort(current.loss)}</td>
          <td><b>{moneyShort(preview.loss)}</b></td>
          <td><Delta now={current.loss} next={preview.loss} money /></td>
        </tr>
        <tr>
          <td>R$ em risco em Investigar</td>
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
  const [advanced, setAdvanced] = useState(false)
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
  const affectsQueue = changedKeys.some((k) => k !== 'barrelPriceNote' && defs.find((d) => d.key === k)?.section !== 'display')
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

  return (
    <MainScreenTemplate
      icon="sliders"
      eyebrow="Análise"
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
      <Layout data-reveal>
        <Column>
          {GROUPS.map((g) => (
            <Card key={g.group} title={g.title} subtitle={g.subtitle} icon={g.icon} reveal={false}>
              <Grid>{defs.filter((d) => d.group === g.group).map(field)}</Grid>
            </Card>
          ))}
          <Card
            title="Avançado"
            subtitle="Ajustes finos do cálculo e dos destaques das telas. Raramente precisam mudar."
            icon="sliders"
            reveal={false}
            actions={<ActionButton variant="ghost" icon={advanced ? 'prev' : 'next'} onClick={() => setAdvanced(!advanced)}>{advanced ? 'Esconder' : 'Mostrar'}</ActionButton>}
          >
            {advanced ? (
              <>
                <Subhead>Cálculo</Subhead>
                <Grid>{defs.filter((d) => d.section === 'calculation').map(field)}</Grid>
                <Subhead>Destaques nas telas</Subhead>
                <Grid>{defs.filter((d) => d.section === 'display').map(field)}</Grid>
              </>
            ) : (
              <Note>
                {defs.filter((d) => d.group === 'advanced' && changes[d.key as keyof ParameterValues] !== undefined).length
                  ? 'Há alterações não salvas nesta seção.'
                  : `${defs.filter((d) => d.group === 'advanced').length} parâmetros: poços parecidos, curva de declínio, meta de operação, água e cores das telas.`}
              </Note>
            )}
          </Card>
        </Column>

        <Sticky>
          <Card title="Impacto na fila" subtitle={settings.operator ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''}${period ? ' · ' + monthLabel(period) : ''}` : undefined} icon="layers" reveal={false}>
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
            <Card title="Alterações não salvas" icon="info" reveal={false}>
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
        </Sticky>
      </Layout>
    </MainScreenTemplate>
  )
}

export function ParametersPage() {
  const { parameters, status, error, reload } = useRuma()
  if (!parameters)
    return (
      <MainScreenTemplate icon="sliders" eyebrow="Análise" title="Parâmetros da fila" status={status === 'error' ? 'error' : 'loading'} error={error} onRefresh={reload}>
        <LoadingState />
      </MainScreenTemplate>
    )
  return <ParametersForm state={parameters} />
}
