import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { fmt, monthShort, monthTitle } from '../../domain/format'
import { useRuma } from '../../state/useRuma'
import { MOBILE, t } from '../../theme/tokens'
import { SelectField } from '../forms'
import { Icon } from '../Icon'
import { useToast } from '../toast'
import { Button, Popover } from '../ui'

const Trigger = styled.button<{ $empty: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 48px;
  max-width: 300px;
  padding: 0 16px 0 6px;
  border-radius: ${t.radius.pill};
  background: ${t.c.surface};
  box-shadow: ${t.shadow.card};
  text-align: left;
  transition: box-shadow 0.2s ease;
  &:hover { box-shadow: ${t.shadow.card}, inset 0 0 0 1px ${t.c.line}; }
  .dot { display: grid; place-items: center; width: 36px; height: 36px; flex: none; border-radius: 50%; background: ${(p) => (p.$empty ? t.c.accent : t.c.sunken)}; color: ${(p) => (p.$empty ? t.c.onAccent : t.c.text)}; }
  .txt { min-width: 0; line-height: 1.2; }
  .txt b { display: block; font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .txt small { display: block; font-size: 11.5px; color: ${t.c.muted}; white-space: nowrap; }
  /* Celular: ocupa o espaço livre do topo até os botões, com a seta na ponta direita. */
  ${MOBILE} { .txt small { display: none; } flex: 1; max-width: none; min-width: 0; height: 40px; padding-right: 14px; .txt { flex: 1; } }
`
const Body = styled.div`
  display: grid;
  gap: 16px;
  padding: 22px;
  h3 { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
  p { font-size: 12.5px; color: ${t.c.muted}; }
  .stats { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .stats div { padding: 12px 14px; border-radius: 16px; background: ${t.c.sunken}; }
  .stats small { display: block; font-size: 11.5px; color: ${t.c.muted}; }
  .stats b { font-size: 17px; font-weight: 600; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; }
`

/** Escopo da fila (operadora e campo). Fica no topo, sempre à vista, e vale para todas as telas. */
export function ScopeMenu() {
  const { hasData, status, settings, operators, fields, period, summary, updateSettings } = useRuma()
  const [open, setOpen] = useState(false)
  const anchor = useRef<HTMLButtonElement>(null)
  const toast = useToast()
  const navigate = useNavigate()
  if (status !== 'ready') return null
  const empty = !hasData || !period

  return (
    <>
      <Trigger ref={anchor} type="button" $empty={empty} aria-expanded={open} aria-haspopup="dialog" onClick={() => (empty ? navigate('/dados') : setOpen((o) => !o))}>
        <span className="dot"><Icon name={empty ? 'upload' : 'operator'} size={17} /></span>
        <span className="txt">
          <b>{empty ? 'Importar dados' : settings.operator}</b>
          <small>{empty ? 'Nenhum mês no servidor' : `${settings.field || 'Todos os campos'} · ${monthShort(period!)}`}</small>
        </span>
        {!empty && <Icon name="caretDown" size={13} weight="bold" />}
      </Trigger>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} width={360}>
        <Body>
          <div data-pop-item>
            <h3>Sua operadora</h3>
            <p>A fila mostra os poços dela; as outras viram poços parecidos de comparação. A escolha fica salva neste navegador.</p>
          </div>
          <div data-pop-item>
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
          </div>
          <div data-pop-item>
            <SelectField
              label="Campo"
              icon="pin"
              value={settings.field}
              onChange={(field) => updateSettings({ field })}
              options={[{ value: '', label: `Todos os ${fields.length} campos` }, ...fields.map((f) => ({ value: f, label: f }))]}
              hint="Opcional: restrinja a fila a um único campo."
            />
          </div>
          <div className="stats" data-pop-item>
            <div><small>Mês da fila</small><b>{period ? monthTitle(period) : '—'}</b></div>
            <div><small>Poços monitorados</small><b>{fmt(summary?.totals.wells ?? 0)}</b></div>
          </div>
          <div data-pop-item>
            <Button variant="soft" icon="data" block onClick={() => { setOpen(false); navigate('/dados') }}>Meses e importação</Button>
          </div>
        </Body>
      </Popover>
    </>
  )
}
