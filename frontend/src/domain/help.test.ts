import { describe, expect, it } from 'vitest'
// Fonte única no backend: o teste garante que a cópia do frontend não diverge dela.
import { HELP_TOPICS, STARTER_TOPICS as BACKEND_STARTERS } from '../../../backend/src/modules/help/help.dataset.ts'
import { findTopic as backendFindTopic } from '../../../backend/src/modules/help/help.matcher.ts'
import { asksForData, findTopic, normalize, paragraphsOf, STARTER_FALLBACK, STARTER_TOPICS } from './help'

describe('ajuda (frontend)', () => {
  it('normaliza acentos e pontuação', () => {
    expect(normalize('Como É calculada a Fila?')).toBe('como e calculada a fila')
  })

  it('perguntas iniciais iguais às do backend, inclusive o conteúdo', () => {
    expect(STARTER_TOPICS).toEqual(BACKEND_STARTERS)
    expect(STARTER_FALLBACK.map((t) => t.id)).toEqual(STARTER_TOPICS)
    for (const t of STARTER_FALLBACK) expect(t).toEqual(HELP_TOPICS.find((x) => x.id === t.id))
  })

  it.each([
    'como importo minha planilha?',
    'qual o formato das colunas do csv',
    'como a fila é calculada',
    'o que é confiança baixa',
    'quais poços têm o maior R$ em risco?',
    'qual o desvio do 7-BA-463D-BA?',
    'qual a previsão do tempo amanhã',
    'modo escuro',
    'como funciona o desempate',
    'o que é vazão por dia produzido',
    'Como o radar escolhe os poços em risco?',
  ])('mesmo resultado do matcher do backend: "%s"', (q) => {
    expect(findTopic(q, HELP_TOPICS)?.id).toBe(backendFindTopic(q, HELP_TOPICS)?.id)
  })

  it('pergunta de dados vai para o assistente', () => {
    expect(asksForData('quantos poços estão em Investigar?')).toBe(true)
    expect(findTopic('quantos poços estão em Investigar?', HELP_TOPICS)).toBeUndefined()
  })

  it('texto da IA vira parágrafos sem markdown', () => {
    expect(paragraphsOf('**Vazão** caiu.\n\n## Motivo\nÁgua `alta`.')).toEqual(['Vazão caiu.', 'Motivo\nÁgua alta.'])
  })
})
