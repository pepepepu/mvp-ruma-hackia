/**
 * Parâmetros da fila de investigação: a fonte única dos valores padrão, limites e textos.
 * A API devolve esta lista e o frontend monta a tela de Parâmetros a partir dela.
 *
 * Os valores ficam em unidades de gente (10 = 10%, 517 = R$ 517/bbl). A conversão para o
 * que o cálculo usa está em parameters.service.ts (toEngineParams).
 * Os padrões são os valores que a fila sempre usou: sem nenhum ajuste salvo, nada muda.
 */

export type ParamGroup = 'triage' | 'value' | 'advanced'
export type ParamSection = 'calculation' | 'display'
export type ParamUnit = 'percent' | 'points' | 'brl_per_bbl' | 'days' | 'times' | 'wells' | 'months' | 'factor' | 'text'

interface BaseDefinition {
  key: string
  label: string
  description: string
  group: ParamGroup
  /** Subdivisão do grupo "advanced". */
  section?: ParamSection
  unit: ParamUnit
}

export interface NumberDefinition extends BaseDefinition {
  type: 'number'
  default: number
  min: number
  max: number
  step: number
  integer?: boolean
}

export interface TextDefinition extends BaseDefinition {
  type: 'text'
  default: string
  maxLength: number
}

export type ParamDefinition = NumberDefinition | TextDefinition

