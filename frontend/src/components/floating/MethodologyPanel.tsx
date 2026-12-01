import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { fmt } from '../../domain/format'
import { paramText } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { theme as t } from '../../theme/tokens'
import { Badge } from '../Badge'
import { CardMessage } from '../cards'
import { ActionButton } from '../screen'
import { Icon, type IconName } from '../Icon'
import { FloatingPanel } from './FloatingPanel'

type Step = { icon: IconName; title: string; text: string; formula: string }
type P = (key: Parameters<typeof paramText>[1]) => string

const steps = (p: P, band: string): Step[] => [
  { icon: 'data', title: 'Produção normalizada', text: 'A média diária da ANP é dividida pela fração do mês em que o poço operou. Assim, horas paradas não se confundem com perda de vazão.', formula: 'vazão = petróleo ÷ tempo produzindo' },
  { icon: 'trend', title: 'Curva de declínio', text: `Exponencial ajustada nos últimos ${p('trendWindow')} válidos do poço (com operação a partir de ${p('rateMinUptime')}), sempre a partir do pico: em poço com menos de ${p('youngMonths')} de produção os meses antes do pico são a subida inicial e ficam fora, e uma alta de vazão acima de ${p('jumpThreshold')} entre dois meses (retomada ou intervenção) reinicia o ajuste. Precisa de ${p('curveMinMonths')} a partir do pico. Poço com menos de ${p('newMonths')} de produção, ou sem esses meses, não usa curva própria: o esperado é o pico dele × a mediana dos poços parecidos de mesma idade (curva-tipo, de ao menos ${p('minPeers')}, da bacia ou do estado; pode incluir a mesma operadora). Sem essa referência, fica "Sem referência".`, formula: 'q(t) = qi × fator^t  ·  esperado = pico × mediana r(k)' },
  { icon: 'peers', title: 'Poços parecidos', text: `Outra operadora, mesma bacia, produzindo no mês ou no anterior, com vazão base entre a do poço ÷ ${band} e × ${band}. Com menos de ${p('minPeers')}, alarga para a bacia inteira e depois para o estado.`, formula: 'mediana(tempo produzindo, BSW)' },
  { icon: 'clock', title: 'Desvio e parada', text: 'O desvio compara a vazão real com a da curva. As horas paradas são medidas contra o tempo de operação normal dos poços parecidos.', formula: 'vazão real ÷ vazão esperada − 1' },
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
            {steps(p, fmt(parameters.values.similarBand, 1)).map((s) => (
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
              <li><Badge status="Investigar" /> vazão {p('investigateDrop')} ou mais abaixo da curva, parou de produzir, ou operou menos de {p('uptimeInvestigate')} do mês ficando {p('uptimeGap')} abaixo dos parecidos (com perda). Com confiança baixa, só com vazão {p('typeCurveDrop')} ou mais abaixo da curva-tipo</li>
              <li><Badge status="Observar" /> vazão entre {p('observeDrop')} e {p('investigateDrop')} abaixo da curva, ou tempo produzindo {p('uptimeGap')} abaixo dos parecidos. É o máximo para poço com confiança baixa</li>
              <li><Badge status="Pode esperar" /> dentro do esperado</li>
              <li><Badge status="Sem referência" /> poço novo sem parecidos de mesma idade suficientes: sem R$ em risco, no fim da fila e fora de "Para investigar"</li>
            </ul>
          </Scale>
        </section>

        <section data-panel-item>
          <h3>R$ em risco e ordem da fila</h3>
          <Loss>
            <div className="formula">[(esperada − real) <i>×</i> operado <i>+</i> esperada <i>×</i> parado além do normal] <i>×</i> {p('lossDays')} <i>×</i> {p('barrelPrice')}</div>
            <small className="muted">Vazões em bbl por dia produzido; tempos em fração do mês. Sem produção no mês anterior, só as horas paradas contam, limitadas a {p('downtimeCap')} a produção do mês. A fila vai do maior para o menor R$ em risco ajustado. {parameters.values.barrelPriceNote}</small>
          </Loss>
          <Loss style={{ marginTop: 10 }}>
            <div className="formula">R$ em risco ajustado <i>=</i> R$ em risco <i>×</i> peso <i>(1 normal · {p('confidenceWeight')} baixa)</i></div>
            <small className="muted">Confiança baixa: poço com menos de {p('newMonths')} de produção, esperado pela curva-tipo dos parecidos, ou ajuste com só {p('curveMinMonths')}. O peso serve só para ordenar: a tela sempre mostra o R$ em risco inteiro, e as contagens do topo somam esse valor inteiro.</small>
          </Loss>
        </section>

        <section data-panel-item>
          <ActionButton icon="sliders" onClick={() => { onClose(); navigate('/parametros') }}>Ajustar parâmetros</ActionButton>
        </section>
      </Wrap>
    </FloatingPanel>
  )
}
