import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { getRadar } from '../api/ruma'
import type { RadarItem, RadarLevel } from '../api/types'
import { useApiData, useClampPage, usePage } from '../api/useApiData'
import { Badge } from '../components/Badge'
import { Card, StatCard, StatGrid, TableCard } from '../components/cards'
import { SelectField } from '../components/forms'
import { ActionButton, MainScreenTemplate, NoDataState } from '../components/screen'
import { fmt, monthLabel, pct, share } from '../domain/format'
import { useRuma } from '../state/useRuma'
import { theme as t } from '../theme/tokens'

const PAGE_SIZE = 15

const LEVELS: { value: '' | RadarLevel; label: string }[] = [
  { value: '', label: 'Todas as chances' },
  { value: 'alta', label: 'Chance alta' },
  { value: 'média', label: 'Chance média' },
  { value: 'baixa', label: 'Chance baixa' },
]

const Level = styled.span<{ $level: RadarLevel }>`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  background: ${(p) => (p.$level === 'alta' ? t.color.amberSoft : p.$level === 'média' ? t.color.primarySoft : t.color.tint)};
  color: ${(p) => (p.$level === 'alta' ? t.color.amber : p.$level === 'média' ? t.color.primaryText : t.color.muted)};
`
const Drivers = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  min-width: 280px;
  white-space: normal;
  span { padding: 2px 8px; border-radius: 999px; background: ${t.color.tint}; color: ${t.color.muted}; font-size: 11.5px; }
`
const Proof = styled.div`
  display: grid;
  gap: 14px;
  font-size: 13.5px;
  line-height: 1.55;
  color: ${t.color.muted};
  .bars { display: grid; gap: 10px; }
  .bar { display: grid; grid-template-columns: 150px 1fr 52px; align-items: center; gap: 10px; font-size: 12.5px; }
  .track { height: 10px; border-radius: 999px; background: ${t.color.tint}; overflow: hidden; }
  .fill { height: 100%; border-radius: 999px; }
  .bar b { text-align: right; color: ${t.color.text}; }
  strong { color: ${t.color.text}; }
  @media (max-width: 720px) { .bar { grid-template-columns: 110px 1fr 46px; } }
