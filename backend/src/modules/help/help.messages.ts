/**
 * Mensagens fixas da ajuda. Quando a IA recusa, não tem dados ou falha, o usuário recebe um destes textos,
 * nunca a redação do modelo: a recusa é decidida pelo backend.
 */
export const HELP_MESSAGES = {
  outOfScope:
    'Essa pergunta está fora do escopo do assistente do Ruma. Posso ajudar com o método da fila (vazão por dia produzido, curva de declínio, poços parecidos, R$ em risco), com os dados da ANP e com os números da operadora selecionada.',
  noData:
    'Não tenho dados suficientes para responder isso com segurança. Consulto o mês mais recente da fila, os 10 primeiros poços da operadora selecionada e os poços citados pelo código ANP (ex.: 7-CER-36D-BA). Reformule a pergunta ou confira direto na Fila de investigação.',
  noOperator:
    'Para responder com números, selecione sua operadora em Dados e fontes. Sem ela, consigo explicar apenas os conceitos do método da fila.',
  unavailable: 'O assistente está indisponível no momento. Tente novamente em alguns instantes.',
  rateLimited: 'Muitas perguntas em sequência. Aguarde um instante e tente novamente.',
} as const
