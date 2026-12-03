/**
 * Motor dos poços parados: funções puras, sem banco e sem HTTP.
 *
 * - Parado: poço que já produziu e está há `idleMonths` meses ou mais sem petróleo (RN-80).
 * - Vizinho: produziu no mês de referência, está no mesmo campo ou dentro do raio, com profundidade parecida (RN-82).
 * - Sinais da parada: o que os meses antes da parada mostram. São hipóteses, não diagnóstico (RN-86).
 * Regras explicadas em docs/regras-de-negocio.md, seção 11.
 */
import type { RegistryEntry } from '../locations/locations.repository.ts'
import { bswOf, uptimeOf } from '../production/production.metrics.ts'
import { median, monthNumber, rateOf, type AnpWell, type Dataset } from '../queue/queue.engine.ts'

export interface IdleParams {
  /** Meses seguidos sem petróleo para o poço contar como parado. */
  idleMonths: number
  radiusKm: number
  /** Faixa de profundidade do vizinho, em fração (0,3 = ±30%). */
  depthBand: number
  /** Desconto da estimativa da camada "só cadastro", em fração. */
  registryDiscount: number
  rateMinUptime: number
  minPeers: number
  barrelPrice: number
}

export type IdleLayer = 'history' | 'registry'
export type IdleConfidence = 'alta' | 'média' | 'baixa'

/** Mais vizinhos que isso não mudam a estatística e só pesam na resposta. */
export const MAX_PEERS = 20
/** Tamanho da célula da grade espacial, em graus (≈ 11 km): o raio máximo do parâmetro cabe numa vizinhança 3×3. */
const CELL = 0.1

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim()
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Situações da Tabela de Poços da ANP que tiram o poço da caça (RN-81). Comparadas sem acento. */
export const EXCLUDED_SITUATIONS = [
  'ARRASADO',
  'ABANDONADO PERMANENTEMENTE',
  'ABANDONADO AGUARDANDO ABANDONO DEFINITIVO/ARRASAMENTO',
  'ABANDONADO POR LOGISTICA EXPLORATORIA',
  'DEVOLVIDO',
  'INJETANDO',
  'PRODUZINDO E INJETANDO',
  'CEDIDO PARA A CAPTACAO DE AGUA',
  'OPERANDO PARA CAPTACAO DE AGUA',
  'OPERANDO PARA DESCARTE',
]

/** Situações que entram na camada "só cadastro" (poço fechado sem produção no banco). */
export const REGISTRY_SITUATIONS = [
  'FECHADO',
  'ABANDONADO TEMPORARIAMENTE COM MONITORAMENTO',
  'ABANDONADO TEMPORARIAMENTE SEM MONITORAMENTO',
  'ABANDONADO/PARADO AGUARDANDO INTERVENCAO PARA AVALIACAO, COMPLETACAO OU RESTAURACAO',
  'EM INTERVENCAO',
]

/** Motivo pelo qual o cadastro tira o poço da caça; null se ele pode entrar. */
export function exclusionOf(r: RegistryEntry | undefined): string | null {
  if (!r) return null
  const situation = plain(r.situation)
  if (EXCLUDED_SITUATIONS.includes(situation)) return `situação "${r.situation}" na Tabela de Poços da ANP`
  const reclass = plain(r.reclassification)
  if (reclass.includes('SECO')) return 'poço seco'
  if (plain(r.category) === 'INJECAO' || reclass.startsWith('INJECAO')) return 'poço de injeção'
  return null
}

/** Poço do cadastro que entra na camada "só cadastro" (não precisa olhar a produção: isso é feito por quem chama). */
export function isRegistryCandidate(r: RegistryEntry): boolean {
  if (r.onshore === false || !r.field) return false
  if (!REGISTRY_SITUATIONS.includes(plain(r.situation))) return false
  if (exclusionOf(r)) return false
  return plain(r.reclassification).includes('PETROLEO')
}

// ── Lugar do poço ────────────────────────────────────────────────────────────

/** Onde o poço está e o que a comparação precisa dele. */
export interface Site {
  id: string
  field: string
  fields: string[]
  latitude: number | null
  longitude: number | null
  depth: number | null
  formation: string
}

export function siteOfWell(w: AnpWell, reg: RegistryEntry | undefined): Site {
  return {
    id: w.id,
    field: w.field,
    fields: w.fields.length ? w.fields : [w.field],
    latitude: reg?.latitude ?? null,
    longitude: reg?.longitude ?? null,
    depth: reg?.depth ?? null,
    formation: reg?.formation ?? '',
  }
}

