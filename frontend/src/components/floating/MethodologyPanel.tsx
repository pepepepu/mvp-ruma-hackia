import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { paramText } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { theme as t } from '../../theme/tokens'
import { Badge } from '../Badge'
import { CardMessage } from '../cards'
import { ActionButton } from '../screen'
import { Icon, type IconName } from '../Icon'
import { FloatingPanel } from './FloatingPanel'

const STEPS: { icon: IconName; title: string; text: string; formula: string }[] = [
  { icon: 'data', title: 'Dados da ANP', text: 'Médias diárias de petróleo, água e gás e as horas produzidas de cada poço, mês a mês.', formula: 'Petróleo (bbl/dia) · Tempo de Produção' },
  { icon: 'peers', title: 'Vizinhos da bacia', text: 'Poços de outras operadoras na mesma bacia: dão a variação típica do mês, o tempo de operação e o BSW de referência.', formula: 'mediana(mês ÷ mês anterior)' },
  { icon: 'layers', title: 'Esperado', text: 'A produção do mês anterior corrigida, com o mesmo peso, pela tendência do próprio poço e pela variação dos vizinhos.', formula: 'anterior × ½ (tendência + vizinhos)' },
  { icon: 'clock', title: 'Desvio e parada', text: 'Quanto o poço ficou abaixo do esperado. Com um único mês importado, mede o tempo parado além do normal da bacia.', formula: 'real ÷ esperado − 1' },
]

const Wrap = styled.div`
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 18px 18px 20px;
  font-size: 13.5px;
  color: ${t.color.text};
  h3 { margin: 0 0 10px; font-size: 11px; font-weight: 700; letter-spacing: 0.13em; text-transform: uppercase; color: ${t.color.muted}; }
`
const Steps = styled.ol`
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 14px;
  &::before { content: ''; position: absolute; left: 17px; top: 18px; bottom: 18px; width: 2px; background: ${t.color.borderSoft}; }
  li { position: relative; display: grid; grid-template-columns: 36px 1fr; gap: 12px; }
  .n { position: relative; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 11px; background: ${t.color.primarySoft}; color: ${t.color.primaryText}; border: 1px solid color-mix(in srgb, ${t.color.primary} 25%, transparent); }
  strong { display: block; font-size: 14px; color: ${t.color.text}; }
  p { margin: 2px 0 6px; color: ${t.color.muted}; line-height: 1.45; }
  code { display: inline-block; padding: 3px 8px; border-radius: 7px; background: ${t.color.surfaceAlt}; border: 1px solid ${t.color.borderSoft}; color: ${t.color.primaryText}; font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
`
const Scale = styled.div`
  .bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; }
  .bar span:nth-child(1) { flex: 3; background: ${t.color.amber}; }
  .bar span:nth-child(2) { flex: 2; background: ${t.color.primary}; opacity: 0.55; }
  .bar span:nth-child(3) { flex: 4; background: ${t.color.border}; }
  .marks { position: relative; display: flex; height: 18px; font-size: 11px; font-weight: 600; color: ${t.color.muted}; }
  .marks span { position: absolute; top: 4px; transform: translateX(-50%); }
  ul { margin: 10px 0 0; padding: 0; list-style: none; display: grid; gap: 8px; }
  li { display: grid; grid-template-columns: 104px 1fr; align-items: start; gap: 10px; color: ${t.color.muted}; font-size: 12.5px; line-height: 1.45; }
  li .pill { justify-self: start; margin-top: 1px; }
`
const Loss = styled.div`
  padding: 14px 15px;
  border-radius: ${t.radius.md};
  background: ${t.color.tint};
  border: 1px solid ${t.color.borderSoft};
  .formula { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin: 4px 0 8px; font-weight: 700; color: ${t.color.primaryText}; font-size: 14px; }
  .formula i { font-style: normal; color: ${t.color.subtle}; font-weight: 500; }
  small { display: block; line-height: 1.45; }
`
export function MethodologyPanel({ onClose }: { onClose: () => void }) {
  const { parameters } = useRuma()
  const navigate = useNavigate()
  if (!parameters)
    return (
      <FloatingPanel icon="calculator" title="Como a fila é calculada" subtitle="Da produção mensal à posição na fila" onClose={onClose} titleId="panel-method-title">
        <CardMessage icon="info">Os parâmetros da fila ainda não foram carregados do servidor.</CardMessage>
      </FloatingPanel>
    )
  const p = (key: Parameters<typeof paramText>[1]) => paramText(parameters, key)
  return (
    <FloatingPanel icon="calculator" title="Como a fila é calculada" subtitle="Da produção mensal à posição na fila" onClose={onClose} titleId="panel-method-title">
      <Wrap>
        <section data-panel-item>
          <h3>Passo a passo</h3>
          <Steps>
            {STEPS.map((s) => (
              <li key={s.title}>
                <span className="n"><Icon name={s.icon} size={18} className="" /></span>
                <div>
                  <strong>{s.title}</strong>
                  <p>{s.text}</p>
                  <code>{s.formula}</code>
                </div>
              </li>
            ))}
          </Steps>
        </section>

        <section data-panel-item>
          <h3>Quando o poço entra em alerta</h3>
          <Scale>
            <div className="bar" aria-hidden><span /><span /><span /></div>
            <div className="marks" aria-hidden>
              <span style={{ left: '33.3%' }}>−{p('investigateDrop')}</span>
              <span style={{ left: '55.5%' }}>−{p('observeDrop')}</span>
            </div>
            <ul>
              <li><Badge status="Investigar" /> produção {p('investigateDrop')} ou mais abaixo do esperado, parou de produzir, ou operou menos de {p('uptimeInvestigate')} do mês ficando {p('uptimeGap')} abaixo da bacia (com perda)</li>
              <li><Badge status="Observar" /> produção entre {p('observeDrop')} e {p('investigateDrop')} abaixo do esperado, ou tempo produzindo {p('uptimeGap')} abaixo da bacia</li>
              <li><Badge status="Pode esperar" /> dentro do esperado</li>
            </ul>
          </Scale>
        </section>

        <section data-panel-item>
          <h3>Perda estimada e ordem da fila</h3>
          <Loss>
            <div className="formula">(esperado − real) <i>×</i> {p('lossDays')} <i>×</i> {p('barrelPrice')}</div>
            <small className="muted">Com um só mês, a diferença vem das horas paradas além do normal da bacia, limitada a {p('downtimeCap')} a produção do mês. A fila vai da maior para a menor perda. {parameters.values.barrelPriceNote}</small>
          </Loss>
        </section>

        <section data-panel-item>
          <ActionButton icon="sliders" onClick={() => { onClose(); navigate('/parametros') }}>Ajustar parâmetros</ActionButton>
        </section>
      </Wrap>
    </FloatingPanel>
  )
}