export const PARAM_DEFINITIONS = [
  // 1. Quem vai para a investigação
  {
    key: 'investigateDrop',
    label: 'Queda para investigar',
    description: 'Produção este percentual ou mais abaixo do esperado leva o poço para "Investigar".',
    group: 'triage',
    unit: 'percent',
    type: 'number',
    default: 10,
    min: 1,
    max: 90,
    step: 0.5,
  },
  {
    key: 'observeDrop',
    label: 'Queda para observar',
    description: 'Produção a partir deste percentual abaixo do esperado (e menos que a queda para investigar) leva o poço para "Observar".',
    group: 'triage',
    unit: 'percent',
    type: 'number',
    default: 3.5,
    min: 0.5,
    max: 89,
    step: 0.5,
  },
  {
    key: 'uptimeInvestigate',
    label: 'Tempo mínimo de operação',
    description: 'Poço que produziu menos que isso do mês, ficou abaixo do normal da bacia e tem perda vai para "Investigar". Também é o piso da meta de operação.',
    group: 'triage',
    unit: 'percent',
    type: 'number',
    default: 50,
    min: 5,
    max: 95,
    step: 1,
  },
  {
    key: 'uptimeGap',
    label: 'Distância do normal da bacia',
    description: 'Pontos percentuais abaixo do tempo de operação típico dos vizinhos para o poço entrar em alerta ("Observar", ou "Investigar" junto com o tempo mínimo).',
    group: 'triage',
    unit: 'points',
    type: 'number',
    default: 20,
    min: 1,
    max: 80,
    step: 1,
  },

  // 2. Valor da perda
  {
    key: 'barrelPrice',
    label: 'Preço do barril',
    description: 'Converte a perda em barris por dia em reais. Não muda a ordem da fila nem quem é investigado: todos os poços são multiplicados pelo mesmo preço.',
    group: 'value',
    unit: 'brl_per_bbl',
    type: 'number',
    default: 517,
    min: 1,
    max: 5000,
    step: 0.01,
  },
  {
    key: 'lossDays',
    label: 'Dias por mês na perda',
    description: 'Quantos dias a perda diária é multiplicada para virar perda mensal. Também não muda a ordem da fila.',
    group: 'value',
    unit: 'days',
    type: 'number',
    default: 30,
    min: 1,
    max: 31,
    step: 1,
    integer: true,
  },
  {
    key: 'barrelPriceNote',
    label: 'Referência do preço',
    description: 'De onde vem o preço (cotação, câmbio, data). Aparece no painel "Como a fila é calculada" e na ajuda.',
    group: 'value',
    unit: 'text',
    type: 'text',
    default: 'Premissa do pitch: Brent US$ 91,49 × R$ 5,65.',
    maxLength: 200,
  },

  // 3. Avançado: cálculo
  {
    key: 'uptimeTarget',
    label: 'Meta de operação sem vizinhos',
    description: 'Tempo de operação usado como normal quando o poço não tem vizinhos para comparar.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 95,
    min: 10,
    max: 100,
    step: 1,
  },
  {
    key: 'downtimeCap',
    label: 'Teto da perda por tempo parado',
    description: 'Com um só mês no banco, a perda por horas paradas não passa deste múltiplo da produção do poço.',
    group: 'advanced',
    section: 'calculation',
    unit: 'times',
    type: 'number',
    default: 3,
    min: 0.5,
    max: 20,
    step: 0.5,
  },
  {
    key: 'waterMargin',
    label: 'Margem de água (BSW)',
    description: 'Pontos percentuais de água acima da mediana dos vizinhos para mostrar o motivo "água acima dos vizinhos". Não muda a situação nem a perda.',
    group: 'advanced',
    section: 'calculation',
    unit: 'points',
    type: 'number',
    default: 15,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'minPeers',
    label: 'Mínimo de vizinhos',
    description: 'Com menos poços de outras operadoras na bacia, a comparação usa os do mesmo estado. Também é o mínimo para calcular a variação dos vizinhos.',
    group: 'advanced',
    section: 'calculation',
    unit: 'wells',
    type: 'number',
    default: 3,
    min: 1,
    max: 50,
    step: 1,
    integer: true,
  },
  {
    key: 'peerFactorMin',
    label: 'Variação dos vizinhos: mínimo',
    description: 'Menor variação mensal dos vizinhos aceita no esperado (0,7 = queda de 30%). Protege contra meses atípicos.',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 0.7,
    min: 0.1,
    max: 1,
    step: 0.05,
  },
  {
    key: 'peerFactorMax',
    label: 'Variação dos vizinhos: máximo',
    description: 'Maior variação mensal dos vizinhos aceita no esperado (1,3 = alta de 30%).',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 1.3,
    min: 1,
    max: 3,
    step: 0.05,
  },
  {
    key: 'ownFactorMin',
    label: 'Tendência própria: mínimo',
    description: 'Menor tendência mensal do próprio poço aceita no esperado (0,85 = queda de 15% ao mês).',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 0.85,
    min: 0.1,
    max: 1,
    step: 0.01,
  },
  {
    key: 'ownFactorMax',
    label: 'Tendência própria: máximo',
    description: 'Maior tendência mensal do próprio poço aceita no esperado (1,10 = alta de 10% ao mês).',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 1.1,
    min: 1,
    max: 3,
    step: 0.01,
  },
  {
    key: 'trendWindow',
    label: 'Janela da tendência própria',
    description: 'Quantos meses mais recentes com produção entram no cálculo da tendência do poço.',
    group: 'advanced',
    section: 'calculation',
    unit: 'months',
    type: 'number',
    default: 6,
    min: 2,
    max: 24,
    step: 1,
    integer: true,
  },
  {
    key: 'trendAlert',
    label: 'Queda mensal para o motivo "tendência"',
    description: 'Tendência própria de queda a partir deste percentual ao mês aparece como motivo. Não muda a situação.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 3,
    min: 0.1,
    max: 50,
    step: 0.1,
  },

  // 3. Avançado: telas
  {
    key: 'uptimeBarLow',
    label: 'Barra de operação em destaque abaixo de',
    description: 'Na fila e no detalhe do poço, o tempo de operação fica âmbar abaixo deste percentual do mês.',
    group: 'advanced',
    section: 'display',
    unit: 'percent',
    type: 'number',
    default: 75,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'fieldHealthyLow',
    label: 'Campo em destaque abaixo de',
    description: 'No cartão do campo, o anel "sem alerta" fica âmbar quando menos que este percentual dos poços está em "Pode esperar".',
    group: 'advanced',
    section: 'display',
    unit: 'percent',
    type: 'number',
    default: 80,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'variationGap',
    label: 'Variação abaixo dos vizinhos em destaque',
    description: 'No detalhe do poço, a "Variação no mês" fica âmbar quando o poço variou este tanto de pontos abaixo dos vizinhos.',
    group: 'advanced',
    section: 'display',
    unit: 'points',
    type: 'number',
    default: 5,
    min: 0,
    max: 100,
    step: 1,
  },
] as const satisfies readonly ParamDefinition[]

type Defs = (typeof PARAM_DEFINITIONS)[number]
export type ParamKey = Defs['key']
export type NumberParamKey = Extract<Defs, { type: 'number' }>['key']
export type TextParamKey = Extract<Defs, { type: 'text' }>['key']
export type ParamValues = { [K in NumberParamKey]: number } & { [K in TextParamKey]: string }

export const PARAM_KEYS = PARAM_DEFINITIONS.map((d) => d.key) as ParamKey[]

export const DEFAULT_PARAMS = Object.fromEntries(PARAM_DEFINITIONS.map((d) => [d.key, d.default])) as ParamValues

export const definitionOf = (key: string): ParamDefinition | undefined => PARAM_DEFINITIONS.find((d) => d.key === key)
