import { useId, useMemo, useRef, useState } from 'react'
import styled from 'styled-components'
import { simulateParameters } from '../api/ruma'
import type { ParameterDefinition, ParameterKey, ParametersState, ParameterValues, QueueImpact } from '../api/types'
import { useApiData, useDebounced } from '../api/useApiData'
import { ControlWrap } from '../components/forms/Field.styles'
import type { IconName } from '../components/Icon'
import { Bento, LoadingState, PageTemplate, Stack } from '../components/screen'
import { Button, Card, CardMessage, Segmented, StatusTag, Tag } from '../components/ui'
import { gsap, prefersReducedMotion, useGSAP } from '../motion'
import { useToast } from '../components/toast'
import { fmt, monthLabel, moneyShort } from '../domain/format'
import { formatParam, UNIT_SUFFIX } from '../domain/parameters'
import type { AlertState } from '../domain/types'
import { useRuma } from '../state/useRuma'
import { MOBILE, numeric, t } from '../theme/tokens'

type Edits = Partial<Record<ParameterKey, string>>

/** Lista de preferências. */
const Rows = styled.div`
  padding: 0 var(--pad) 8px;
`
/** Uma preferência: nome e explicação à esquerda, campo e padrão à direita. */
const Row = styled.div<{ $changed: boolean }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) 200px;
  gap: 10px 28px;
  align-items: start;
  padding: 20px 0;
  & + & { border-top: 1px solid ${t.c.lineSoft}; }
  .name { display: flex; align-items: center; gap: 8px; margin: 0; font-size: 14.5px; font-weight: 600; letter-spacing: -0.01em; color: ${t.c.text}; }
  .desc { margin: 5px 0 0; font-size: 13px; line-height: 1.5; color: ${t.c.muted}; }
  .control { display: grid; gap: 7px; }
  .control .trail { font-size: 12.5px; font-weight: 600; }
  .control input { ${numeric} }
  ${(p) => p.$changed && `.control input { box-shadow: inset 0 0 0 1.5px ${t.c.ink}; }`}
  .meta { display: flex; justify-content: space-between; gap: 8px; padding: 0 6px; font-size: 11.5px; color: ${t.c.subtle}; }
  .meta button { padding: 0; border: 0; background: none; color: ${t.c.text}; font: inherit; font-weight: 600; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
  .error { padding: 0 6px; font-size: 12px; font-weight: 600; color: ${t.c.danger}; }
  ${MOBILE} { grid-template-columns: 1fr; }
`
const Impact = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  th { text-align: right; font-size: 12px; font-weight: 500; color: ${t.c.muted}; padding: 0 0 10px 10px; white-space: nowrap; }
  th:first-child { text-align: left; padding-left: 0; }
  td { padding: 11px 0 11px 10px; border-top: 1px solid ${t.c.lineSoft}; text-align: right; ${numeric} }
  td:first-child { text-align: left; padding-left: 0; }
  td b { font-weight: 600; }
  .up { color: ${t.c.accentText}; font-weight: 600; }
  .down { color: ${t.c.text}; font-weight: 600; }
  .same { color: ${t.c.subtle}; }
`
const Changes = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  gap: 10px;
  font-size: 13px;
  li { display: flex; justify-content: space-between; gap: 10px; color: ${t.c.muted}; }
  li b { color: ${t.c.text}; font-weight: 600; white-space: nowrap; ${numeric} }
`
const Sections = styled.div`
  position: sticky;
  top: 96px;
  align-self: start;
  @media (max-width: 1080px) { position: static; > div { flex-direction: row; overflow-x: auto; border-radius: ${t.radius.pill}; } }
`
const Note = styled.p`
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: ${t.c.muted};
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
          {changed && <Tag tone="ink">alterado</Tag>}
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
            <td><StatusTag status={s} /></td>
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
      if (prefersReducedMotion() || !rows.current) return
      const items = rows.current.querySelectorAll('[data-row]')
      if (items.length) gsap.fromTo(items, { autoAlpha: 0, y: 8 }, { autoAlpha: 1, y: 0, duration: 0.3, ease: 'power2.out', stagger: 0.03, overwrite: true, clearProps: 'transform' })
    },
    { dependencies: [section] },
  )

  return (
    <PageTemplate
      eyebrow="Configuração"
      title="Parâmetros da fila"
      subtitle={
        customizedCount
          ? `${customizedCount} ${customizedCount === 1 ? 'parâmetro diferente' : 'parâmetros diferentes'} do padrão · última alteração em ${new Date(state.updatedAt!).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
          : 'Todos os parâmetros estão no padrão.'
      }
      actions={
        <>
          <Button variant="ghost" icon="undo" onClick={restoreDefaults}>Restaurar padrões</Button>
          {changedKeys.length > 0 && <Button icon="close" onClick={() => { setEdits({}); setServerErrors({}) }}>Descartar</Button>}
          <Button variant="solid" icon="check" disabled={saving || invalid || !changedKeys.length} onClick={save}>
            {saving ? 'Salvando…' : changedKeys.length ? `Salvar ${changedKeys.length} ${changedKeys.length === 1 ? 'alteração' : 'alterações'}` : 'Salvar'}
          </Button>
        </>
      }
    >
      <Bento $cols="210px minmax(0, 1fr) minmax(340px, 380px)">
        <Sections data-reveal>
          <Segmented
            vertical
            aria-label="Seções dos parâmetros"
            value={section}
            onChange={setSection}
            items={SECTIONS.map((x) => ({
              value: x.id,
              label: x.title,
              icon: x.icon,
              count: changedKeys.filter((k) => x.match(defs.find((d) => d.key === k)!)).length,
            }))}
          />
        </Sections>

        <Card padding="none" maxBodyHeight={640} title={active.title} subtitle={active.subtitle} actions={<Tag tone="soft">{defs.filter(active.match).length} itens</Tag>}>
          <Rows ref={rows}>{defs.filter(active.match).map(field)}</Rows>
        </Card>

        <Stack>
          <Card icon="gauge" title="Impacto na fila" subtitle={settings.operator ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''}${period ? ' · ' + monthLabel(period) : ''}` : undefined}>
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
            <Card tone="sunken" title="Alterações não salvas">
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
        </Stack>
      </Bento>
    </PageTemplate>
  )
}

export function ParametersPage() {
  const { parameters, status, error, reload } = useRuma()
  if (!parameters)
    return (
      <PageTemplate title="Parâmetros da fila" status={status === 'error' ? 'error' : 'loading'} error={error} onRefresh={reload}>
        <LoadingState />
      </PageTemplate>
    )
  return <ParametersForm state={parameters} />
}