export function siteOfRegistry(r: RegistryEntry): Site {
  return { id: r.name, field: r.field, fields: [r.field], latitude: r.latitude, longitude: r.longitude, depth: r.depth, formation: r.formation }
}

/** Distância em km entre dois pontos (haversine). */
export function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const rad = Math.PI / 180
  const dLat = (bLat - aLat) * rad
  const dLon = (bLon - aLon) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)))
}

// ── Vizinhos ─────────────────────────────────────────────────────────────────

export interface Neighbor {
  well: AnpWell
  site: Site
  /** null quando um dos dois poços não tem coordenada (vizinho pelo campo). */
  distanceKm: number | null
  sameField: boolean
  sameFormation: boolean
  /** Vazão por dia produzido no mês de referência; null se o poço operou pouco demais para medir. */
  rate: number | null
  petroleum: number
}

interface Producer {
  well: AnpWell
  site: Site
  rate: number | null
  petroleum: number
}

/**
 * Busca de vizinhos por mês de referência. Para cada mês, monta uma vez a lista de poços produzindo,
 * agrupada por campo e numa grade espacial, e responde a cada poço sem percorrer todos.
 */
export function createNeighborFinder(dataset: Dataset, sites: Map<string, Site>, p: IdleParams) {
  const byIndex = new Map<number, { byField: Map<string, Producer[]>; grid: Map<string, Producer[]> }>()

  function indexAt(k: number) {
    let idx = byIndex.get(k)
    if (idx) return idx
    const period = dataset.periods[k]!
    const byField = new Map<string, Producer[]>()
    const grid = new Map<string, Producer[]>()
    for (const w of dataset.wells) {
      const m = w.months[period]
      if (!m || m.petroleum <= 0) continue
      const site = sites.get(w.id)!
      const r = rateOf(m, period)
      const producer: Producer = { well: w, site, rate: r && r.uptime >= p.rateMinUptime ? r.rate : null, petroleum: m.petroleum }
      for (const f of site.fields) {
        let list = byField.get(f)
        if (!list) byField.set(f, (list = []))
        list.push(producer)
      }
      if (site.latitude !== null && site.longitude !== null) {
        const key = `${Math.floor(site.latitude / CELL)}:${Math.floor(site.longitude / CELL)}`
        let list = grid.get(key)
        if (!list) grid.set(key, (list = []))
        list.push(producer)
      }
    }
    idx = { byField, grid }
    byIndex.set(k, idx)
    return idx
  }

  return {
    /** Vizinhos de `target` no mês de índice `k`, do mais parecido ao menos: mesma formação primeiro, depois a distância. */
    find(target: Site, k: number): Neighbor[] {
      const { byField, grid } = indexAt(k)
      const candidates = new Set<Producer>()
      for (const f of target.fields) for (const c of byField.get(f) ?? []) candidates.add(c)
      const hasPoint = target.latitude !== null && target.longitude !== null
      if (hasPoint) {
        const ci = Math.floor(target.latitude! / CELL)
        const cj = Math.floor(target.longitude! / CELL)
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const c of grid.get(`${ci + a}:${cj + b}`) ?? []) candidates.add(c)
      }
      const targetFormation = plain(target.formation)
      const out: Neighbor[] = []
      for (const c of candidates) {
        if (c.well.id === target.id) continue
        const distance = hasPoint && c.site.latitude !== null && c.site.longitude !== null ? distanceKm(target.latitude!, target.longitude!, c.site.latitude, c.site.longitude) : null
        const sameField = c.site.fields.some((f) => target.fields.includes(f))
        if (!sameField && (distance === null || distance > p.radiusKm)) continue
        if (target.depth !== null && c.site.depth !== null && Math.abs(c.site.depth - target.depth) > p.depthBand * target.depth) continue
        out.push({
          well: c.well,
          site: c.site,
          distanceKm: distance,
          sameField,
          sameFormation: !!targetFormation && plain(c.site.formation) === targetFormation,
          rate: c.rate,
          petroleum: c.petroleum,
        })
      }
      out.sort(
        (a, b) =>
          Number(b.sameFormation) - Number(a.sameFormation) ||
          (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity) ||
          a.well.id.localeCompare(b.well.id),
      )
      return out.slice(0, MAX_PEERS)
    },
  }
}

// ── A parada ─────────────────────────────────────────────────────────────────

