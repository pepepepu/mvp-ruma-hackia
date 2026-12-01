import styled, { css } from 'styled-components'
import type { FieldSummary } from '../api/types'
import { bbl, fmt, moneyShort, share } from '../domain/format'
import { useParams } from '../state/useRuma'
import { theme as t } from '../theme/tokens'
import { Icon } from './Icon'
import { Ring, Sparkline } from './viz'

const Root = styled.button<{ $active: boolean }>`
  display: flex !important;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
  padding: 16px !important;
  text-align: left;
  border-radius: ${t.radius.md} !important;
  background: ${t.color.surface} !important;
  border: 1px solid ${t.color.border} !important;
  box-shadow: ${t.shadow.card};
  color: ${t.color.text};
  font-weight: 400 !important;
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
  &:hover { border-color: ${t.color.primaryBorder} !important; transform: translateY(-2px); box-shadow: ${t.shadow.raised}; }
  ${(p) => p.$active && css`border-color: ${t.color.primary} !important; box-shadow: 0 0 0 3px color-mix(in srgb, ${t.color.primary} 18%, transparent);`}
  .head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
  .name { min-width: 0; }
  .name strong { display: block; font-size: 15px; letter-spacing: -0.02em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name small { color: ${t.color.muted}; font-size: 12px; }
  .alert { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 999px; background: ${t.color.amberSoft}; color: ${t.color.amber}; font-size: 11.5px; font-weight: 700; white-space: nowrap; }
  .body { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .oil b { display: block; font-size: 24px; letter-spacing: -0.04em; line-height: 1.1; }
  .oil small { color: ${t.color.muted}; font-size: 12px; }
  .foot { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: ${t.color.muted}; padding-top: 10px; border-top: 1px solid ${t.color.borderSoft}; }
  .foot b { color: ${t.color.text}; }
  .ring { display: flex; flex-direction: column; align-items: center; gap: 3px; }
  .ring small { font-size: 10.5px; color: ${t.color.muted}; }
`
export function FieldCard({ summary: s, active, onClick }: { summary: FieldSummary; active?: boolean; onClick?: () => void }) {
  const params = useParams()
  return (
    <Root type="button" $active={!!active} onClick={onClick} aria-pressed={active} data-card>
      <div className="head">
        <div className="name">
          <strong>{s.field}</strong>
          <small>{fmt(s.producing)} de {fmt(s.wells)} poços produzindo</small>
        </div>
        {s.investigate > 0 && <span className="alert"><Icon name="alert" size={12} className="" />{s.investigate}</span>}
      </div>
      <div className="body">
        <div className="oil">
          <b>{bbl(s.petroleum, 0)}</b>
          <small>bbl/dia de petróleo</small>
        </div>
        {s.series.length > 1 ? (
          <Sparkline values={s.series} label={`Evolução do campo ${s.field}`} />
        ) : (
          <span className="ring" title="Poços sem alerta">
            <Ring value={s.healthy} size={52} tone={s.healthy < params.fieldHealthyLow / 100 ? 'amber' : 'primary'}>{share(s.healthy)}</Ring>
            <small>sem alerta</small>
          </span>
        )}
      </div>
      <div className="foot">
        <span>BSW <b>{share(s.bsw)}</b></span>
        <span>Operação <b>{share(s.uptime)}</b></span>
        <span>Em risco <b>{s.loss ? moneyShort(s.loss) : '—'}</b></span>
      </div>
    </Root>
  )
}

export const FieldGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(232px, 1fr));
  gap: 12px;
`
