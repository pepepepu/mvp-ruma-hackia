import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { errorMessage } from '../api/client'
import { deletePeriod, getPeriods, uploadImport } from '../api/ruma'
import type { ImportResult } from '../api/types'
import { useApiData } from '../api/useApiData'
import { FileDropzone, SelectField } from '../components/forms'
import { Icon } from '../components/Icon'
import { Bento, PageTemplate, Stack } from '../components/screen'
import { useToast } from '../components/toast'
import { Button, Card, CardMessage } from '../components/ui'
import { ANP_CDP_URL, decodeFile, parseAnpCSV, type ParsedFile } from '../domain/anp'
import { fileSize, fmt, monthLabel, monthShort, monthTitle } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { MOBILE, t } from '../theme/tokens'

type Picked = { file: File; parsed?: ParsedFile; error?: string }

const Fields = styled.div`
  display: grid;
  gap: 14px;
`
const Months = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: 10px;
  li { position: relative; padding: 14px 14px 14px 16px; border-radius: ${t.radius.inner}; background: ${t.c.sunken}; }
  li.latest { background: ${t.c.ink}; color: ${t.c.onInk}; }
  strong { display: block; padding-right: 30px; font-size: 15px; font-weight: 600; letter-spacing: -0.02em; }
  small { display: block; margin-top: 3px; font-size: 11.5px; color: ${t.c.muted}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  li.latest small { color: color-mix(in srgb, ${t.c.onInk} 62%, transparent); }
  .tag { display: inline-flex; align-items: center; gap: 6px; margin-top: 10px; font-size: 11px; font-weight: 600; }
  .tag::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: ${t.c.accent}; }
  button { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border-radius: ${t.radius.pill}; border: 0; background: transparent; color: inherit; opacity: 0.5; transition: opacity 0.2s, background 0.2s; }
  button:hover { opacity: 1; background: color-mix(in srgb, currentColor 10%, transparent); }
  button:disabled { opacity: 0.25; }
`
const Steps = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: step;
  display: grid;
  gap: 14px;
  li { counter-increment: step; display: grid; grid-template-columns: 30px 1fr; gap: 12px; align-items: start; font-size: 13.5px; line-height: 1.5; color: ${t.c.muted}; }
  li::before { content: counter(step); display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50%; background: ${t.c.sunken}; color: ${t.c.text}; font-weight: 600; font-size: 12.5px; }
  li span { padding-top: 5px; }
  b { color: ${t.c.text}; font-weight: 600; }
`
const Submit = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  width: 100%;
  span { font-size: 12.5px; color: ${t.c.muted}; }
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
    <PageTemplate
      eyebrow="Configuração"
      title="Dados e fontes"
      subtitle="Envie a Produção por Poço da ANP ao servidor da Ruma e escolha de qual operadora é a fila."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      actions={<Button icon="external" onClick={() => window.open(ANP_CDP_URL, '_blank', 'noopener')}>Abrir consulta da ANP</Button>}
    >
      <Bento $cols="minmax(0, 1.5fr) minmax(320px, 1fr)">
        <Stack>
        <Card
          icon="upload"
          title="Importar exportação da ANP"
          info="Um arquivo por mês, do jeito que sai do botão “Exportar p/ csv”. Pode anexar vários de uma vez."
          footer={
            <Submit>
              <span>{picked.length ? `${picked.length} ${picked.length === 1 ? 'arquivo pronto' : 'arquivos prontos'}` : 'Meses repetidos substituem os que já estão no servidor.'}</span>
              <Button variant="solid" icon="upload" disabled={busy || !picked.length} onClick={submit}>{busy ? 'Enviando…' : 'Enviar ao servidor'}</Button>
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
        <Card
          title="Meses no servidor"
          subtitle={
            months.length
              ? `${months.length} ${months.length === 1 ? 'mês' : 'meses'} · ANP atualizada em ${months.at(-1)?.anpUpdatedAt ?? '—'}`
              : 'Nenhum mês no servidor ainda.'
          }
          info="Os meses ficam no servidor e valem para toda a equipe."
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
                    <Icon name="trash" size={15} />
                  </button>
                </li>
              ))}
            </Months>
          )}
        </Card>
        </Stack>
        <Stack>
          <Card icon="operator" title="Sua operadora" info="A fila mostra os poços dela; as outras viram poços parecidos de comparação. A escolha fica salva neste navegador.">
            {hasData ? (
              <Fields>
                <SelectField
                  label="Operadora"
                  icon="operator"
                  value={settings.operator}
                  onChange={async (operator) => {
                    await updateSettings({ operator, field: '' })
                    toast.success('Operadora alterada', `A fila agora mostra os poços de ${operator}.`)
                  }}
                  options={operators.map((o) => ({ value: o.name, label: `${o.name} (${fmt(o.wells)} poços)` }))}
                />
                <SelectField
                  label="Campo"
                  icon="pin"
                  value={settings.field}
                  onChange={(field) => updateSettings({ field })}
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
          <Card tone="sunken" title="Como baixar da ANP">
            <Steps>
              <li><span>Abra a <b>Consulta Produção por Poço</b> no painel de dados da ANP.</span></li>
              <li><span>Filtre o <b>ambiente Terra</b> e o <b>período</b> desejado.</span></li>
              <li><span>Resolva a verificação e clique em <b>Exportar p/ csv</b>.</span></li>
              <li><span>Repita para os meses anteriores. A ANP publica com cerca de <b>2 meses de atraso</b>.</span></li>
            </Steps>
          </Card>
        </Stack>
      </Bento>

    </PageTemplate>
  )
}
