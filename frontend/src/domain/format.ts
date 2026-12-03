export const fmt = (n: number, d = 0) =>
  n.toLocaleString('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d })
export const money = (n: number) => 'R$ ' + fmt(n)
export const moneyShort = (n: number) =>
  n >= 1e6 ? 'R$ ' + fmt(n / 1e6, 1) + ' mi' : n >= 1e4 ? 'R$ ' + fmt(n / 1e3) + ' mil' : money(n)
export const pct = (n: number) => (n > 0 ? '+' : '') + fmt(n * 100, 1) + '%'
export const share = (n: number | null, d = 0) => (n === null ? '—' : fmt(n * 100, d) + '%')
export const bbl = (n: number, d = 1) => fmt(n, n >= 100 ? 0 : d)

export const monthLabel = (period: string) =>
  new Date(period + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })

export const monthTitle = (period: string) => {
  const s = monthLabel(period)
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const monthShort = (period: string) =>
  new Date(period + '-15T12:00:00')
    .toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
    .replace('. de ', '/')
    .replace('.', '')
    .replace(' de ', '/')

export const daysIn = (period: string) => new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0).getDate()

export const fileSize = (b: number) => (b < 1024 ? `${b} B` : b < 1024 ** 2 ? `${fmt(b / 1024, 1)} KB` : `${fmt(b / 1024 ** 2, 1)} MB`)

/** Só o mês abreviado ("out"), para eixos de gráfico. */
export const monthTiny = (period: string) =>
  new Date(period + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')
