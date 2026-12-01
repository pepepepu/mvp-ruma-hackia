import { describe, expect, it } from 'vitest'
import { findTopic, HELP_TOPICS, normalize, STARTER_TOPICS, topicById } from './help'

describe('ajuda (manual sem IA)', () => {
  it('normaliza acentos e pontuação', () => {
    expect(normalize('Como É calculada a Fila?')).toBe('como e calculada a fila')
  })

  it.each([
    ['como importo minha planilha?', 'import'],
    ['qual o formato das colunas do csv', 'csv'],
    ['onde pego os dados da ANP', 'anp'],
    ['como a fila é calculada', 'method'],
    ['o que é a sombra', 'shadow'],
    ['quero marcar uma visita', 'visit'],
    ['como desfaço uma decisão', 'dismiss'],
    ['gerar pdf pro gestor', 'report'],
    ['modo escuro', 'theme'],
    ['como calcula a perda em reais', 'loss'],
    ['importando arquivo', 'import'],
  ])('"%s" → %s', (q, id) => {
    expect(findTopic(q)?.id).toBe(id)
  })

  it('não inventa resposta para pergunta sem relação', () => {
    expect(findTopic('qual a previsão do tempo amanhã')).toBeUndefined()
  })

  it('tópicos iniciais existem e ids são únicos', () => {
    expect(STARTER_TOPICS.every((id) => topicById(id))).toBe(true)
    expect(new Set(HELP_TOPICS.map((t) => t.id)).size).toBe(HELP_TOPICS.length)
  })
})
