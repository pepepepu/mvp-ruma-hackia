import type { ExpectedSource, PeerCriterion } from '../api/types'
import { bbl } from './format'

interface PeerDefinition {
  criterion: PeerCriterion | null
  rateMin: number | null
  rateMax: number | null
}

/**
 * Frase que define os poços parecidos usados na comparação (RN-51 do backend).
 * Ex.: "Outras operadoras na bacia Recôncavo, com vazão entre 12,5 e 49,9 bbl por dia produzido."
 */
export function peerCriterionText(p: PeerDefinition, basin: string, state: string): string {
  const band = p.rateMin !== null && p.rateMax !== null ? `, com vazão entre ${bbl(p.rateMin)} e ${bbl(p.rateMax)} bbl por dia produzido` : ''
  switch (p.criterion) {
    case 'basin-band':
      return `Outras operadoras na bacia ${basin}${band}.`
    case 'basin':
      return `Outras operadoras na bacia ${basin}, de qualquer vazão: havia poucos poços na faixa de vazão.`
    case 'state-band':
      return `Outras operadoras no estado ${state}${band}: havia poucos poços na bacia.`
    case 'state':
      return `Outras operadoras no estado ${state}, de qualquer vazão: havia poucos poços na bacia e na faixa.`
    default:
      return 'Nenhum poço de outra operadora para comparar.'
  }
}

/** De onde vem a vazão esperada, em uma frase. */
export const EXPECTED_SOURCE_TEXT: Record<ExpectedSource, string> = {
  curve: 'Curva de declínio do próprio poço',
  previous: 'Histórico curto para a curva: último mês válido corrigido pela variação dos poços parecidos',
  current: 'Sem produção no mês anterior: só as horas paradas contam como perda',
  typical: 'Curva-tipo dos poços parecidos com a mesma idade, a partir do pico do poço',
}