export interface StopInfo {
  /** Índice (em periods) do último mês com produção. */
  lastIndex: number
  lastPeriod: string
  /** Meses de calendário desde o último mês com produção até o mês de referência. */
  monthsIdle: number
  /** Vazão por dia produzido antes de parar (último mês válido até 2 meses antes da parada). */
  preRate: number
  /**
   * 'partial': nenhum mês até 2 meses antes da parada operou o mínimo. A vazão vem da maior média do mês corrido
   * nesses meses, limitada pela vazão do último mês válido mais antigo, se houver.
   */
  preRateSource: 'valid' | 'partial'
  preUptime: number
  preBsw: number | null
  /** log(vazão do último mês válido ÷ vazão 2 a 4 meses antes). Negativo = caindo. 0 sem dado. */
  preTrend: number
  /** BSW do último mês com produção menos o de 2 a 4 meses antes. */
  bswRise: number
  /** Tempo produzindo do mês anterior à parada menos o do último mês. */
  uptimeDrop: number
  /** Meses com produção no banco até a parada. */
  history: number
}

const uptimeAt = (w: AnpWell, period: string) => {
  const m = w.months[period]
  return m && m.petroleum > 0 ? (m.hours > 0 ? uptimeOf(m.hours, period) : 1) : 0
}

/**
 * A parada do poço vista do mês de índice `k`; null se ele produziu petróleo ou gás em `k`, nunca produziu petróleo
 * ou parou há pouco. Poço que só entrega gás no mês está produzindo, não parado.
 */
export function stopAt(w: AnpWell, periods: string[], k: number, p: IdleParams): StopInfo | null {
  const mk = w.months[periods[k]!]
  if ((mk?.petroleum ?? 0) > 0 || (mk?.gasTotal ?? 0) > 0) return null
  let j = -1
  for (let i = k - 1; i >= 0; i--)
    if ((w.months[periods[i]!]?.petroleum ?? 0) > 0) {
      j = i
      break
    }
  if (j < 0) return null
  const monthsIdle = monthNumber(periods[k]!) - monthNumber(periods[j]!)
  if (monthsIdle < p.idleMonths) return null

  const valid: { i: number; rate: number }[] = []
  let history = 0
  for (let i = 0; i <= j; i++) {
    const r = rateOf(w.months[periods[i]!], periods[i]!)
    if (r) history++
    if (r && r.uptime >= p.rateMinUptime) valid.push({ i, rate: r.rate })
  }
  const last = valid.at(-1)
  const recent = last && monthNumber(periods[j]!) - monthNumber(periods[last.i]!) <= 2 ? last : undefined
  // Sem mês válido recente: a maior média do mês corrido (sem normalizar pelas horas) entre os meses com produção até
  // 2 meses antes da parada. Um teste de poucas horas normalizado viraria uma vazão enorme: 1 bbl/dia em 4 horas = 186
  // bbl por dia produzido. Um mês válido mais antigo só serve de teto: o poço pode ter caído muito desde então
  // (ex.: 196 bbl/d em nov e 2 a 4 bbl/d nos meses antes de parar).
  let calendar = 0
  for (let i = j; i >= 0 && monthNumber(periods[j]!) - monthNumber(periods[i]!) <= 2; i--) calendar = Math.max(calendar, w.months[periods[i]!]?.petroleum ?? 0)
  const preRate = recent?.rate ?? (last ? Math.min(last.rate, calendar) : calendar)
  const earlier = recent ? valid.filter((v) => monthNumber(periods[recent.i]!) - monthNumber(periods[v.i]!) >= 2).at(-1) : undefined
  const preTrend = recent && earlier && monthNumber(periods[recent.i]!) - monthNumber(periods[earlier.i]!) <= 4 ? clamp(Math.log(recent.rate / earlier.rate), -1.5, 1.5) : 0

  const mj = w.months[periods[j]!]!
  const preBsw = bswOf(mj.petroleum, mj.water)
  let bswRise = 0
  for (let i = j - 2; i >= Math.max(0, j - 4); i--) {
    const m = w.months[periods[i]!]
    const b = m ? bswOf(m.petroleum, m.water) : null
    if (b !== null && preBsw !== null) {
      bswRise = clamp(preBsw - b, -1, 1)
      break
    }
  }
  const preUptime = uptimeAt(w, periods[j]!)
  const before = j > 0 && monthNumber(periods[j]!) - monthNumber(periods[j - 1]!) === 1 ? uptimeAt(w, periods[j - 1]!) : preUptime
  return {
    lastIndex: j,
    lastPeriod: periods[j]!,
    monthsIdle,
    preRate,
    preRateSource: recent ? 'valid' : 'partial',
    preUptime,
    preBsw,
    preTrend,
    bswRise,
    uptimeDrop: clamp(before - preUptime, -1, 1),
    history,
  }
}

// ── O que os vizinhos mostram ────────────────────────────────────────────────

