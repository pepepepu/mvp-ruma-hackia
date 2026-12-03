/**
 * Parâmetros da fila de investigação: a fonte única dos valores padrão, limites e textos.
 * A API devolve esta lista e o frontend monta a tela de Parâmetros a partir dela.
 *
 * Os valores ficam em unidades de gente (10 = 10%, 517 = R$ 517/bbl). A conversão para o
 * que o cálculo usa está em parameters.service.ts (toEngineParams).
 * Os padrões são os valores recomendados; o banco guarda só o que difere deles.
 */

export type ParamGroup = 'triage' | 'value' | 'advanced' | 'idle'
export type ParamSection = 'calculation' | 'display'
export type ParamUnit = 'percent' | 'points' | 'brl_per_bbl' | 'days' | 'times' | 'wells' | 'months' | 'factor' | 'km' | 'text'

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
    description: 'Vazão por dia produzido este percentual ou mais abaixo da curva de declínio leva o poço para "Investigar".',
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
    description: 'Vazão por dia produzido a partir deste percentual abaixo da curva (e menos que a queda para investigar) leva o poço para "Observar".',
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
    description: 'Poço que produziu menos que isso do mês, ficou abaixo do normal dos poços parecidos e tem perda vai para "Investigar". Também é o piso da meta de operação.',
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
    label: 'Distância do normal dos parecidos',
    description: 'Pontos percentuais abaixo do tempo de operação típico dos poços parecidos para o poço entrar em alerta ("Observar", ou "Investigar" junto com o tempo mínimo).',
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
    description: 'Converte a perda em barris por dia em R$ em risco. Não muda a ordem da fila nem quem é investigado: todos os poços são multiplicados pelo mesmo preço.',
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
    label: 'Meta de operação sem poços parecidos',
    description: 'Tempo de operação usado como normal quando o poço não tem poços parecidos para comparar.',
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
    description: 'Sem produção no mês anterior (poço novo ou um só mês no banco), a perda por horas paradas não passa deste múltiplo da produção do poço.',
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
    description: 'Pontos percentuais de água acima da mediana dos poços parecidos para mostrar o motivo "água acima dos parecidos". Não muda a situação nem a perda.',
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
    label: 'Mínimo de poços parecidos',
    description: 'Com menos poços parecidos na faixa de vazão, a comparação usa a bacia inteira; com menos poços de outras operadoras na bacia, usa o estado. Também é o mínimo para calcular a variação dos parecidos.',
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
    key: 'similarBand',
    label: 'Faixa de vazão do poço parecido',
    description: 'Poço parecido produz, por dia produzido, entre a vazão do poço dividida e multiplicada por este número (2 = da metade ao dobro).',
    group: 'advanced',
    section: 'calculation',
    unit: 'times',
    type: 'number',
    default: 2,
    min: 1.1,
    max: 10,
    step: 0.1,
  },
  {
    key: 'peerFactorMin',
    label: 'Variação dos parecidos: mínimo',
    description: 'Sem curva de declínio, o esperado é o último mês válido corrigido pela variação dos poços parecidos. Menor variação aceita (0,7 = queda de 30%).',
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
    label: 'Variação dos parecidos: máximo',
    description: 'Maior variação mensal dos poços parecidos aceita no esperado sem curva (1,3 = alta de 30%).',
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
    label: 'Curva de declínio: fator mínimo',
    description: 'Menor fator mensal aceito na curva de declínio do poço (0,85 = queda de 15% ao mês). Um ajuste mais íngreme é limitado a este valor.',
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
    label: 'Curva de declínio: fator máximo',
    description: 'Maior fator mensal aceito na curva de declínio do poço. 1 = a curva nunca projeta alta (um poço que subiu por intervenção não vira "abaixo do esperado"); 1,10 = aceita alta de até 10% ao mês.',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 1,
    min: 1,
    max: 3,
    step: 0.01,
  },
  {
    key: 'trendWindow',
    label: 'Janela da curva de declínio',
    description: 'Quantos meses válidos mais recentes (com produção e operação mínima) entram no ajuste da curva de declínio.',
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
    key: 'curveMinMonths',
    label: 'Meses mínimos para a curva',
    description: 'Meses válidos mínimos no ajuste (num poço jovem, contados a partir do pico). Com menos, não há curva própria: poço jovem usa a curva-tipo dos parecidos; poço maduro, o último mês válido corrigido pela variação dos parecidos. Ajuste com exatamente este mínimo de meses tem confiança baixa (só em poço jovem ou com salto).',
    group: 'advanced',
    section: 'calculation',
    unit: 'months',
    type: 'number',
    default: 3,
    min: 2,
    max: 24,
    step: 1,
    integer: true,
  },
  {
    key: 'youngMonths',
    label: 'Idade do poço jovem',
    description: 'Poço com menos meses de produção que isso é jovem: a curva de declínio é ajustada só do pico em diante (a subida inicial fica fora). Poço que já produzia no primeiro mês do banco tem idade desconhecida e conta como maduro.',
    group: 'advanced',
    section: 'calculation',
    unit: 'months',
    type: 'number',
    default: 12,
    min: 2,
    max: 60,
    step: 1,
    integer: true,
  },
  {
    key: 'newMonths',
    label: 'Idade do poço novo',
    description: 'Poço com menos meses de produção que isso é novo: não usa curva própria, compara com a curva-tipo dos poços parecidos com a mesma idade e fica com confiança baixa.',
    group: 'advanced',
    section: 'calculation',
    unit: 'months',
    type: 'number',
    default: 6,
    min: 1,
    max: 60,
    step: 1,
    integer: true,
  },
  {
    key: 'jumpThreshold',
    label: 'Salto de vazão que reinicia a curva',
    description: 'Alta de vazão acima deste percentual entre dois meses válidos seguidos (retomada ou intervenção) reinicia o ajuste da curva no salto, ou no pico depois dele.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 30,
    min: 5,
    max: 500,
    step: 5,
  },
  {
    key: 'confidenceWeight',
    label: 'Peso do R$ em risco com confiança baixa',
    description: 'Só na ordem da fila: o R$ em risco de um poço com confiança baixa é multiplicado por este peso para ordenar (1 = sem desconto). O valor mostrado continua sendo o R$ em risco inteiro.',
    group: 'advanced',
    section: 'calculation',
    unit: 'factor',
    type: 'number',
    default: 0.5,
    min: 0,
    max: 1,
    step: 0.05,
  },
  {
    key: 'typeCurveDrop',
    label: 'Queda da curva-tipo para investigar (confiança baixa)',
    description: 'Poço com confiança baixa fica no máximo em "Observar", a menos que a vazão esteja este percentual ou mais abaixo da curva-tipo dos poços parecidos com a mesma idade.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 30,
    min: 1,
    max: 90,
    step: 1,
  },
  {
    key: 'rateMinUptime',
    label: 'Operação mínima para medir a vazão',
    description: 'Meses em que o poço operou menos que isso do tempo ficam fora da curva e não geram desvio de vazão: a produção por dia produzido fica instável demais. As horas paradas continuam contando na perda.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 25,
    min: 1,
    max: 100,
    step: 1,
  },
  {
    key: 'trendAlert',
    label: 'Declínio mensal para o motivo "curva"',
    description: 'Curva de declínio com queda a partir deste percentual ao mês aparece como motivo. Não muda a situação.',
    group: 'advanced',
    section: 'calculation',
    unit: 'percent',
    type: 'number',
    default: 3,
    min: 0.1,
    max: 50,
    step: 0.1,
  },

  // 4. Poços parados (não mudam a fila de investigação)
  {
    key: 'idleMonths',
    label: 'Meses sem produzir para contar como parado',
    description: 'Poço que já produziu e está há pelo menos este tanto de meses seguidos sem petróleo entra em Poços parados. Um mês só costuma ser intervenção rápida.',
    group: 'idle',
    unit: 'months',
    type: 'number',
    default: 2,
    min: 1,
    max: 11,
    step: 1,
    integer: true,
  },
  {
    key: 'idleRadiusKm',
    label: 'Raio do vizinho',
    description: 'Vizinho de um poço parado está no mesmo campo ou a até esta distância dele, e produziu no último mês do banco.',
    group: 'idle',
    unit: 'km',
    type: 'number',
    default: 3,
    min: 0.5,
    max: 10,
    step: 0.5,
  },
  {
    key: 'idleDepthBand',
    label: 'Faixa de profundidade do vizinho',
    description: 'Vizinho tem profundidade até este percentual acima ou abaixo da do poço parado. Sem profundidade de um dos dois, o filtro não se aplica.',
    group: 'idle',
    unit: 'percent',
    type: 'number',
    default: 30,
    min: 5,
    max: 100,
    step: 5,
  },
  {
    key: 'idleRegistryDiscount',
    label: 'Desconto da estimativa sem histórico',
    description: 'Poço fechado na Tabela de Poços da ANP e sem produção no banco: a estimativa é a vazão dos vizinhos (25% a 75%) com este desconto, porque não sabemos quanto ele produzia.',
    group: 'idle',
    unit: 'percent',
    type: 'number',
    default: 50,
    min: 0,
    max: 90,
    step: 5,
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
    label: 'Variação abaixo dos parecidos em destaque',
    description: 'No detalhe do poço, a "Variação no mês" fica âmbar quando o poço variou este tanto de pontos abaixo dos poços parecidos.',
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
