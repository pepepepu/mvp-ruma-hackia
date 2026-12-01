/**
 * Métricas derivadas, calculadas na leitura (não ficam gravadas).
 * Mesmas fórmulas do frontend (src/domain/analysis.ts). Detalhes em docs/regras-de-negocio.md.
 */

/** Dias do mês de um período AAAA-MM. */
export const daysInPeriod = (period: string) =>
  new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)), 0).getDate()

/** Fração do mês em que o poço produziu: horas ÷ (dias do mês × 24), limitada entre 0 e 1. */
export const uptimeOf = (hours: number, period: string) => Math.min(1, Math.max(0, hours / (daysInPeriod(period) * 24)))

/** BSW: fração de água no fluido produzido. Sem fluido nenhum, não há BSW (null). */
export const bswOf = (petroleum: number, water: number) => (petroleum + water > 0 ? water / (petroleum + water) : null)

/** Arredonda para evitar ruído de ponto flutuante nas respostas (ex.: 0.30000000000000004). */
export const round = (n: number, digits = 6) => Math.round(n * 10 ** digits) / 10 ** digits