export interface PeerStats {
  count: number
  sameFormation: number
  /** Vizinhos da mesma formação com vazão medida: só eles sobem a confiança. */
  sameFormationRated: number
  /** Vazões por dia produzido dos vizinhos no mês de referência (só os medidos). */
  rates: number[]
  medianRate: number | null
  /** Mediana de log(vazão no mês de referência ÷ vazão no mês da parada) dos vizinhos com os dois meses. */
  shift: number | null
}

export function peerStats(neighbors: Neighbor[], periods: string[], stopIndex: number | null, p: IdleParams): PeerStats {
  const rates = neighbors.map((n) => n.rate).filter((r): r is number => r !== null)
  const shifts: number[] = []
  if (stopIndex !== null)
    for (const n of neighbors) {
      const before = rateOf(n.well.months[periods[stopIndex]!], periods[stopIndex]!)
      if (n.rate !== null && before && before.uptime >= p.rateMinUptime) shifts.push(Math.log(n.rate / before.rate))
    }
  const shift = median(shifts)
  return {
    count: neighbors.length,
    sameFormation: neighbors.filter((n) => n.sameFormation).length,
    sameFormationRated: neighbors.filter((n) => n.sameFormation && n.rate !== null).length,
    rates,
    medianRate: median(rates),
    shift: shift === null ? null : clamp(shift, -1.5, 1.5),
  }
}

// ── Sinais para o modelo ─────────────────────────────────────────────────────

export const FEATURES = [
  { key: 'idle', label: 'Meses parado' },
  { key: 'size', label: 'Vazão antes de parar' },
  { key: 'trend', label: 'Vazão subindo ou caindo antes de parar' },
  { key: 'bsw', label: 'Água no fluido antes de parar' },
  { key: 'bswRise', label: 'Água subindo antes de parar' },
  { key: 'uptime', label: 'Operação no último mês produzido' },
  { key: 'uptimeDrop', label: 'Horas caindo antes de parar' },
  { key: 'peerShift', label: 'Variação dos vizinhos enquanto o poço estava parado' },
  { key: 'peerLevel', label: 'Vazão dos vizinhos frente à do poço' },
  { key: 'peers', label: 'Vizinhos produzindo' },
  { key: 'history', label: 'Meses produzidos no banco' },
] as const

export type FeatureKey = (typeof FEATURES)[number]['key']

export function featuresOf(stop: StopInfo, peers: PeerStats): number[] {
  const values: Record<FeatureKey, number> = {
    idle: Math.log(stop.monthsIdle),
    size: Math.log1p(stop.preRate),
    trend: stop.preTrend,
    bsw: stop.preBsw ?? 0,
    bswRise: stop.bswRise,
    uptime: stop.preUptime,
    uptimeDrop: stop.uptimeDrop,
    peerShift: peers.shift ?? 0,
    peerLevel: peers.medianRate !== null && stop.preRate > 0 ? clamp(Math.log(peers.medianRate / stop.preRate), -3, 3) : 0,
    peers: Math.log1p(peers.count),
    history: Math.log1p(stop.history),
  }
  return FEATURES.map((f) => values[f.key])
}

/** Limites do alvo do modelo, log(vazão na volta ÷ vazão antes de parar): de 1/20 a 7×. */
export const TARGET_MIN = -3
export const TARGET_MAX = 2

export interface ReturnEvent {
  well: AnpWell
  stop: StopInfo
  /** Índice do mês de referência (o último mês parado, logo antes da volta). */
  refIndex: number
  /** Mês em que o poço voltou a produzir. */
  returnPeriod: string
  returnRate: number
  /** log(vazão na volta ÷ vazão antes de parar), limitado. */
  y: number
}

/**
 * Casos reais de poço que ficou parado e voltou a produzir: a base de treino do modelo (RN-84).
 * Entram só os casos com vazão de antes medida (mês válido até 2 meses antes da parada). A vazão na volta é a do mês da volta, ou a do mês seguinte quando o da volta operou pouco demais para medir.
 */
