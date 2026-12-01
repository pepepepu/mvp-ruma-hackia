import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { errorMessage } from '../api/client'
import { deletePeriod, getPeriods, uploadImport } from '../api/ruma'
import type { ImportResult } from '../api/types'
import { useApiData } from '../api/useApiData'
import { Card, CardMessage } from '../components/cards'
import { FileDropzone, SelectField } from '../components/forms'
import { Icon } from '../components/Icon'
import { ActionButton, MainScreenTemplate } from '../components/screen'
import { useToast } from '../components/toast'
import { ANP_CDP_URL, decodeFile, parseAnpCSV, type ParsedFile } from '../domain/anp'
import { fileSize, fmt, monthLabel, monthShort, monthTitle } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { MOBILE, theme as t } from '../theme/tokens'

type Picked = { file: File; parsed?: ParsedFile; error?: string }

const Grid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  gap: 16px;
  align-items: start;
  @media (max-width: 1000px) { grid-template-columns: 1fr; }
`
const Side = styled.div`
  display: grid;
  gap: 16px;
  min-width: 0;
`
const Fields = styled.div`
  display: grid;
  gap: 14px;
`
const Months = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
  li { position: relative; padding: 12px 12px 12px 14px; border-radius: 12px; border: 1px solid ${t.color.borderSoft}; background: ${t.color.surfaceAlt}; }
  li.latest { border-color: color-mix(in srgb, ${t.color.primary} 50%, transparent); background: ${t.color.primarySoft}; }
  strong { display: block; padding-right: 26px; font-size: 15px; color: ${t.color.text}; }
  small { display: block; margin-top: 2px; font-size: 11.5px; color: ${t.color.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tag { display: inline-block; margin-top: 6px; padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 700; background: ${t.color.primary}; color: #fff; }
  button { position: absolute; top: 8px; right: 8px; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border-radius: 8px; border: 0; background: transparent; color: ${t.color.subtle}; }
  button:hover { color: ${t.color.danger}; background: ${t.color.dangerSoft}; }
  button:disabled { opacity: 0.4; }
`
const Steps = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
  display: grid;
  gap: 10px;
  li { counter-increment: step; display: grid; grid-template-columns: 26px 1fr; gap: 10px; font-size: 13px; line-height: 1.45; color: ${t.color.muted}; }
  li::before { content: counter(step); display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; background: ${t.color.primarySoft}; color: ${t.color.primaryText}; font-weight: 700; font-size: 12px; }
  b { color: ${t.color.text}; }
`
const Submit = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  width: 100%;
  span { font-size: 12.5px; }
  ${MOBILE} { button { width: 100%; } }
`
const describeParsed = (p: ParsedFile) =>
  `${p.periods.map(monthShort).join(', ')} · ${fmt(p.wells.length)} poços · ${fmt(p.operators.length)} operadoras · ${fmt(p.basins.length)} bacias`

