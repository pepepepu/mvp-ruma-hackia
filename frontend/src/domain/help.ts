import { ANP_CDP_URL } from './anp'

export type HelpAction =
  | { kind: 'route'; label: string; to: string }
  | { kind: 'link'; label: string; href: string }
  | { kind: 'panel'; label: string; panel: 'method' }

export interface HelpTopic {
  id: string
  question: string
  keywords: string[]
  answer: string[]
  action?: HelpAction
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'import',
    question: 'Como importo os dados?',
    keywords: ['importar', 'importo', 'importacao', 'base', 'carregar', 'subir', 'enviar', 'upload', 'anexar', 'arquivo', 'planilha', 'colar', 'meses'],
    answer: [
      'Abra Dados e fontes e arraste os CSVs exportados da ANP para a área tracejada. Pode anexar vários meses de uma vez, um arquivo por mês. Os arquivos vão para o servidor do Ruma e ficam disponíveis para toda a equipe.',
      'Ao importar, a fila é recalculada na hora. Se você importar de novo um mês que já existe, ele é substituído; os outros meses e as decisões continuam.',
    ],
    action: { kind: 'route', label: 'Ir para Dados e fontes', to: '/dados' },
  },
  {
    id: 'csv',
    question: 'Qual arquivo da ANP eu uso?',
    keywords: ['formato', 'csv', 'coluna', 'colunas', 'modelo', 'cabecalho', 'layout', 'erro', 'arquivo errado'],
    answer: [
      'Use a exportação da Consulta Produção por Poço, sem editar: separada por ponto e vírgula, com colunas como Nome Poço ANP, Operador, Campo, Período, Petróleo (bbl/dia), Água (bbl/dia) e Tempo de Produção.',
      'O Ruma reconhece os acentos e os números no formato brasileiro. Se faltar alguma coluna obrigatória, o aviso diz qual é.',
    ],
    action: { kind: 'link', label: 'Abrir consulta da ANP', href: ANP_CDP_URL },
  },
  {
    id: 'anp',
    question: 'Onde consigo os dados da ANP?',
    keywords: ['anp', 'dados publicos', 'cdp', 'onde consigo', 'fonte', 'origem', 'gov', 'baixar dados', 'producao por poco'],
    answer: [
      'A produção por poço de 2023 em diante está no Painel de Dados (CDP) da ANP, em Consulta Produção por Poço. Filtre o ambiente Terra e o período, resolva a verificação e use "Exportar p/ csv".',
      'A ANP publica com cerca de 2 meses de atraso, então a competência mais recente costuma ser a de dois meses atrás.',
    ],
    action: { kind: 'link', label: 'Abrir consulta da ANP', href: ANP_CDP_URL },
  },
  {
    id: 'method',
    question: 'Como a fila é calculada?',
    keywords: ['calculo', 'calculada', 'fila', 'ordem', 'ordenada', 'prioridade', 'ranking', 'metodologia', 'como funciona'],
    answer: [
      'Para cada poço da sua operadora, o Ruma calcula quanto ele deveria ter produzido no mês: o mês anterior corrigido pela tendência do próprio poço e pela variação dos vizinhos da bacia.',
      'Com um único mês importado, o Ruma olha o tempo parado além do normal da bacia. A fila vai da maior para a menor perda estimada.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'shadow',
    question: 'O que é o esperado?',
    keywords: ['esperado', 'esperada', 'sombra', 'tracejada', 'linha tracejada', 'projecao', 'tendencia'],
    answer: [
      'É a produção que o poço deveria ter no mês se nada de anormal tivesse acontecido. No gráfico do detalhe, é o ponto tracejado; a linha cheia é a produção real.',
      'Ele só aparece quando há pelo menos dois meses importados.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'status',
    question: 'O que significa Investigar, Observar e Pode esperar?',
    keywords: ['investigar', 'observar', 'pode esperar', 'situacao', 'status', 'alerta', 'cor', 'significa', 'limite'],
    answer: [
      'Investigar: produção {investigateDrop} ou mais abaixo do esperado, poço que parou, ou que operou menos de {uptimeInvestigate} do mês ficando {uptimeGap} abaixo da bacia (com perda). Observar: entre {observeDrop} e {investigateDrop} abaixo, ou tempo produzindo {uptimeGap} abaixo da bacia. Pode esperar: dentro do esperado.',
      'Esses limites podem ser ajustados pela equipe em Parâmetros.',
      'Depois que você registra uma decisão, a situação passa a ser Visita marcada, Visitado ou Descartado.',
    ],
  },
  {
    id: 'loss',
    question: 'Como a perda estimada é calculada?',
    keywords: ['perda', 'prejuizo', 'reais', 'dinheiro', 'valor', 'barril', 'preco', '517'],
    answer: [
      'Perda = (esperado − real) × {lossDays} × {barrelPrice}. Com um só mês, a diferença vem das horas paradas além do normal da bacia.',
      'Sobre o preço: {barrelPriceNote} O preço e os dias podem ser ajustados em Parâmetros.',
    ],
  },
  {
    id: 'visit',
    question: 'Como marco uma visita a um poço?',
    keywords: ['visita', 'marcar', 'agendar', 'registrar', 'decisao', 'decidir', 'campo', 'equipe'],
    answer: [
      'Na Fila de investigação, clique no poço para abrir o detalhe e use "Marcar para visita". Você pode deixar uma observação para a equipe.',
      'Depois da visita, volte ao poço e use "Registrar visita". As decisões aparecem em Intervenções.',
    ],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'dismiss',
    question: 'Como descarto ou desfaço um alerta?',
    keywords: ['descartar', 'descarto', 'ignorar', 'desfazer', 'desfaco', 'reabrir', 'voltar', 'errei', 'cancelar'],
    answer: [
      'No detalhe do poço, "Descartar alerta" tira o poço da lista de prioridades e pede um motivo.',
      'Para voltar atrás em qualquer decisão, abra o poço e use "Reabrir alerta".',
    ],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'export',
    question: 'Como exporto a fila?',
    keywords: ['exportar', 'exporto', 'excel', 'download', 'baixar fila', 'salvar', 'planilha da fila'],
    answer: ['Na Fila de investigação, use "Exportar CSV" no topo. O arquivo traz a posição, o desvio, a perda e a situação de cada poço.'],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'report',
    question: 'Como gero um relatório em PDF?',
    keywords: ['relatorio', 'pdf', 'imprimir', 'impressao', 'resumo', 'gestor', 'diretoria'],
    answer: ['Na Fila de investigação, clique em "Gerar relatório" e depois em "Imprimir ou salvar PDF". A tela Relatórios mostra o fechamento do mês.'],
    action: { kind: 'route', label: 'Abrir relatórios', to: '/relatorios' },
  },
  {
    id: 'peers',
    question: 'O que são os vizinhos?',
    keywords: ['vizinho', 'vizinhos', 'referencia', 'comparar', 'comparacao', 'outras operadoras', 'bacia', 'pares'],
    answer: [
      'Vizinhos são os poços de outras operadoras na mesma bacia. Se eles também caíram, a queda pode ser do reservatório ou do mercado; se só o seu caiu, vale investigar.',
      'A tela Vizinhos compara o poço com a mediana da bacia e mostra as operadoras da região.',
    ],
    action: { kind: 'route', label: 'Abrir vizinhos', to: '/vizinhos' },
  },
  {
    id: 'search',
    question: 'Como encontro um poço específico?',
    keywords: ['buscar', 'busca', 'procurar', 'encontrar', 'filtrar', 'filtro', 'pesquisar', 'achar'],
    answer: ['Na tabela da fila, digite o código do poço no campo de busca e use o filtro ao lado para ver só prioritários ou uma situação específica.'],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'storage',
    question: 'Onde ficam salvos os meus dados?',
    keywords: ['salvo', 'salvos', 'armazenado', 'privacidade', 'seguro', 'servidor', 'nuvem', 'perder', 'navegador', 'apagar'],
    answer: [
      'A produção da ANP e as decisões (visitas e descartes) ficam no servidor do Ruma, então valem para toda a equipe e não se perdem ao trocar de computador.',
      'Só a escolha da operadora e do campo fica salva neste navegador.',
    ],
  },
  {
    id: 'operator',
    question: 'Como escolho a minha operadora?',
    keywords: ['operadora', 'operador', 'empresa', 'minha', 'trocar', 'campo', 'filtrar campo'],
    answer: [
      'Em Dados e fontes, no card Sua operadora, escolha a empresa e, se quiser, um campo. A fila passa a mostrar só esses poços; as outras operadoras viram vizinhos de comparação.',
    ],
    action: { kind: 'route', label: 'Ir para Dados e fontes', to: '/dados' },
  },
  {
    id: 'bsw',
    question: 'O que é BSW e tempo produzindo?',
    keywords: ['bsw', 'agua', 'corte', 'horas', 'tempo produzindo', 'parado', 'parada', 'uptime'],
    answer: [
      'BSW é a fração de água no fluido produzido: água ÷ (petróleo + água). Tempo produzindo são as horas que o poço produziu no mês, informadas à ANP, divididas pelas horas do mês.',
      'Os dois são comparados com a mediana dos vizinhos da bacia.',
    ],
  },
  {
    id: 'parameters',
    question: 'Como ajusto os limites e o preço do barril?',
    keywords: ['parametro', 'parametros', 'configurar', 'configuracao', 'ajustar', 'calibrar', 'mudar preco', 'mudar limite', 'alterar limite'],
    answer: [
      'Em Parâmetros, no menu Análise, a equipe ajusta quem vai para a investigação (hoje {investigateDrop} de queda para Investigar e {observeDrop} para Observar), o preço do barril ({barrelPrice}) e os dias da perda ({lossDays}).',
      'Antes de salvar, a tela mostra quantos poços mudariam de situação. Ao salvar, a fila é recalculada na hora para todo mundo.',
    ],
    action: { kind: 'route', label: 'Abrir Parâmetros', to: '/parametros' },
  },
  {
    id: 'theme',
    question: 'Como ativo o modo noturno?',
    keywords: ['escuro', 'noturno', 'noite', 'dark', 'tema', 'claro', 'cores'],
    answer: ['No rodapé da barra lateral há a chave "Modo noturno". A escolha fica salva para a próxima visita.'],
  },
  {
    id: 'sidebar',
    question: 'Como recolho a barra lateral?',
    keywords: ['sidebar', 'barra lateral', 'menu', 'recolher', 'esconder', 'expandir', 'atalho', 'teclado'],
    answer: ['Use o botão no rodapé da barra lateral ou o atalho Ctrl+B (⌘+B no Mac). No celular, o menu abre pelo ícone no topo.'],
  },
  {
    id: 'refresh',
    question: 'Para que serve o botão de atualizar?',
    keywords: ['atualizar', 'refresh', 'recarregar', 'atualizado'],
    answer: ['Ele relê a base salva e recalcula a fila. Para trazer um mês novo, importe o CSV da ANP em Dados e fontes.'],
  },
]

export const STARTER_TOPICS = ['import', 'anp', 'method', 'visit']

export const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export function findTopic(question: string, topics: HelpTopic[] = HELP_TOPICS): HelpTopic | undefined {
  const text = ' ' + normalize(question) + ' '
  const words = new Set(text.trim().split(' '))
  let best: HelpTopic | undefined
  let bestScore = 0
  for (const topic of topics) {
    let score = 0
    for (const raw of topic.keywords) {
      const k = normalize(raw)
      if (k.includes(' ')) score += text.includes(' ' + k + ' ') ? 3 : 0
      else if (words.has(k)) score += 2
      else if (k.length >= 5 && [...words].some((w) => w.length >= 5 && (w.startsWith(k.slice(0, 5)) && k.startsWith(w.slice(0, 5))))) score += 1
    }
    if (score > bestScore) {
      best = topic
      bestScore = score
    }
  }
  return best
}

export const topicById = (id: string) => HELP_TOPICS.find((t) => t.id === id)
