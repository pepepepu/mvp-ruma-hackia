import { useNavigate } from 'react-router-dom'
import styled from 'styled-components'
import { fmt } from '../../domain/format'
import { paramText } from '../../domain/parameters'
import { useRuma } from '../../state/useRuma'
import { numeric, t } from '../../theme/tokens'
import { Icon, type IconName } from '../Icon'
import { Button, CardMessage, StatusTag } from '../ui'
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
  gap: 24px;
  padding: 20px 20px 22px;
  font-size: 13.5px;
  color: ${t.c.text2};
  h3 { margin: 0 0 12px; font-size: 13px; font-weight: 600; color: ${t.c.text}; }
`
const Steps = styled.ol`
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 16px;
  &::before { content: ''; position: absolute; left: 18px; top: 20px; bottom: 20px; width: 1.5px; background: ${t.c.line}; }
  li { position: relative; display: grid; grid-template-columns: 38px 1fr; gap: 14px; }
  .n { position: relative; display: grid; place-items: center; width: 38px; height: 38px; border-radius: 50%; background: ${t.c.ink}; color: ${t.c.onInk}; }
  strong { display: block; font-size: 14px; font-weight: 600; color: ${t.c.text}; }
  p { margin: 3px 0 8px; color: ${t.c.muted}; line-height: 1.5; }
  code { display: inline-block; padding: 5px 11px; border-radius: ${t.radius.pill}; background: ${t.c.sunken}; color: ${t.c.text}; font: 600 12px ui-monospace, SFMono-Regular, Menlo, monospace; }
`
const Scale = styled.div`
  .bar { display: flex; gap: 3px; height: 10px; }
  .bar span { border-radius: ${t.radius.pill}; }
  .bar span:nth-child(1) { flex: 3; background: ${t.c.accent}; }
  .bar span:nth-child(2) { flex: 2; background: ${t.c.accentSoft}; box-shadow: inset 0 0 0 1px ${t.c.accentLine}; }
  .bar span:nth-child(3) { flex: 4; background: ${t.c.sunken}; }
  .marks { position: relative; display: flex; height: 20px; font-size: 11.5px; font-weight: 600; color: ${t.c.muted}; ${numeric} }
  .marks span { position: absolute; top: 5px; transform: translateX(-50%); }
  ul { margin: 12px 0 0; padding: 0; list-style: none; display: grid; gap: 10px; }
  li { display: grid; grid-template-columns: 112px 1fr; align-items: start; gap: 10px; color: ${t.c.muted}; font-size: 12.5px; line-height: 1.5; }
`
const Loss = styled.div`
  padding: 16px 18px;
  border-radius: 20px;
  background: ${t.c.sunken};
  .formula { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-bottom: 8px; font-weight: 600; color: ${t.c.text}; font-size: 14px; letter-spacing: -0.01em; }
  .formula i { font-style: normal; color: ${t.c.muted}; font-weight: 500; }
  small { display: block; line-height: 1.5; color: ${t.c.muted}; font-size: 12.5px; }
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
                <span className="n"><Icon name={s.icon} size={17} /></span>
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
              <li><StatusTag status="Investigar" /> vazão {p('investigateDrop')} ou mais abaixo da curva, parou de produzir, ou operou menos de {p('uptimeInvestigate')} do mês ficando {p('uptimeGap')} abaixo dos parecidos (com perda). Com confiança baixa, só com vazão {p('typeCurveDrop')} ou mais abaixo da curva-tipo</li>
              <li><StatusTag status="Observar" /> vazão entre {p('observeDrop')} e {p('investigateDrop')} abaixo da curva, ou tempo produzindo {p('uptimeGap')} abaixo dos parecidos. É o máximo para poço com confiança baixa</li>
              <li><StatusTag status="Pode esperar" /> dentro do esperado</li>
              <li><StatusTag status="Sem referência" /> poço novo sem parecidos de mesma idade suficientes: sem R$ em risco, no fim da fila e fora de "Para investigar"</li>
            </ul>
          </Scale>
        </section>

        <section data-panel-item>
          <h3>R$ em risco e ordem da fila</h3>
          <Loss>
            <div className="formula">[(esperada − real) <i>×</i> operado <i>+</i> esperada <i>×</i> parado além do normal] <i>×</i> {p('lossDays')} <i>×</i> {p('barrelPrice')}</div>
            <small>Vazões em bbl por dia produzido; tempos em fração do mês. Sem produção no mês anterior, só as horas paradas contam, limitadas a {p('downtimeCap')} a produção do mês. A fila vai do maior para o menor R$ em risco ajustado. {parameters.values.barrelPriceNote}</small>
          </Loss>
          <Loss style={{ marginTop: 10 }}>
            <div className="formula">R$ em risco ajustado <i>=</i> R$ em risco <i>×</i> peso <i>(1 normal · {p('confidenceWeight')} baixa)</i></div>
            <small>Confiança baixa: poço com menos de {p('newMonths')} de produção, esperado pela curva-tipo dos parecidos, ou ajuste com só {p('curveMinMonths')}. O peso serve só para ordenar: a tela sempre mostra o R$ em risco inteiro, e as contagens do topo somam esse valor inteiro.</small>
          </Loss>
        </section>

        <section data-panel-item>
          <Button variant="solid" icon="sliders" trailing="arrowRight" onClick={() => { onClose(); navigate('/parametros') }}>Ajustar parâmetros</Button>
        </section>
      </Wrap>
    </FloatingPanel>
  )
}