export function SourcesPage() {
  const { hasData, status, error, reload, loadedAt, operators, fields, settings, updateSettings, version } = useRuma()
  const toast = useToast()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Picked[]>([])
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState('')
  const periods = useApiData((signal) => getPeriods(signal), [version])
  const months = periods.data?.data ?? []
  const latest = months.at(-1)?.period

  /** Lê o CSV no navegador só para conferir o formato e mostrar a prévia; quem grava é o servidor. */
  const add = async (files: File[]) => {
    const fresh = files.filter((f) => !picked.some((p) => p.file.name === f.name && p.file.size === f.size))
    const results = await Promise.all(
      fresh.map(async (file): Promise<Picked> => {
        try {
          return { file, parsed: parseAnpCSV(decodeFile(await file.arrayBuffer())) }
        } catch (err) {
          return { file, error: err instanceof Error ? err.message : String(err) }
        }
      }),
    )
    for (const r of results) if (r.error) toast.error(`Não foi possível ler ${r.file.name}`, r.error)
    setPicked((list) => [...list, ...results.filter((r) => r.parsed)])
  }

  /** Envia os arquivos um a um (POST /api/v1/imports), na ordem dos meses, e recalcula a fila. */
  const submit = async () => {
    const ready = picked.filter((p) => p.parsed).sort((a, b) => (a.parsed!.periods[0] ?? '').localeCompare(b.parsed!.periods[0] ?? ''))
    if (!ready.length) return toast.warning('Nenhum arquivo para importar', 'Anexe uma ou mais exportações de Produção por Poço da ANP.')
    setBusy(true)
    const results: ImportResult[] = []
    for (const p of ready) {
      try {
        results.push(await uploadImport(p.file.name, await p.file.arrayBuffer()))
      } catch (err) {
        toast.error(`Não foi possível importar ${p.file.name}`, errorMessage(err))
      }
    }
    setBusy(false)
    setPicked((list) => list.filter((p) => !results.some((r) => r.file === p.file.name)))

    const imported = results.filter((r) => r.status === 'imported')
    const skipped = results.filter((r) => r.status === 'skipped')
    if (skipped.length) toast.info(`${skipped.length} ${skipped.length === 1 ? 'arquivo já estava' : 'arquivos já estavam'} no servidor`, skipped.map((r) => r.file).join(', '))
    if (!imported.length) return
    await reload()
    const monthsSent = [...new Set(imported.flatMap((r) => r.periods))].sort().map(monthShort).join(', ')
    const replaced = imported.flatMap((r) => r.replacedPeriods)
    toast.success('Dados importados', `${monthsSent}${replaced.length ? ` (substituiu ${replaced.map(monthShort).join(', ')})` : ''}. A fila foi recalculada.`)
    navigate('/fila')
  }

  const remove = async (period: string) => {
    setRemoving(period)
    try {
      await deletePeriod(period)
      await reload()
      toast.info('Mês removido do servidor', monthLabel(period))
    } catch (err) {
      toast.error('Não foi possível remover o mês', errorMessage(err))
    } finally {
      setRemoving('')
    }
  }

  return (
    <MainScreenTemplate
      icon="data"
      eyebrow="Análise"
      title="Dados e fontes"
      subtitle="Envie a Produção por Poço da ANP ao servidor do Ruma e escolha de qual operadora é a fila."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      actions={<ActionButton icon="external" onClick={() => window.open(ANP_CDP_URL, '_blank', 'noopener')}>Abrir consulta da ANP</ActionButton>}
    >
      <Grid data-reveal>
        <Card
          title="Importar exportação da ANP"
          subtitle="Um arquivo por mês, do jeito que sai do botão “Exportar p/ csv”. Pode anexar vários de uma vez."
          icon="upload"
          reveal={false}
          footer={
            <Submit>
              <span>{picked.length ? `${picked.length} ${picked.length === 1 ? 'arquivo pronto' : 'arquivos prontos'}` : 'Meses repetidos substituem os que já estão no servidor.'}</span>
              <ActionButton variant="primary" icon="upload" disabled={busy || !picked.length} onClick={submit}>{busy ? 'Enviando…' : 'Enviar ao servidor'}</ActionButton>
            </Submit>
          }
        >
          <FileDropzone
            files={picked.map((p) => p.file)}
            onAdd={add}
            onRemove={(f) => setPicked((list) => list.filter((p) => p.file !== f))}
            title="Arraste os CSVs da ANP para cá"
            hint="Produção por Poço · ambiente Terra · separado por ponto e vírgula"
            describe={(f) => {
              const p = picked.find((x) => x.file === f)
              return p?.parsed ? `${fileSize(f.size)} · ${describeParsed(p.parsed)}` : fileSize(f.size)
            }}
          />
        </Card>
        <Side>
          <Card title="Sua operadora" subtitle="A fila mostra os poços dela; as outras viram poços parecidos de comparação. A escolha fica salva neste navegador." icon="operator" reveal={false}>
            {hasData ? (
              <Fields>
                <SelectField
                  label="Operadora"
                  icon="operator"
                  value={settings.operator}
                  onChange={async (e) => {
                    const operator = e.target.value
                    await updateSettings({ operator, field: '' })
                    toast.success('Operadora alterada', `A fila agora mostra os poços de ${operator}.`)
                  }}
                  options={operators.map((o) => ({ value: o.name, label: `${o.name} (${fmt(o.wells)} poços)` }))}
                />
                <SelectField
                  label="Campo"
                  icon="pin"
                  value={settings.field}
                  onChange={(e) => updateSettings({ field: e.target.value })}
                  options={[{ value: '', label: `Todos os ${fields.length} campos` }, ...fields.map((f) => ({ value: f, label: f }))]}
                  hint="Opcional: restrinja a fila a um único campo."
                />
              </Fields>
            ) : (
              <Steps>
                <li><span>Envie pelo menos um mês para escolher a operadora.</span></li>
              </Steps>
            )}
          </Card>
          <Card title="Como baixar da ANP" icon="info" reveal={false}>
            <Steps>
              <li><span>Abra a <b>Consulta Produção por Poço</b> no painel de dados da ANP.</span></li>
              <li><span>Filtre o <b>ambiente Terra</b> e o <b>período</b> desejado.</span></li>
              <li><span>Resolva a verificação e clique em <b>Exportar p/ csv</b>.</span></li>
              <li><span>Repita para os meses anteriores. A ANP publica com cerca de <b>2 meses de atraso</b>.</span></li>
            </Steps>
          </Card>
        </Side>
      </Grid>

      <div data-reveal>
        <Card
          title="Meses no servidor"
          subtitle={
            months.length
              ? `${months.length} ${months.length === 1 ? 'mês' : 'meses'} · dados da ANP atualizados em ${months.at(-1)?.anpUpdatedAt ?? '—'} · compartilhados com toda a equipe`
              : 'Nenhum mês no servidor ainda.'
          }
          icon="calendar"
          reveal={false}
        >
          {periods.error && !months.length ? (
            <CardMessage>{periods.error}</CardMessage>
          ) : (
            <Months>
              {months.map((m) => (
                <li key={m.period} className={m.period === latest ? 'latest' : undefined}>
                  <strong>{monthTitle(m.period)}</strong>
                  <small>{fmt(m.producingWells)} de {fmt(m.wells)} poços produzindo</small>
                  <small title={m.sourceFile}>{m.sourceFile}</small>
                  {m.period === latest && <span className="tag">Mês da fila</span>}
                  <button type="button" aria-label={'Remover ' + monthLabel(m.period)} disabled={!!removing} onClick={() => remove(m.period)}>
                    <Icon name="trash" size={15} className="" />
                  </button>
                </li>
              ))}
            </Months>
          )}
        </Card>
      </div>
    </MainScreenTemplate>
  )
}
