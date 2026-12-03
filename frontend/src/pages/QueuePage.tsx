import styled from 'styled-components'
import { ExportButton } from '../components/ExportButton'
import { QueuePanel } from '../components/QueuePanel'
import { ReportButton } from '../components/ReportButton'
import { Bento, NoDataState, PageTemplate, Stack } from '../components/screen'
import { Card, Kpi, KpiColumn, KpiColumns, Tag } from '../components/ui'
import { StemChart, TickBar, tickShares } from '../components/viz'
import { WellDetail } from '../components/WellDetail'
import { bbl, fmt, money, monthLabel, moneyShort, share } from '../domain/format'
import { paramText } from '../domain/parameters'
import { useRuma } from '../state/useRuma'
import { MOBILE, t } from '../theme/tokens'

/** Card principal: número grande à esquerda, embaixo; gráfico de hastes à direita. */
const Hero = styled.div`
  display: grid;
  grid-template-columns: minmax(240px, max-content) minmax(0, 1fr);
  align-items: end;
  gap: 28px;
  .figure { max-width: 360px; }
  .figure .who { margin-top: 18px; padding-top: 16px; border-top: 1px solid ${t.c.lineSoft}; font-size: 13px; color: ${t.c.muted}; }
  .figure .who b { display: block; margin-bottom: 2px; font-size: 15px; font-weight: 600; color: ${t.c.text}; letter-spacing: -0.015em; }
  ${MOBILE} { grid-template-columns: 1fr; }
`
const TICKS = 22

export function QueuePage() {
  const { hasData, status, error, summary, reload, loadedAt, settings, period, parameters, currentId, select } = useRuma()
  const totals = summary?.totals
  const top = summary?.topLosses ?? []
  const focus = top.find((w) => w.wellId === currentId) ?? top[0]
  const by = totals?.byStatus
  const groups = by
    ? [
        { label: 'Investigar', value: by.Investigar, tone: 'accent' as const },
        { label: 'Observar', value: by.Observar, tone: 'ink' as const },
        { label: 'Pode esperar', value: by['Pode esperar'], tone: 'muted' as const },
      ]
    : []
  const ticks = tickShares(groups.map((g) => g.value), TICKS * 3)

  return (
    <PageTemplate
      eyebrow={period ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ${monthLabel(period)}` : undefined}
      title="Fila de investigação"
      subtitle={period ? 'Qual poço investigar primeiro, pela perda estimada em reais. Cada poço é comparado com a própria curva e com poços parecidos de outras operadoras.' : status === 'loading' ? 'Carregando a fila…' : 'Nenhum dado no servidor'}
      actions={!!totals?.wells && (
        <>
          <ExportButton />
          <ReportButton />
        </>
      )}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={(!hasData || !totals?.wells) && <NoDataState />}
    >
      {totals && by && (
        <>
          <Bento $cols="minmax(0, 1.75fr) minmax(340px, 1fr)" $align="stretch">
            <Card
              hero
              icon="decline"
              title="Perda do mês"
              subtitle="Os 10 poços com mais R$ em risco. Passe o mouse para ver o valor e clique para abrir o poço."
              info={<>Petróleo que deixou de ser produzido no mês (vazão abaixo do esperado e horas paradas além do normal), em reais{parameters ? `, a ${paramText(parameters, 'barrelPrice')}` : ''}.</>}
              padding="lg"
            >
              <Hero>
                <div className="figure">
                  <Kpi size="xl" value={totals.loss} format={moneyShort} />
                  <p style={{ marginTop: 10, fontSize: 14, color: 'var(--muted)' }}>
                    em risco por mês. <b style={{ color: 'var(--text)' }}>{moneyShort(totals.investigateLoss)}</b> estão nos {fmt(by.Investigar)} poços para investigar.
                  </p>
                  {focus && (
                    <div className="who">
                      <b>{focus.rank}º · {focus.wellId}</b>
                      {focus.field} · {money(focus.loss)}/mês
                    </div>
                  )}
                </div>
                <StemChart
                  height={300}
                  aria-label="Poços com maior R$ em risco"
                  activeKey={focus?.wellId}
                  onSelect={(id) => {
                    select(id)
                    document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                  }}
                  items={top.map((w) => ({
                    key: w.wellId,
                    label: `${w.rank}º`,
                    value: w.loss,
                    display: moneyShort(w.loss),
                    caption: w.wellId,
                    flag: w.status === 'Investigar',
                  }))}
                />
              </Hero>
            </Card>

            <Stack>
              <Card title="Situação dos poços" subtitle={`${fmt(totals.alerts)} alertas · ${fmt(totals.decided)} com decisão`} actions={by['Sem referência'] > 0 && <Tag tone="dashed" title="Poços novos sem parecidos de mesma idade">{fmt(by['Sem referência'])} sem referência</Tag>}>
                <KpiColumns $cols={3}>
                  {groups.map((g, i) => (
                    <KpiColumn key={g.label} $tone={g.tone === 'muted' ? undefined : g.tone}>
                      <Kpi size="md" label={g.label} value={g.value} format={(n) => fmt(Math.round(n))} />
                      <div style={{ marginTop: 18 }}><TickBar filled={ticks[i] ?? 0} total={TICKS} tone={g.tone} height={48} /></div>
                    </KpiColumn>
                  ))}
                </KpiColumns>
              </Card>
              <Card tone="sunken">
                <KpiColumns $cols={2}>
                  <KpiColumn>
                    <Kpi size="md" label="Petróleo" value={totals.petroleum} format={(n) => bbl(n, 0)} unit="bbl/d" hint={`BSW ${share(totals.bsw)}`} />
                  </KpiColumn>
                  <KpiColumn>
                    <Kpi size="md" label="Poços monitorados" value={totals.wells} format={(n) => fmt(Math.round(n))} hint={`${fmt(totals.producing)} produzindo`} />
                  </KpiColumn>
                </KpiColumns>
              </Card>
            </Stack>
          </Bento>

          <Bento $cols="minmax(0, 1.55fr) minmax(360px, 1fr)">
            <QueuePanel pageSize={12} />
            <Stack>
              <WellDetail />
            </Stack>
          </Bento>
        </>
      )}
    </PageTemplate>
  )
}
