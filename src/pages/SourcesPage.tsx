import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { Card } from '../components/cards'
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
  const { base, status, importFiles, reload, loadedAt, operators, fields, settings, updateSettings, deletePeriod, clearAll } = useRuma()
  const toast = useToast()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Picked[]>([])
  const [busy, setBusy] = useState(false)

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

  const submit = async () => {
    const ready = picked.filter((p) => p.parsed)
    if (!ready.length) return toast.warning('Nenhum arquivo para importar', 'Anexe uma ou mais exportações de Produção por Poço da ANP.')
    setBusy(true)
    const next = await importFiles(ready.map((p) => ({ name: p.file.name, parsed: p.parsed! })))
    setBusy(false)
    if (!next) return
    setPicked([])
    const months = [...new Set(ready.flatMap((p) => p.parsed!.periods))].sort().map(monthShort).join(', ')
    toast.success('Base importada', `${months} · ${fmt(next.wells.length)} poços. A fila foi recalculada.`)
    if (next.periods.length === 1) toast.info('Importe os meses anteriores', 'Com dois meses ou mais, o Ruma compara cada poço com o esperado e com a variação dos vizinhos.')
    navigate('/fila')
  }

  const latest = base?.periods.at(-1)

  return (
    <MainScreenTemplate
      icon="data"
      eyebrow="Análise"
      title="Dados e fontes"
      subtitle="Importe a Produção por Poço da ANP e escolha de qual operadora é a fila."
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status === 'loading' ? 'loading' : 'ready'}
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
              <span>{picked.length ? `${picked.length} ${picked.length === 1 ? 'arquivo pronto' : 'arquivos prontos'}` : 'Meses repetidos substituem os já importados.'}</span>
              <ActionButton variant="primary" icon="upload" disabled={busy || !picked.length} onClick={submit}>{busy ? 'Importando…' : 'Importar base'}</ActionButton>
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
          <Card title="Sua operadora" subtitle="A fila mostra os poços dela; as outras viram vizinhos de comparação." icon="operator" reveal={false}>
            {base ? (
              <Fields>
                <SelectField
                  label="Operadora"
                  icon="operator"
                  value={settings.operator}
                  onChange={async (e) => {
                    await updateSettings({ operator: e.target.value, field: '' })
                    toast.success('Operadora alterada', `A fila agora mostra os poços de ${e.target.value}.`)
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
                <li><span>Importe pelo menos um mês para escolher a operadora.</span></li>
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

      {base && (
        <div data-reveal>
          <Card
            title="Meses importados"
            subtitle={`${base.periods.length} ${base.periods.length === 1 ? 'mês' : 'meses'} · ${fmt(base.wells.length)} poços · dados da ANP atualizados em ${base.updatedAt || '—'}`}
            icon="calendar"
            reveal={false}
            actions={
              <ActionButton variant="ghost" icon="trash" onClick={async () => { await clearAll(); toast.info('Base apagada', 'Todos os meses e decisões foram removidos deste navegador.') }}>
                Apagar tudo
              </ActionButton>
            }
          >
            <Months>
              {base.periods.map((p) => {
                const file = base.files.find((f) => f.period === p)
                return (
                  <li key={p} className={p === latest ? 'latest' : undefined}>
                    <strong>{monthTitle(p)}</strong>
                    <small>{fmt(base.wells.filter((w) => w.months[p]).length)} poços</small>
                    <small title={file?.name}>{file?.name ?? '—'}</small>
                    {p === latest && <span className="tag">Mês da fila</span>}
                    <button type="button" aria-label={'Remover ' + monthLabel(p)} onClick={async () => { await deletePeriod(p); toast.info('Mês removido', monthLabel(p)) }}>
                      <Icon name="trash" size={15} className="" />
                    </button>
                  </li>
                )
              })}
            </Months>
          </Card>
        </div>
      )}
    </MainScreenTemplate>
  )
}