`

export function LevelPill({ level }: { level: RadarLevel }) {
  return <Level $level={level}>Chance {level}</Level>
}

export function RadarPage() {
  const { hasData, status, error, settings, select, reload, loadedAt, version } = useRuma()
  const navigate = useNavigate()
  const [level, setLevel] = useState<'' | RadarLevel>('')
  const [page, setPage] = usePage(settings.operator + '|' + settings.field + '|' + level)

  const list = useApiData(
    hasData && settings.operator ? (signal) => getRadar(settings, { level: level || undefined, page, pageSize: PAGE_SIZE }, signal) : null,
    [hasData, settings.operator, settings.field, level, page, version],
  )
  useClampPage(list.data?.meta, !list.data?.data.length, page, setPage)
  const meta = list.data?.meta
  const ev = meta?.evaluation
  const target = meta?.targetPeriod ? monthLabel(meta.targetPeriod) : 'o próximo mês'
  const max = ev ? Math.max(ev.precisionTop, ev.heuristicPrecisionTop, ev.baseRate, 0.01) : 1

  return (
    <MainScreenTemplate
      icon="radar"
      eyebrow="Inteligência"
      title="Radar do próximo mês"
      subtitle={`Poços que hoje não estão em Investigar, ordenados pela chance de entrar na investigação em ${target}. Um modelo treinado no histórico da própria ANP aprende quais sinais costumam vir antes de um alerta.`}
      onRefresh={reload}
      updatedAt={loadedAt}
      status={status}
      error={error}
      empty={!hasData && <NoDataState />}
    >
      {meta && (
        <StatGrid data-reveal>
          <StatCard label="Chance alta" value={fmt(meta.counts.alta)} hint={`poços para olhar antes de ${target}`} icon="radar" tone="amber" />
          <StatCard label="Chance média" value={fmt(meta.counts.média)} hint="vale acompanhar" icon="eye" />
          <StatCard
            label="Acerto no teste"
            value={ev ? share(ev.precisionTop) : '—'}
            hint={ev ? `dos ${share(ev.topShare)} mais bem pontuados entraram mesmo em Investigar` : 'histórico curto para testar'}
            icon="gauge"
          />
          <StatCard label="Ganho sobre o acaso" value={ev ? `${fmt(ev.lift, 1)}×` : '—'} hint={ev ? `sorteando, o acerto seria ${share(ev.baseRate)}` : ''} icon="trend" />
        </StatGrid>
      )}

      <div data-reveal>
        <Card title="Como o radar foi testado" icon="gauge" headerTone="tint">
          {ev ? (
            <Proof>
              <p>
                O modelo aprendeu com <strong>{fmt(ev.samples)}</strong> casos de poço × mês ({monthLabel(ev.trainedOn[0]!)} a {monthLabel(ev.trainedOn.at(-1)!)}).
                Depois, sem ver o resultado, previu quais poços de <strong>{monthLabel(ev.testedOn)}</strong> entrariam em Investigar em {monthLabel(ev.checkedWith)}, e conferimos com o que de fato aconteceu.
              </p>
              <div className="bars">
                {[
                  { label: `Top ${share(ev.topShare)} do radar`, value: ev.precisionTop, color: t.color.amber },
                  { label: 'Quem já estava em Observar', value: ev.heuristicPrecisionTop, color: t.color.primary },
                  { label: 'Escolha ao acaso', value: ev.baseRate, color: t.color.subtle },
                ].map((b) => (
                  <div className="bar" key={b.label}>
                    <span>{b.label}</span>
                    <div className="track"><div className="fill" style={{ width: `${(b.value / max) * 100}%`, background: b.color }} /></div>
                    <b>{share(b.value)}</b>
                  </div>
                ))}
              </div>
              <p>
                Dos poços que entraram em Investigar, o radar já apontava <strong>{share(ev.recallTop)}</strong> entre os seus {share(ev.topShare)} primeiros.
                {ev.auc !== null && <> A área sob a curva ROC foi <strong>{fmt(ev.auc, 2)}</strong> (0,5 seria acaso).</>}
              </p>
              <p>A estimativa de cada poço vem da taxa real de acerto no teste para poços com pontuação parecida. É uma chance, não uma certeza: use para decidir quem olhar primeiro.</p>
              <ActionButton icon="map" onClick={() => navigate('/mapa')}>Ver no mapa</ActionButton>
            </Proof>
          ) : (
            <Proof><p>O teste precisa de pelo menos 5 meses de produção no banco.</p></Proof>
          )}
        </Card>
      </div>

      <div data-reveal>
        <TableCard
          title={meta ? `${fmt(meta.total)} poços no radar` : 'Poços no radar'}
          subtitle={`${settings.operator}${settings.field ? ' · ' + settings.field : ''} · chance de entrar em Investigar em ${target}`}
          icon="radar"
          toolbar={<SelectField aria-label="Chance" icon="layers" value={level} onChange={(e) => setLevel(e.target.value as '' | RadarLevel)} options={LEVELS} />}
          table={{
            rows: list.data?.data ?? [],
            rowKey: (r: RadarItem) => r.wellId,
            noun: 'poços',
            pageSize: PAGE_SIZE,
            total: meta?.total ?? 0,
            page,
            onPageChange: setPage,
            loading: list.loading,
            emptyMessage: list.error ?? (meta && !meta.ready ? 'O radar precisa de pelo menos 5 meses de produção no banco.' : 'Nenhum poço com essa chance.'),
            onRowClick: (r) => {
              select(r.wellId)
              navigate('/fila')
            },
            columns: [
              { id: 'rank', header: '#', cell: (r) => r.rank, muted: true },
              { id: 'id', header: 'Poço', cell: (r) => <><strong>{r.wellId}</strong><br /><small>{r.field}</small></> },
              { id: 'now', header: 'Hoje', cell: (r) => <Badge status={r.alert} /> },
              { id: 'chance', header: 'Chance', cell: (r) => <LevelPill level={r.level} /> },
              { id: 'prob', header: 'Estimativa', align: 'right', cell: (r) => share(r.probability) },
              { id: 'dev', header: 'Vazão vs. esperado', align: 'right', cell: (r) => (r.dev === null ? '—' : pct(r.dev)) },
              { id: 'why', header: 'Sinais', cell: (r) => <Drivers>{r.drivers.map((d) => <span key={d.key}>{d.label}</span>)}</Drivers> },
            ],
          }}
        />
      </div>
    </MainScreenTemplate>
  )
}
