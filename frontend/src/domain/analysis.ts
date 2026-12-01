/**
 * Parâmetros da fila de investigação, exibidos no painel "Como a fila é calculada".
 *
 * O cálculo em si acontece no backend (backend/src/modules/queue/queue.engine.ts), que é a fonte de verdade.
 * Se um valor mudar lá, atualize aqui também.
 */
export const BARREL_BRL = 517
export const INVESTIGATE_THRESHOLD = -0.1
export const OBSERVE_THRESHOLD = -0.035
export const UPTIME_INVESTIGATE = 0.5
export const UPTIME_GAP = 0.2
export const DOWNTIME_CAP = 3
