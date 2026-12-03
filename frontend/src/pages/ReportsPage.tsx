import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { getRadar, getTrend } from '../api/ruma'
import { useApiData } from '../api/useApiData'
import { ExportButton } from '../components/ExportButton'
import { ReportButton } from '../components/ReportButton'
import { Bento, NoDataState, PageTemplate } from '../components/screen'
import { Card, CardMessage, ListRow, ListRows, TableCard, Tag, WellCell } from '../components/ui'
import { ArcGauge, BarList, CurveStat, DotMatrix, HatchBand } from '../components/viz'
import { bbl, fmt, monthLabel, monthTiny, moneyShort, share } from '../domain/format'
import { useRuma } from '../state/useRuma'

const moneyAxis = (n: number) => (n >= 1e6 ? `R$ ${fmt(n / 1e6, n % 1e6 ? 1 : 0)} mi` : n >= 1e3 ? `R$ ${fmt(n / 1e3)} mil` : `R$ ${fmt(n)}`)
const change = (s: number[]) => (s.length > 1 && s.at(-2) ? s.at(-1)! / s.at(-2)! - 1 : null)

/** Fechamento do mês: indicadores com evolução, a perda mês a mês, a composição da fila e o radar do próximo mês. */
export function ReportsPage() {
  const { hasData, status, error, summary, reload, loadedAt, period, settings, select, version } = useRuma()
  const navigate = useNavigate()
  const totals = summary?.totals
  const fields = summary?.fields ?? []
  const top = (summary?.topLosses ?? []).slice(0, 6)
  const ready = hasData && !!settings.operator

  const trend = useApiData(ready ? (signal) => getTrend(settings, signal) : null, [ready, settings.operator, settings.field, version])
  const radar = useApiData(ready ? (signal) => getRadar(settings, { pageSize: 6, level: 'alta' }, signal) : null, [ready, settings.operator, settings.field, version])

  /** Série mensal da perda (GET /api/v1/trend: poucos KB, já somada no servidor). */
  const monthly = useMemo(() => {
    const rows = trend.data?.data ?? []
    return {
      periods: rows.map((r) => r.period),
      loss: rows.map((r) => r.loss),
      invLoss: rows.map((r) => r.investigateLoss),
      invCount: rows.map((r) => r.investigate),
    }
  }, [trend.data])

  const oilSeries = useMemo(() => {
    const len = Math.max(0, ...fields.map((f) => f.series.length))
    return Array.from({ length: len }, (_, i) => fields.reduce((s, f) => s + (f.series[i - (len - f.series.length)] ?? 0), 0))
  }, [fields])
  const oilLabels = (summary?.periods ?? []).slice(-oilSeries.length).map(monthTiny)
  const lossLabels = monthly.periods.map(monthTiny)
  const hasMonthly = monthly.periods.length > 1 && monthly.loss.some((v) => v > 0)
  const by = totals?.byStatus
  const counts = radar.data?.meta.counts

  return (
    <PageTemplate
      eyebrow={period ? `${settings.operator}${settings.field ? ' · ' + settings.field : ''} · ${monthLabel(period)}` : undefined}
      title="Relatórios"
      subtitle={period ? `Fechamento de ${monthLabel(period)}: como a perda andou nos últimos meses, onde ela está e o que vem no próximo mês.` : 'Fechamento mensal da triagem.'}
      actions={!!totals?.wells && (
        <>
          <ExportButton label="Exportar fila em CSV" />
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
          <Bento $cols="repeat(3, minmax(0, 1fr))" $align="stretch">
            <Card title="R$ em risco" info="Perda estimada de todos os poços no mês, em reais. A curva mostra os últimos meses; passe o mouse para ver cada um. A seta fica na cor de destaque quando a perda sobe.">
              <CurveStat
                values={hasMonthly ? monthly.loss : []}
                labels={lossLabels}
                format={moneyShort}
                value={moneyShort(totals.loss)}
                unit="/mês"
                delta={hasMonthly ? change(monthly.loss) : null}
                upIsBad
              />
            </Card>
            <Card title="Petróleo" info="Produção média diária de petróleo da operadora (bbl/dia), mês a mês. A seta fica na cor de destaque quando a produção cai.">
              <CurveStat values={oilSeries} labels={oilLabels} format={(n) => `${bbl(n, 0)} bbl/d`} value={bbl(totals.petroleum, 0)} unit="bbl/d" delta={change(oilSeries)} />
            </Card>
            <Card title="Poços para investigar" info="Quantos poços ficaram em Investigar em cada mês. Menos é melhor: a seta fica na cor de destaque quando o número sobe.">
              <CurveStat
                values={hasMonthly ? monthly.invCount : []}
                labels={lossLabels}
                format={(n) => `${fmt(n)} poços`}
                value={fmt(by.Investigar)}
                unit="poços"
                delta={hasMonthly ? change(monthly.invCount) : null}
                upIsBad
              />
            </Card>
          </Bento>

          <Bento $cols="minmax(0, 1.7fr) minmax(340px, 1fr)" $align="stretch">
            <Card
              title="Perda mês a mês"
              subtitle="A faixa listrada é o risco fora da lista de investigação"
              info={<><p>Linha de cima: R$ em risco de todos os poços no mês. Linha de baixo: a parte que está nos poços em Investigar.</p><p>A faixa listrada entre elas é o risco que ainda está em Observar ou Pode esperar. Quanto mais fina, mais concentrada a perda está nos poços que a equipe já vai olhar. O balão mostra quanto a perda total variou contra o mês anterior.</p></>}
            >
              {hasMonthly ? (
                <HatchBand
                  labels={lossLabels}
                  upper={monthly.loss}
                  lower={monthly.invLoss}
                  format={moneyAxis}
                  describe={(i) => `${moneyShort(monthly.loss[i]!)} · ${monthLabel(monthly.periods[i]!)}`}
                  aria-label="R$ em risco total e em Investigar, mês a mês"
                />
              ) : (
                <CardMessage icon="trend">{trend.loading ? 'Carregando a série mensal…' : trend.error ?? 'Ainda não há meses suficientes para a série.'}</CardMessage>
              )}
            </Card>
            <Card
              title="Composição da fila"
              subtitle="Passe o mouse numa fatia"
              info="Cada fatia da meia-lua é uma situação, do mais urgente (esquerda) ao menos urgente (direita). O tamanho da fatia é a parte dos poços naquela situação. O centro mostra quanto do R$ em risco está nos poços para investigar."
            >
              <ArcGauge
                label="Em Investigar"
                value={share(totals.loss ? totals.investigateLoss / totals.loss : 0)}
                caption={`${moneyShort(totals.investigateLoss)} do R$ em risco`}
                segments={[
                  { key: 'i', label: 'Investigar', value: by.Investigar, tone: 'accent', display: `${fmt(by.Investigar)} poços` },
                  { key: 'o', label: 'Observar', value: by.Observar, tone: 'ink', display: `${fmt(by.Observar)} poços` },
                  { key: 'p', label: 'Pode esperar', value: by['Pode esperar'], tone: 'muted', display: `${fmt(by['Pode esperar'])} poços` },
                  { key: 's', label: 'Sem referência', value: by['Sem referência'], tone: 'soft', display: `${fmt(by['Sem referência'])} poços` },
                ]}
              />
            </Card>
          </Bento>

          <Bento $cols="minmax(0, 1.25fr) minmax(0, 1fr)">
            <Card
              icon="radar"
              title={radar.data?.meta.targetPeriod ? `Radar de ${monthLabel(radar.data.meta.targetPeriod)}` : 'Radar do próximo mês'}
              subtitle="Chance de cada poço entrar em alerta no mês que vem"
              info={<><p>Cada ponto é um poço que hoje não está em alerta. A cor é a chance de ele entrar em alerta no próximo mês: destaque para chance alta, grafite para média, cinza para baixa.</p>{radar.data?.meta.evaluation && <p>O modelo foi testado em {monthLabel(radar.data.meta.evaluation.testedOn)}: entre os 10% de maior chance, acertou {share(radar.data.meta.evaluation.precisionTop)}, {fmt(radar.data.meta.evaluation.lift, 1)}× a taxa normal.</p>}</>}
            >
              {counts ? (
                <>
                  <DotMatrix
                    columns={48}
                    groups={[
                      { key: 'alta', label: 'chance alta', value: counts.alta, tone: 'accent' },
                      { key: 'média', label: 'média', value: counts['média'], tone: 'ink' },
                      { key: 'baixa', label: 'baixa', value: counts.baixa, tone: 'muted' },
                    ]}
                  />
                  {!!radar.data?.data.length && (
                    <div style={{ marginTop: 18 }}>
                      <ListRows>
                        {radar.data.data.slice(0, 3).map((r) => (
                          <ListRow
                            key={r.wellId}
                            title={r.wellId}
                            subtitle={`${r.field} · ${r.drivers[0]?.label ?? ''}`}
                            tag={<Tag tone="accentSoft">{share(r.probability)}</Tag>}
                            onClick={() => { select(r.wellId); navigate('/fila') }}
                          />
                        ))}
                      </ListRows>
                    </div>
                  )}
                </>
              ) : (
                <CardMessage icon="radar">{radar.error ?? 'Carregando o radar…'}</CardMessage>
              )}
            </Card>
            <Card title="Maior R$ em risco" subtitle="Em destaque, os poços para investigar" info="Poços com mais petróleo deixado de produzir: vazão abaixo da curva e horas paradas.">
              <BarList items={top.map((r) => ({ key: r.wellId, label: r.wellId, value: r.loss, display: moneyShort(r.loss), detail: `${r.field} · ${r.status}`, highlight: r.status === 'Investigar', onClick: () => { select(r.wellId); navigate('/fila') } }))} />
            </Card>
          </Bento>

          <TableCard
            title="Resumo por campo"
            subtitle={`${fields.length} ${fields.length === 1 ? 'campo' : 'campos'} · médias diárias do mês`}
            maxBodyHeight={520}
            table={{
              rows: fields,
              rowKey: (f) => f.field,
              noun: 'campos',
              pageSize: 100,
              columns: [
                { id: 'f', header: 'Campo', cell: (f) => <WellCell><b>{f.field}</b></WellCell> },
                { id: 'w', header: 'Poços', align: 'right', cell: (f) => `${fmt(f.producing)}/${fmt(f.wells)}`, muted: true },
                { id: 'o', header: 'Petróleo', align: 'right', cell: (f) => bbl(f.petroleum, 0) },
                { id: 'b', header: 'BSW', align: 'right', cell: (f) => share(f.bsw), muted: true },
                { id: 'u', header: 'Operação', align: 'right', cell: (f) => share(f.uptime), muted: true },
                { id: 'i', header: 'Investigar', align: 'right', cell: (f) => (f.investigate ? <Tag tone="accent">{f.investigate}</Tag> : '—') },
                { id: 'l', header: 'R$ em risco', align: 'right', cell: (f) => (f.loss ? <b style={{ fontWeight: 600 }}>{moneyShort(f.loss)}</b> : '—') },
              ],
            }}
          />
        </>
      )}
    </PageTemplate>
  )
}
