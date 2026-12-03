/**
 * Dataset da ajuda: perguntas prontas com resposta revisada. É a fonte única (o frontend busca em
 * GET /api/v1/help/topics) e também a base de conhecimento que a IA recebe para responder o que não está aqui.
 *
 * - Os textos citam parâmetros da fila como {chave}; o valor salvo entra na hora de exibir (e no prompt da IA).
 * - `keywords` alimentam o matcher (help.matcher.ts). Evite palavras genéricas ("campo", "valor", "minha"):
 *   elas casam com perguntas que não são deste tópico e impedem a pergunta de chegar à IA.
 * - Este arquivo não importa nada, de propósito: o teste do frontend o importa para garantir que a cópia
 *   embutida das perguntas iniciais continua igual.
 */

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
  /** Tópico técnico (conceito do cálculo). Os outros são de uso da tela. */
  technical?: boolean
}

const ANP_CDP_URL = 'https://cdp.anp.gov.br/ords/r/cdp_apex/consulta-dados-publicos-cdp/consulta-produ%C3%A7%C3%A3o-por-po%C3%A7o'

export const HELP_TOPICS: HelpTopic[] = [
  // ── Uso da aplicação ────────────────────────────────────────────────────────
  {
    id: 'import',
    question: 'Como importo os dados?',
    keywords: ['importar', 'importo', 'importacao', 'carregar', 'subir', 'upload', 'anexar', 'arquivo', 'planilha', 'colar'],
    answer: [
      'Abra Dados e fontes e arraste os CSVs exportados da ANP para a área tracejada. Pode anexar vários meses de uma vez, um arquivo por mês. Os arquivos vão para o servidor do Ruma e ficam disponíveis para toda a equipe.',
      'Ao importar, a fila é recalculada na hora. Se você importar de novo um mês que já existe, ele é substituído; os outros meses e as decisões continuam.',
    ],
    action: { kind: 'route', label: 'Ir para Dados e fontes', to: '/dados' },
  },
  {
    id: 'csv',
    question: 'Qual arquivo da ANP eu uso?',
    keywords: ['formato', 'csv', 'coluna', 'colunas', 'cabecalho', 'layout', 'arquivo errado', 'qual arquivo'],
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
      'Primeiro o Ruma normaliza a produção pelo tempo produzido: petróleo ÷ fração do mês operada = vazão por dia produzido. Depois ajusta uma curva de declínio exponencial nos últimos {trendWindow} válidos de cada poço e projeta a vazão esperada do mês.',
      'O R$ em risco soma a vazão abaixo da curva (nas horas operadas) e as horas paradas além do normal dos poços parecidos. A fila vai do maior para o menor R$ em risco.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'shadow',
    question: 'O que é o esperado?',
    keywords: ['esperado', 'esperada', 'sombra', 'tracejada', 'linha tracejada', 'projecao', 'tendencia'],
    answer: [
      'É a vazão por dia produzido que o poço deveria ter no mês, pela curva de declínio dele: q(t) = qi × fator^t, ajustada nos últimos {trendWindow} válidos (com operação a partir de {rateMinUptime}). No detalhe do poço, a curva é a linha tracejada e a vazão real é a linha cheia.',
      'A curva parte do pico: em poço com menos de {youngMonths} de produção, os meses da subida inicial ficam fora do ajuste; uma alta acima de {jumpThreshold} entre dois meses (retomada ou intervenção) reinicia a curva. Poço com menos de {newMonths} de produção, ou sem {curveMinMonths} a partir do pico, usa a curva-tipo dos poços parecidos com a mesma idade (pico × mediana deles) e fica com confiança baixa; sem parecidos suficientes, fica "Sem referência". Poço maduro com poucos meses usa o último mês válido corrigido pelos parecidos.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'status',
    question: 'O que significa Investigar, Observar e Pode esperar?',
    keywords: ['investigar', 'observar', 'pode esperar', 'situacao', 'status', 'alerta'],
    answer: [
      'Investigar: vazão por dia produzido {investigateDrop} ou mais abaixo da curva, poço que parou, ou que operou menos de {uptimeInvestigate} do mês ficando {uptimeGap} abaixo dos poços parecidos (com perda). Observar: entre {observeDrop} e {investigateDrop} abaixo, ou tempo produzindo {uptimeGap} abaixo dos parecidos. Pode esperar: dentro do esperado. Sem referência: poço novo sem parecidos de mesma idade suficientes; vai para o fim da fila e não conta em Para investigar. Poço com confiança baixa fica no máximo em Observar, a menos que esteja {typeCurveDrop} ou mais abaixo da curva-tipo.',
      'Esses limites podem ser ajustados pela equipe em Parâmetros.',
      'Depois que você registra uma decisão, a situação passa a ser Visita marcada, Visitado ou Descartado.',
    ],
  },
  {
    id: 'loss',
    question: 'Como o R$ em risco é calculado?',
    keywords: ['perda', 'risco', 'em risco', 'prejuizo', 'reais', 'dinheiro', 'barril'],
    answer: [
      'R$ em risco = [(vazão esperada − real) × tempo operado + vazão esperada × tempo parado além do normal dos parecidos] × {lossDays} × {barrelPrice}. O detalhe do poço mostra as duas parcelas.',
      'Sem produção no mês anterior (poço novo ou um só mês importado), só as horas paradas contam.',
      'Sobre o preço: {barrelPriceNote} O preço e os dias podem ser ajustados em Parâmetros.',
    ],
  },
  {
    id: 'visit',
    question: 'Como marco uma visita a um poço?',
    keywords: ['visita', 'marcar', 'agendar', 'registrar', 'decisao', 'decidir'],
    answer: [
      'Na Fila de investigação, clique no poço para abrir o detalhe e use "Marcar para visita". Você pode deixar uma observação para a equipe.',
      'Depois da visita, volte ao poço e use "Registrar visita". As decisões aparecem em Intervenções.',
    ],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'dismiss',
    question: 'Como descarto ou desfaço um alerta?',
    keywords: ['descartar', 'descarto', 'ignorar', 'desfazer', 'desfaco', 'reabrir', 'errei', 'cancelar'],
    answer: [
      'No detalhe do poço, "Descartar alerta" tira o poço da lista de prioridades e pede um motivo.',
      'Para voltar atrás em qualquer decisão, abra o poço e use "Reabrir alerta".',
    ],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'export',
    question: 'Como exporto a fila?',
    keywords: ['exportar', 'exporto', 'excel', 'download', 'baixar fila', 'planilha da fila'],
    answer: ['Na Fila de investigação, use "Exportar CSV" no topo. O arquivo traz a posição, o desvio, a perda e a situação de cada poço.'],
    action: { kind: 'route', label: 'Abrir a fila', to: '/fila' },
  },
  {
    id: 'report',
    question: 'Como gero um relatório em PDF?',
    keywords: ['relatorio', 'pdf', 'imprimir', 'impressao', 'gestor', 'diretoria'],
    answer: ['Na Fila de investigação, clique em "Gerar relatório" e depois em "Imprimir ou salvar PDF". A tela Relatórios mostra o fechamento do mês.'],
    action: { kind: 'route', label: 'Abrir relatórios', to: '/relatorios' },
  },
  {
    id: 'peers',
    question: 'O que é um poço parecido?',
    keywords: ['parecido', 'parecidos', 'vizinho', 'vizinhos', 'comparar', 'comparacao', 'outras operadoras', 'pares'],
    answer: [
      'Poço parecido é de outra operadora, da mesma bacia, produziu no mês ou no anterior, e tem vazão base (bbl por dia produzido no último mês válido) na faixa de {similarBand} em torno da do seu poço: 2× vai da metade ao dobro.',
      'Com menos de {minPeers} na faixa, a comparação usa a bacia inteira; com poucos na bacia, o estado. O detalhe do poço diz qual critério foi usado. Dos parecidos saem o tempo de operação normal e o BSW de referência.',
    ],
    action: { kind: 'route', label: 'Abrir poços parecidos', to: '/vizinhos' },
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
    keywords: ['salvo', 'salvos', 'armazenado', 'privacidade', 'seguro', 'servidor', 'nuvem', 'navegador'],
    answer: [
      'A produção da ANP e as decisões (visitas e descartes) ficam no servidor do Ruma, então valem para toda a equipe e não se perdem ao trocar de computador.',
      'Só a escolha da operadora e do campo fica salva neste navegador.',
    ],
  },
  {
    id: 'operator',
    question: 'Como escolho a minha operadora?',
    keywords: ['operadora', 'operador', 'empresa', 'escolher operadora', 'trocar operadora', 'filtrar campo'],
    answer: [
      'Em Dados e fontes, no card Sua operadora, escolha a empresa e, se quiser, um campo. A fila passa a mostrar só esses poços; as outras operadoras viram poços parecidos de comparação.',
    ],
    action: { kind: 'route', label: 'Ir para Dados e fontes', to: '/dados' },
  },
  {
    id: 'bsw',
    question: 'O que é BSW e tempo produzindo?',
    keywords: ['bsw', 'agua', 'corte de agua', 'tempo produzindo', 'uptime'],
    answer: [
      'BSW é a fração de água no fluido produzido: água ÷ (petróleo + água). Tempo produzindo são as horas que o poço produziu no mês, informadas à ANP, divididas pelas horas do mês.',
      'Os dois são comparados com a mediana dos poços parecidos. O tempo produzindo também normaliza a produção: petróleo ÷ tempo produzindo = vazão por dia produzido.',
    ],
  },
  {
    id: 'parameters',
    question: 'Como ajusto os limites e o preço do barril?',
    keywords: ['parametro', 'parametros', 'configurar', 'configuracao', 'ajustar', 'limites', 'calibrar', 'mudar preco', 'mudar limite', 'alterar limite', 'preco do barril'],
    answer: [
      'Em Parâmetros (na engrenagem do topo), a equipe ajusta quem vai para a investigação (hoje {investigateDrop} de queda para Investigar e {observeDrop} para Observar), o preço do barril ({barrelPrice}) e os dias da perda ({lossDays}).',
      'Antes de salvar, a tela mostra quantos poços mudariam de situação. Ao salvar, a fila é recalculada na hora para todo mundo.',
    ],
    action: { kind: 'route', label: 'Abrir Parâmetros', to: '/parametros' },
  },
  {
    id: 'theme',
    question: 'Como ativo o modo noturno?',
    keywords: ['escuro', 'noturno', 'noite', 'dark', 'tema', 'claro'],
    answer: ['Abra a engrenagem no canto superior direito e ligue a chave "Modo noturno". Ali também dá para trocar a cor de destaque. As escolhas ficam salvas para a próxima visita.'],
  },
  {
    id: 'sidebar',
    question: 'Onde fica o menu de telas?',
    keywords: ['sidebar', 'barra lateral', 'menu', 'recolher', 'esconder', 'expandir', 'atalho', 'teclado'],
    answer: ['As telas ficam nas abas em pill no topo da página. Dados e fontes e Parâmetros estão na engrenagem, à direita. A operadora e o campo se escolhem no botão de escopo ao lado.'],
  },
  {
    id: 'refresh',
    question: 'Para que serve o botão de atualizar?',
    keywords: ['atualizar', 'refresh', 'recarregar', 'atualizado'],
    answer: ['Ele relê a base salva e recalcula a fila. Para trazer um mês novo, importe o CSV da ANP em Dados e fontes.'],
  },

  // ── Conceitos técnicos do cálculo ───────────────────────────────────────────
  {
    id: 'rate',
    technical: true,
    question: 'O que é vazão por dia produzido?',
    keywords: ['vazao por dia produzido', 'dia produzido', 'vazao normalizada', 'normalizada', 'normalizacao', 'normalizar'],
    answer: [
      'A ANP publica a produção como média diária do mês corrido: um poço que produziu 100 bbl/dia durante metade do mês aparece com 50 bbl/dia. O Ruma normaliza pelo tempo produzido: vazão por dia produzido = petróleo (bbl/dia) ÷ tempo produzindo (fração do mês).',
      'Assim, perda de vazão e horas paradas são medidas separadamente. Um mês só entra na curva de declínio se o poço operou pelo menos {rateMinUptime} do mês; abaixo disso a vazão fica instável e o mês não gera desvio, mas as horas paradas continuam contando na perda.',
    ],
  },
  {
    id: 'curve',
    technical: true,
    question: 'Como a curva de declínio é ajustada?',
    keywords: ['curva de declinio', 'declinio', 'arps', 'exponencial', 'minimos quadrados', 'ajuste da curva', 'fator mensal'],
    answer: [
      'É uma exponencial de Arps com b = 0, q(t) = qi × fator^t, ajustada por mínimos quadrados em ln(vazão) × mês de calendário, nos {trendWindow} válidos mais recentes antes do mês da fila. O declínio mensal é 1 − fator.',
      'O ajuste exige pelo menos {curveMinMonths} válidos. O fator fica limitado entre {ownFactorMin} e {ownFactorMax}: com o máximo em 1, a curva nunca projeta alta, para que um poço que subiu depois de uma intervenção não fique "abaixo do esperado" por extrapolação. Quando o fator bate no limite, a curva é reajustada para passar pelo meio dos pontos.',
    ],
    action: { kind: 'panel', label: 'Ver o cálculo completo', panel: 'method' },
  },
  {
    id: 'expected-source',
    technical: true,
    question: 'De onde vem a vazão esperada de cada poço?',
    keywords: ['origem do esperado', 'fonte do esperado', 'expectedsource', 'de onde vem', 'previous', 'current'],
    answer: [
      'São quatro origens. Curva própria: o poço produziu no mês anterior e tem curva de declínio; o esperado é o último ponto da curva. Curva-tipo: poço com menos de {newMonths} de produção, ou jovem/com salto sem {curveMinMonths} a partir do pico; o esperado é o pico do poço × mediana dos parecidos com a mesma idade.',
      'Mês anterior: poço maduro com menos de {curveMinMonths} válidos; o esperado é a vazão do último mês válido × variação dos parecidos (limitada entre {peerFactorMin} e {peerFactorMax}). Mês atual: o poço não produziu no mês anterior; não há comparação de vazão e só as horas paradas são medidas.',
    ],
  },
  {
    id: 'type-curve',
    technical: true,
    question: 'O que é a curva-tipo dos poços parecidos?',
    keywords: ['curva tipo', 'curvatipo', 'typical', 'mesma idade', 'tipo dos parecidos'],
    answer: [
      'É a referência usada quando o poço ainda não tem histórico para uma curva própria. Os candidatos são poços da mesma bacia com início de produção conhecido, vistos na mesma idade do poço avaliado. Para cada um, r(k) = vazão k meses depois do pico ÷ vazão do pico; a curva-tipo é a mediana de r(k).',
      'Vazão esperada = pico do poço × mediana de r(k). Com menos de {minPeers} candidatos na bacia, vale o estado; se ainda faltar, o poço fica "Sem referência". Esperado vindo da curva-tipo sempre tem confiança baixa.',
    ],
  },
  {
    id: 'young',
    technical: true,
    question: 'Como o Ruma trata poço novo, poço jovem e salto de vazão?',
    keywords: ['poco novo', 'poco jovem', 'salto', 'salto de vazao', 'intervencao', 'retomada', 'pico', 'idade do poco'],
    answer: [
      'Idade é o número de meses de produção até o mês da fila, contando os dois extremos. Poço jovem (menos de {youngMonths}): os meses de subida antes do pico saem do ajuste e a curva começa no pico. Salto: uma alta de vazão acima de {jumpThreshold} entre dois meses válidos seguidos reinicia o ajuste no salto mais recente.',
      'Poço novo (menos de {newMonths}) não tem curva própria: usa a curva-tipo dos parecidos e fica com confiança baixa. Poço que já produzia no primeiro mês do banco tem idade desconhecida e é tratado como maduro.',
    ],
  },
  {
    id: 'confidence',
    technical: true,
    question: 'O que significa confiança baixa?',
    keywords: ['confianca', 'confianca baixa', 'baixa confianca', 'pouca confianca'],
    answer: [
      'A confiança é baixa quando o esperado é frágil: poço novo (menos de {newMonths} de produção), esperado vindo da curva-tipo dos parecidos, ou ajuste próprio com exatamente {curveMinMonths} em poço jovem ou com salto.',
      'Efeitos: o R$ em risco é multiplicado por {confidenceWeight} só para ordenar a fila (a tela mostra o valor inteiro), e a situação fica no máximo em Observar, a menos que a vazão esteja {typeCurveDrop} ou mais abaixo da curva-tipo. Poço que parou de produzir continua em Investigar.',
    ],
  },
  {
    id: 'deviation',
    technical: true,
    question: 'O que é o desvio em relação ao esperado?',
    keywords: ['desvio', 'vs esperado', 'versus esperado', 'abaixo da curva', 'percentual abaixo'],
    answer: [
      'Desvio = vazão por dia produzido real ÷ vazão esperada − 1. Exemplo: −27% significa vazão 27% abaixo da curva. É o número que define Investigar ({investigateDrop} ou mais abaixo) e Observar (a partir de {observeDrop}).',
      'Não há desvio quando o poço operou menos de {rateMinUptime} do mês ou quando o esperado vem do mês atual (sem produção no mês anterior).',
    ],
  },
  {
    id: 'target-uptime',
    technical: true,
    question: 'Como é definida a meta de operação do poço?',
    keywords: ['meta de operacao', 'meta', 'horas paradas', 'tempo parado', 'operacao normal'],
    answer: [
      'A meta é o tempo produzindo mediano dos poços parecidos no mês, limitada entre {uptimeInvestigate} e 100%. Sem parecidos, vale {uptimeTarget}.',
      'A perda por horas paradas = vazão esperada × (meta − tempo operado), quando o poço operou abaixo da meta. Sem produção no mês anterior, essa parcela fica limitada a {downtimeCap} a produção do mês.',
    ],
  },
  {
    id: 'no-reference',
    technical: true,
    question: 'O que significa "Sem referência"?',
    keywords: ['sem referencia', 'nao tem referencia', 'falta referencia'],
    answer: [
      'É o poço novo, ou com poucos meses depois do pico, que não tem {minPeers} poços parecidos de mesma idade para montar a curva-tipo, nem na bacia nem no estado, e que não parou de produzir.',
      'Sem referência não há R$ em risco calculado pela curva: o poço vai para o fim da fila e não conta em Para investigar.',
    ],
  },
  {
    id: 'order',
    technical: true,
    question: 'Como funciona o desempate da fila?',
    keywords: ['desempate', 'empate', 'risco ajustado', 'ajustado', 'posicao na fila'],
    answer: [
      'A fila ordena pelo R$ em risco ajustado (R$ em risco × {confidenceWeight} quando a confiança é baixa). Em empate: Investigar, depois Observar, depois Pode esperar; depois a maior produção; por fim o código do poço. "Sem referência" fica no fim.',
      'A posição é sempre a da fila completa: buscar ou filtrar não renumera os poços.',
    ],
  },
  {
    id: 'radar',
    technical: true,
    question: 'O que o radar do próximo mês prevê?',
    keywords: ['radar', 'proximo mes', 'chance', 'probabilidade', 'regressao logistica'],
    answer: [
      'Entre os poços que hoje não estão em Investigar, o radar estima a chance de cada um entrar em Investigar no mês seguinte. Ele usa uma regressão logística treinada no histórico do banco com 17 sinais por poço, como desvio de vazão, tempo produzindo frente aos parecidos, água e sua variação, declínio da curva e histórico de alertas.',
      'O modelo é validado prevendo o último mês do banco sem tê-lo visto. A pontuação vira chance pela taxa real de acerto no teste; nível alta = 10% mais bem pontuados, média = 25%.',
    ],
  },
  {
    id: 'map',
    technical: true,
    question: 'De onde vêm as coordenadas do mapa?',
    keywords: ['mapa', 'coordenada', 'coordenadas', 'latitude', 'longitude', 'pocos perfurados'],
    answer: [
      'Da Tabela de Poços Perfurados da ANP (CDP → Consulta de poços → Exportar p/ csv), colunas LATITUDE_BASE_DD e LONGITUDE_BASE_DD. O arquivo pode ficar na pasta de dados ou ser enviado pela própria tela do mapa.',
      'O nome do poço é comparado sem traços nem zeros à esquerda. Poço sem coordenada vai para o centro do seu campo; se o campo não tiver nenhuma, fica fora do mapa.',
    ],
  },
  {
    id: 'idle',
    question: 'O que é a tela Poços parados?',
    keywords: ['pocos parados', 'tela pocos parados', 'reativar', 'pocos fechados', 'poco fechado', 'comprador de campos', 'caca a pocos'],
    answer: [
      'É a caça a poços parados com potencial. Entra o poço que já produziu no período e está há {idleMonths} ou mais sem petróleo, desde que a Tabela de Poços da ANP não o dê como arrasado, abandonado de vez, devolvido, injetor ou seco.',
      'Para cada um, o Ruma procura vizinhos que continuam produzindo (mesmo campo ou até {idleRadiusKm}, profundidade até {idleDepthBand} diferente, qualquer operadora) e estima a vazão e a receita por ano se o poço for reativado, numa faixa pessimista, provável e otimista. A lista é ordenada pela receita provável × confiança.',
      'Há dois modos: "Minha operadora", com os poços da operadora escolhida, e "Por campo ou bacia", com todos os poços da área, de qualquer operadora, para quem avalia a compra de um campo.',
    ],
    action: { kind: 'route', label: 'Abrir Poços parados', to: '/parados' },
  },
  {
    id: 'idle-estimate',
    technical: true,
    question: 'Como o Ruma estima o potencial de reativação?',
    keywords: ['potencial de reativacao', 'estima o potencial', 'estimativa de reativacao', 'razao de retorno', 'voltaram a produzir', 'voltou a produzir', 'pessimista', 'otimista', 'referencia ingenua', 'erro tipico'],
    answer: [
      'Pela razão de retorno: vazão quando o poço volta ÷ vazão antes de parar. O Ruma junta os casos reais do banco de poços que ficaram parados e voltaram, e treina um modelo (regressão pela mediana) com sinais de antes da parada e do que os vizinhos fizeram no período.',
      'O modelo é testado com as voltas dos últimos 3 meses. Se ele errar mais que a referência ingênua (a mediana das razões), quem estima é a referência, e a tela avisa. A faixa pessimista a otimista vem dos erros reais medidos (percentis 20 e 80), então cerca de 6 em cada 10 casos ficam dentro dela.',
      'A receita por ano é a vazão provável × 365 dias × {barrelPrice}. O custo da intervenção não entra: o Ruma não tem esse dado.',
    ],
  },
  {
    id: 'idle-registry',
    technical: true,
    question: 'O que é a camada "só cadastro" dos poços parados?',
    keywords: ['so cadastro', 'sem historico', 'fechado no cadastro', 'sem producao no periodo'],
    answer: [
      'São poços fechados na Tabela de Poços da ANP, produtores de petróleo, que não produziram em nenhum mês do banco. Sem histórico, a estimativa é a vazão dos vizinhos (de 25% a 75%) com desconto de {idleRegistryDiscount}, e só quando há pelo menos {minPeers} vizinhos produzindo.',
      'A confiança é sempre baixa, e essa camada fica separada: não entra no ranking principal nem na soma do potencial do dossiê, que a informa à parte.',
    ],
  },
  {
    id: 'dossier',
    question: 'Como gero o dossiê de reativação?',
    keywords: ['dossie', 'dossier', 'argumento de venda', 'due diligence', 'dossie do campo'],
    answer: [
      'Em Poços parados, escolha um poço e use "Gerar dossiê", ou use "Dossiê da área" no topo para o escopo inteiro (operadora, campo ou bacia). No modo "Minha operadora" o texto é operacional, com o que checar antes da intervenção; no modo "Por campo ou bacia" é de negócio, para negociação.',
      'Os números vêm sempre do Ruma. Com o assistente de IA configurado, ele redige o texto a partir desses números; sem ele, sai um texto padrão com os mesmos números. Motivos da parada aparecem sempre como hipótese. O dossiê pode ser impresso ou salvo em PDF.',
    ],
    action: { kind: 'route', label: 'Abrir Poços parados', to: '/parados' },
  },
  {
    id: 'duplicate-rows',
    technical: true,
    question: 'Como o Ruma trata um poço com mais de uma linha no mesmo mês?',
    keywords: ['mais de uma linha', 'linhas repetidas', 'duplicado', 'duplicada', 'mais de um campo', 'campo principal'],
    answer: [
      'Acontece quando o poço produz para mais de um campo. Os volumes (óleo, condensado, petróleo, gás e água) são somados. As horas não: vale a maior, porque o poço é um só e não pode passar das horas do mês.',
      'O campo principal é aquele em que o poço mais produziu petróleo no mês; a lista completa fica guardada e o filtro por campo procura nos dois.',
    ],
  },
  {
    id: 'missing-month',
    technical: true,
    question: 'O que acontece se faltar um mês no histórico?',
    keywords: ['mes faltando', 'faltando um mes', 'faltar', 'buraco', 'lacuna', 'sem mes anterior', 'mes faltante', 'historico'],
    answer: [
      'O mês anterior só vale se for o mês de calendário imediatamente anterior ao da fila. Com um buraco, não há mês anterior: o poço é medido só pelas horas paradas até o mês faltante ser importado. Comparar com um mês distante trataria vários meses como um e superestimaria o declínio.',
      'Na curva de declínio, o eixo do tempo é o mês de calendário, então meses faltando no histórico não distorcem o fator mensal.',
    ],
  },
  {
    id: 'stopped',
    technical: true,
    question: 'Poço que some do arquivo da ANP conta como parado?',
    keywords: ['some do arquivo', 'sumiu', 'parou de produzir', 'parou', 'zerado'],
    answer: [
      'Sim. Poço com produção no mês anterior e zero (ou ausente) no mês da fila conta como "parou de produzir" e vai para Investigar, com perda = vazão esperada × meta de operação.',
      'Atenção: nos dados atuais, cerca de 36% dos poços que somem do arquivo voltam produzindo no mês seguinte, porque a ANP às vezes só não os lista. Poço com produção 0 e horas 0 está de fato parado.',
    ],
  },
  {
    id: 'gas',
    technical: true,
    question: 'O gás entra no R$ em risco?',
    keywords: ['gas', 'gas natural', 'pocos de gas', 'so gas'],
    answer: [
      'Não. O R$ em risco considera só o petróleo (óleo + condensado). Poços só de gás, sem petróleo em nenhum mês, ficam fora da fila.',
      'O gás é guardado e exibido em Mm³/dia (mil metros cúbicos por dia), como a ANP publica.',
    ],
  },
  {
    id: 'units',
    technical: true,
    question: 'Em que unidade estão os volumes?',
    keywords: ['unidade', 'unidades', 'bbl dia', 'barris por dia', 'media diaria', 'mm3'],
    answer: [
      'Todos os volumes são médias diárias do mês, como a ANP publica: petróleo e água em bbl/dia, gás em Mm³/dia. Totais de um campo ou operadora são a soma das médias diárias dos poços, ainda em bbl/dia.',
      'O BSW de um total é calculado sobre os volumes somados, e não como média dos BSWs dos poços.',
    ],
  },
]

/** Perguntas exibidas ao abrir o chat, nesta ordem. */
export const STARTER_TOPICS = ['import', 'anp', 'method', 'visit', 'loss']