export function returnEvents(dataset: Dataset, p: IdleParams): ReturnEvent[] {
  const { periods } = dataset
  const out: ReturnEvent[] = []
  for (const w of dataset.wells) {
    for (let i = 1; i < periods.length; i++) {
      if ((w.months[periods[i]!]?.petroleum ?? 0) <= 0) continue
      if ((w.months[periods[i - 1]!]?.petroleum ?? 0) > 0) continue
      if (monthNumber(periods[i]!) - monthNumber(periods[i - 1]!) !== 1) continue
      const stop = stopAt(w, periods, i - 1, p)
      // Sem mês válido recente antes da parada, a vazão de antes não é comparável com a da volta: fica fora do treino.
      if (!stop || stop.preRateSource !== 'valid') continue
      let r = rateOf(w.months[periods[i]!], periods[i]!)
      if (r && r.uptime < p.rateMinUptime) {
        const next = i + 1 < periods.length ? rateOf(w.months[periods[i + 1]!], periods[i + 1]!) : null
        r = next && next.uptime >= p.rateMinUptime ? next : null
      }
      if (!r) continue
      out.push({ well: w, stop, refIndex: i - 1, returnPeriod: periods[i]!, returnRate: r.rate, y: clamp(Math.log(r.rate / stop.preRate), TARGET_MIN, TARGET_MAX) })
    }
  }
  return out
}

// ── Confiança e sinais da parada ─────────────────────────────────────────────

const LEVELS: IdleConfidence[] = ['baixa', 'média', 'alta']
export const CONFIDENCE_WEIGHT: Record<IdleConfidence, number> = { alta: 1, média: 0.75, baixa: 0.5 }

/** Confiança da camada "com histórico" (RN-85). Devolve o nível e por quê, em frases curtas. */
export function confidenceOf(peers: PeerStats, registered: boolean, preRateSource: StopInfo['preRateSource'], p: IdleParams): { level: IdleConfidence; reasons: string[] } {
  let level = peers.rates.length >= p.minPeers ? 2 : peers.rates.length >= 1 ? 1 : 0
  const reasons: string[] = []
  if (peers.rates.length >= p.minPeers) reasons.push(`${peers.rates.length} vizinhos produzindo para comparar`)
  else if (peers.rates.length) reasons.push(`só ${peers.rates.length} ${peers.rates.length === 1 ? 'vizinho produzindo' : 'vizinhos produzindo'} para comparar`)
  else reasons.push('nenhum vizinho produzindo para comparar')
  if (peers.sameFormationRated > 0) {
    if (level < 2) level++
    reasons.push('vizinho produzindo na mesma formação geológica')
  }
  if (!registered) {
    level = Math.max(0, level - 1)
    reasons.push('sem cadastro na Tabela de Poços da ANP: vizinhos só do mesmo campo')
  }
  if (preRateSource === 'partial') {
    level = Math.max(0, level - 1)
    reasons.push('os últimos meses antes da parada operaram pouco: a vazão de antes é incerta')
  }
  return { level: LEVELS[level]!, reasons }
}

export interface StopSignal {
  kind: 'water' | 'downtime' | 'decline' | 'collective' | 'short'
  text: string
}

/**
 * Hipóteses sobre o motivo da parada, a partir de sinais objetivos dos meses antes dela (RN-86).
 * `collective`: quantos poços da mesma operadora e do mesmo campo pararam no mesmo mês.
 */
export function stopSignals(stop: StopInfo, collective: number): StopSignal[] {
  const out: StopSignal[] = []
  const pct = (v: number) => `${Math.round(v * 100)}%`
  if (stop.preBsw !== null && stop.bswRise >= 0.05)
    out.push({ kind: 'water', text: `Água subindo antes de parar: BSW foi a ${pct(stop.preBsw)}, ${Math.round(stop.bswRise * 100)} pontos acima de poucos meses antes. Hipótese: produção de água limitando a elevação.` })
  else if (stop.preBsw !== null && stop.preBsw >= 0.9)
    out.push({ kind: 'water', text: `Muita água antes de parar: BSW de ${pct(stop.preBsw)}. Hipótese: parada por custo de tratamento de água.` })
  if (stop.uptimeDrop >= 0.2 || stop.preUptime < 0.5)
    out.push({ kind: 'downtime', text: `Horas caindo antes de parar: operou ${pct(stop.preUptime)} do último mês. Hipótese: falha de equipamento de elevação ou de superfície.` })
  if (stop.preTrend <= -0.15)
    out.push({ kind: 'decline', text: `Vazão caindo antes de parar: ${pct(1 - Math.exp(stop.preTrend))} a menos em poucos meses. Hipótese: dano à formação ou queda de pressão.` })
  if (collective >= 3)
    out.push({ kind: 'collective', text: `${collective} poços da mesma operadora no mesmo campo pararam no mesmo mês. Hipótese: causa comum de superfície (estação, linha, contrato), e não do poço.` })
  if (stop.history <= 2)
    out.push({ kind: 'short', text: 'Produziu poucos meses no período: histórico curto para entender a parada.' })
  return out
}

/** Percentil por posição numa lista ordenada (mesmo critério do radar). */
export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return 0
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (pos - lo)
}

