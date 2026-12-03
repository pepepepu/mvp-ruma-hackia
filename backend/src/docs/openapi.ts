/**
 * Especificação OpenAPI 3.0 da API, servida em /openapi.json e exibida pelo Swagger UI em /docs.
 * Ao mudar uma rota, atualize aqui e em docs/endpoints.md.
 */

const errorResponse = (description: string, example: object) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' }, example } },
})

const badRequest = errorResponse('Parâmetro inválido. `details` lista cada parâmetro com problema.', {
  error: {
    code: 'VALIDATION_ERROR',
    message: 'Parâmetros inválidos.',
    details: [{ param: 'period', message: 'Use o formato AAAA-MM (ex.: 2026-10) ou "latest".' }],
  },
})

const textFilter = (name: string, description: string, example: string) => ({
  name,
  in: 'query',
  required: false,
  description,
  schema: { type: 'string', minLength: 1, maxLength: 120 },
  example,
})

const latestOrPeriodParam = (description: string, required = false) => ({
  name: 'period',
  in: 'query',
  required,
  description,
  schema: { type: 'string', pattern: '^(latest|\\d{4}-(0[1-9]|1[0-2]))$' },
  example: 'latest',
})

const number = (description: string, example?: number) => ({ type: 'number', description, ...(example !== undefined && { example }) })

export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Ruma API',
    version: '0.1.0',
    description: [
      'API de leitura da **Produção por Poço da ANP** (ambiente Terra), carregada em um banco SQLite local a partir dos CSVs oficiais.',
      '',
      '- Todos os volumes são **médias diárias do mês**, como a ANP publica: petróleo, óleo, condensado e água em **bbl/dia**, gás em **mil m³/dia** (Mm³/dia).',
      '- Meses usam o formato **AAAA-MM** (ex.: `2026-10`). Em vários filtros, `latest` significa o mês mais recente do banco.',
      '- Filtros de texto (operadora, bacia, estado, campo, poço) são **exatos**, mas sem diferenciar maiúsculas e minúsculas.',
      '- Erros sempre vêm como `{ "error": { "code", "message", "details?" } }`.',
      '',
      'Regras de negócio completas em `backend/docs/regras-de-negocio.md`.',
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Este servidor' }],
  tags: [
    { name: 'Fila', description: 'Fila de investigação de uma operadora: posição, alerta, perda estimada e motivos de cada poço. É o que o frontend exibe.' },
    { name: 'Decisões', description: 'Visitas marcadas, visitas registradas e alertas descartados. Valem para toda a equipe.' },
    { name: 'Parâmetros', description: 'Limites, preço do barril e destaques usados no cálculo da fila. Valem para toda a equipe; os padrões são os valores de sempre.' },
    { name: 'Produção', description: 'Registros de produção por poço e mês (o dado carregado dos CSVs).' },
    { name: 'Resumos', description: 'Agregados por mês e por operadora.' },
    { name: 'Carga', description: 'Arquivos da ANP importados para o banco.' },
    { name: 'Poços parados', description: 'Caça a poços parados com potencial: poços fechados cujos vizinhos continuam produzindo, potencial de reativação estimado, decisões e dossiê (RN-80 a RN-89).' },
    { name: 'Ajuda', description: 'Perguntas prontas da ajuda e o assistente técnico (IA) para o que não está no manual.' },
    { name: 'Sistema', description: 'Saúde da API.' },
  ],
  paths: {
    '/api/v1/production': {
      get: {
        tags: ['Produção'],
        summary: 'Lista a produção por poço e mês, com filtros e paginação',
        description: [
          'Cada item é **um poço em um mês**. Linhas repetidas do mesmo poço e mês no CSV (poço em mais de um campo) já vêm somadas.',
          '',
          'Sem `period`, `from` ou `to`, retorna todos os meses. `period` não pode ser combinado com `from`/`to`.',
          '',
          'Ordenação padrão: mês mais recente primeiro (`sort=period&order=desc`). O desempate é sempre mês decrescente e depois código do poço, para a paginação ser estável.',
        ].join('\n'),
        parameters: [
          latestOrPeriodParam('Um único mês (AAAA-MM) ou `latest` para o mais recente.'),
          { name: 'from', in: 'query', description: 'Primeiro mês do intervalo (inclusive).', schema: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }, example: '2026-01' },
          { name: 'to', in: 'query', description: 'Último mês do intervalo (inclusive).', schema: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }, example: '2026-10' },
          textFilter('operator', 'Operadora (coluna "Operador" da ANP).', 'Petrobras'),
          textFilter('basin', 'Bacia sedimentar.', 'Recôncavo'),
          textFilter('state', 'Estado por extenso, como na ANP.', 'Bahia'),
          textFilter('field', 'Campo. Também encontra poços em que esse campo é secundário (lista `fields`).', 'RIACHO OURICURI'),
          textFilter('wellId', 'Código do poço na ANP ("Nome Poço ANP").', '7-CER-36D-BA'),
          { name: 'producing', in: 'query', description: '`true`: só poços com petróleo > 0 no mês. `false`: só poços sem petróleo.', schema: { type: 'string', enum: ['true', 'false'] } },
          { name: 'sort', in: 'query', description: 'Campo de ordenação. `gas` ordena por `gasTotal`.', schema: { type: 'string', enum: ['period', 'wellId', 'operator', 'field', 'petroleum', 'oil', 'water', 'gas', 'hours'], default: 'period' } },
          { name: 'order', in: 'query', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
          { name: 'page', in: 'query', description: 'Página, começando em 1.', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'pageSize', in: 'query', description: 'Itens por página.', schema: { type: 'integer', minimum: 1, maximum: 500, default: 50 } },
        ],
        responses: {
          200: {
            description: 'Página de registros.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/ProductionPage' } } },
          },
          400: badRequest,
        },
      },
    },
    '/api/v1/wells/{wellId}': {
      get: {
        tags: ['Produção'],
        summary: 'Histórico mensal de um poço',
        description: 'Dados cadastrais do mês mais recente e a série de todos os meses importados, do mais antigo ao mais recente. Um mês sem linha na ANP simplesmente não aparece na série.',
        parameters: [{ name: 'wellId', in: 'path', required: true, description: 'Código do poço na ANP (sem diferenciar maiúsculas).', schema: { type: 'string' }, example: '7-CER-36D-BA' }],
        responses: {
          200: { description: 'Poço encontrado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/WellDetail' } } } },
          404: errorResponse('Poço não existe no banco.', { error: { code: 'NOT_FOUND', message: 'Poço XYZ não encontrado.' } }),
        },
      },
    },
    '/api/v1/periods': {
      get: {
        tags: ['Resumos'],
        summary: 'Meses disponíveis no banco, com totais',
        description: 'Um item por mês importado, em ordem cronológica. Os totais somam as médias diárias de todos os poços (o total da produção diária média do mês).',
        responses: {
          200: {
            description: 'Lista de meses.',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { type: 'array', items: { $ref: '#/components/schemas/PeriodSummary' } } } } } },
          },
        },
      },
    },
    '/api/v1/operators': {
      get: {
        tags: ['Resumos'],
        summary: 'Operadoras de um mês, com totais',
        description: 'Ordenadas pela produção de petróleo, da maior para a menor.',
        parameters: [
          latestOrPeriodParam('Mês (AAAA-MM) ou `latest` (padrão).'),
          textFilter('basin', 'Restringe a uma bacia.', 'Potiguar'),
        ],
        responses: {
          200: {
            description: 'Operadoras do mês. `period` é null quando o banco está vazio.',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    period: { type: 'string', nullable: true, example: '2026-10' },
                    data: { type: 'array', items: { $ref: '#/components/schemas/OperatorSummary' } },
                  },
                },
              },
            },
          },
          400: badRequest,
        },
      },
    },
    '/api/v1/imports': {
      get: {
        tags: ['Carga'],
        summary: 'Arquivos CSV importados',
        description: 'Só aparecem arquivos que ainda têm registros no banco: um arquivo cujos meses foram todos substituídos por outro é removido.',
        responses: {
          200: {
            description: 'Arquivos de origem.',
            content: { 'application/json': { schema: { type: 'object', properties: { data: { type: 'array', items: { $ref: '#/components/schemas/SourceFile' } } } } } },
          },
        },
      },
      post: {
        tags: ['Carga'],
        summary: 'Envia um CSV da ANP para o banco',
        description: [
          'O corpo é o **conteúdo do arquivo**, sem edição (até 30 MB). Mesmas regras da carga inicial: arquivo idêntico a um já importado é ignorado; meses do arquivo substituem os mesmos meses do banco.',
          '',
          'Exemplo: `curl -X POST --data-binary @2026_10_producao_Terra.csv -H "Content-Type: text/csv" "http://localhost:3333/api/v1/imports?fileName=2026_10_producao_Terra.csv"`',
        ].join('\n'),
        parameters: [{ name: 'fileName', in: 'query', description: 'Nome do arquivo, só para registro (sem pastas).', schema: { type: 'string', default: 'upload.csv' }, example: '2026_10_producao_Terra.csv' }],
        requestBody: { required: true, content: { 'text/csv': { schema: { type: 'string', format: 'binary' } }, 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } },
        responses: {
          201: { description: 'Importado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ImportResult' } } } },
          200: { description: 'Ignorado: conteúdo idêntico a um arquivo já importado (`status: skipped`).', content: { 'application/json': { schema: { $ref: '#/components/schemas/ImportResult' } } } },
          400: badRequest,
          413: errorResponse('Arquivo maior que 30 MB.', { error: { code: 'PAYLOAD_TOO_LARGE', message: 'O corpo da requisição passa do tamanho máximo aceito.' } }),
          422: errorResponse('O arquivo não é a exportação de Produção por Poço da ANP.', { error: { code: 'INVALID_FILE', message: 'Este arquivo não parece ser a exportação de Produção por Poço da ANP. Faltam as colunas: Nome Poço ANP.' } }),
        },
      },
    },
    '/api/v1/periods/{period}': {
      delete: {
        tags: ['Carga'],
        summary: 'Remove um mês inteiro do banco',
        description: 'A fila é recalculada sem esse mês. Se a planilha do mês continuar em `dadosPublicosPocos/`, ele volta na próxima carga (RN-19).',
        parameters: [{ name: 'period', in: 'path', required: true, schema: { type: 'string', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' }, example: '2025-11' }],
        responses: {
          204: { description: 'Removido.' },
          400: badRequest,
          404: errorResponse('O mês não está no banco.', { error: { code: 'NOT_FOUND', message: 'O mês 2024-01 não está no banco.' } }),
        },
      },
    },
    '/api/v1/queue': {
      get: {
        tags: ['Fila'],
        summary: 'Fila de investigação paginada, com filtros',
        description: [
          'Poços da operadora (e do campo, se informado), na ordem da fila: maior perda estimada primeiro.',
          '',
          '`rank` é sempre a posição na **fila completa**: filtrar ou buscar não muda o número de cada poço.',
          '',
          'Os filtros (`status`, `search`, `filterField`) só escolhem quais linhas aparecem; `operator` e `field` definem a fila.',
        ].join('\n'),
        parameters: [
          { ...textFilter('operator', 'Operadora da fila (obrigatória, valor exato).', 'Petrobras'), required: true },
          textFilter('field', 'Restringe a fila a um campo (muda a numeração).', 'RIO URUCU'),
          {
            name: 'status',
            in: 'query',
            description: '`priority` = Investigar + Observar; `decided` = poços com decisão registrada; ou uma situação exata.',
            schema: { type: 'string', enum: ['all', 'priority', 'decided', 'Investigar', 'Observar', 'Pode esperar', 'Sem referência', 'Visita marcada', 'Visitado', 'Descartado'], default: 'all' },
          },
          { name: 'search', in: 'query', description: 'Busca por código do poço, nome no operador, campo ou instalação (sem diferenciar maiúsculas e acentos).', schema: { type: 'string', maxLength: 120 }, example: 'luc' },
          textFilter('filterField', 'Mostra só poços deste campo principal, mantendo a numeração da fila.', 'LESTE DO URUCU'),
          { name: 'sort', in: 'query', description: 'Ordena as linhas por R$ em risco (`loss`) ou desvio vs. esperado (`dev`). Sem informar, vale a ordem da fila. Poços sem valor ficam no fim.', schema: { type: 'string', enum: ['loss', 'dev'] } },
          { name: 'dir', in: 'query', description: 'Direção de `sort`.', schema: { type: 'string', enum: ['asc', 'desc'], default: 'desc' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 20 } },
        ],
        responses: {
          200: { description: 'Página da fila.', content: { 'application/json': { schema: { $ref: '#/components/schemas/QueuePage' } } } },
          400: badRequest,
        },
      },
    },
    '/api/v1/queue/summary': {
      get: {
        tags: ['Fila'],
        summary: 'Totais da fila, resumo por campo e maiores perdas',
        description: 'Alimenta os indicadores do topo, os cartões de campo e os relatórios. As contagens por situação já consideram as decisões.',
        parameters: [{ ...textFilter('operator', 'Operadora da fila.', 'Petrobras'), required: true }, textFilter('field', 'Campo (opcional).', 'RIO URUCU')],
        responses: {
          200: { description: 'Resumo.', content: { 'application/json': { schema: { $ref: '#/components/schemas/QueueSummary' } } } },
          400: badRequest,
        },
      },
    },
    '/api/v1/queue/wells': {
      get: {
        tags: ['Fila'],
        summary: 'Lista leve de todos os poços da fila (para seletores)',
        parameters: [{ ...textFilter('operator', 'Operadora da fila.', 'Petrobras'), required: true }, textFilter('field', 'Campo (opcional).', 'RIO URUCU')],
        responses: {
          200: {
            description: 'Poços na ordem da fila.',
            content: { 'application/json': { example: { data: [{ wellId: '1-BRSA-769-AM', field: 'ARARA AZUL', rank: 1 }] } } },
          },
        },
      },
    },
    '/api/v1/queue/wells/{wellId}': {
      get: {
        tags: ['Fila'],
        summary: 'Detalhe de um poço da fila',
        description: 'Tudo da linha da fila mais a série mensal, os poços parecidos (critério e medianas), a curva de declínio e o tamanho da fila.',
        parameters: [
          { name: 'wellId', in: 'path', required: true, schema: { type: 'string' }, example: '1-BRSA-769-AM' },
          { ...textFilter('operator', 'Operadora da fila.', 'Petrobras'), required: true },
          textFilter('field', 'Campo (opcional).', 'ARARA AZUL'),
        ],
        responses: {
          200: { description: 'Poço.', content: { 'application/json': { schema: { $ref: '#/components/schemas/QueueWellDetail' } } } },
          404: errorResponse('O poço não está nessa fila.', { error: { code: 'NOT_FOUND', message: 'O poço XYZ não está na fila de Petrobras.' } }),
        },
      },
    },
    '/api/v1/queue/export.csv': {
      get: {
        tags: ['Fila'],
        summary: 'Baixa a fila completa em CSV',
        description: 'Colunas da ANP mais as do Ruma (posição, BSW, esperado, desvio, perda, situação, motivos, observação). Separado por ponto e vírgula, UTF-8 com BOM (abre direto no Excel).',
        parameters: [{ ...textFilter('operator', 'Operadora da fila.', 'Petrobras'), required: true }, textFilter('field', 'Campo (opcional).', 'RIO URUCU')],
        responses: { 200: { description: 'Arquivo CSV (Content-Disposition: attachment).', content: { 'text/csv': { schema: { type: 'string' } } } } },
      },
    },
    '/api/v1/wells/{wellId}/neighbors': {
      get: {
        tags: ['Fila'],
        summary: 'Poços parecidos com um poço (RN-51), do mais próximo em vazão ao mais distante',
        description: 'Operadoras da bacia (com medianas por poço) e os poços de outras operadoras produzindo no mês, do mais parecido em produção ao menos, paginados.',
        parameters: [
          { name: 'wellId', in: 'path', required: true, schema: { type: 'string' }, example: '7-BA-463D-BA' },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 10 } },
        ],
        responses: {
          200: { description: 'Poços parecidos.', content: { 'application/json': { schema: { $ref: '#/components/schemas/NeighborsResponse' } } } },
          404: errorResponse('Poço não existe.', { error: { code: 'NOT_FOUND', message: 'Poço XYZ não encontrado.' } }),
        },
      },
    },
    '/api/v1/fields': {
      get: {
        tags: ['Fila'],
        summary: 'Campos de uma operadora',
        parameters: [{ ...textFilter('operator', 'Operadora.', 'Petrobras'), required: true }],
        responses: { 200: { description: 'Campos em ordem alfabética.', content: { 'application/json': { example: { data: ['ARARA AZUL', 'LESTE DO URUCU'] } } } } },
      },
    },
    '/api/v1/help/topics': {
      get: {
        tags: ['Ajuda'],
        summary: 'Dataset da ajuda',
        description: 'Perguntas prontas com resposta revisada. Os textos citam parâmetros como `{chave}`; o frontend troca pelo valor salvo. `starters` são as perguntas exibidas ao abrir o chat.',
        responses: { 200: { description: 'Dataset.', content: { 'application/json': { example: { data: [{ id: 'loss', question: 'Como o R$ em risco é calculado?', keywords: ['perda', 'risco'], answer: ['R$ em risco = … × {lossDays} × {barrelPrice}.'] }], starters: ['import', 'anp', 'method', 'visit', 'loss'] } } } } },
      },
    },
    '/api/v1/help/ask': {
      post: {
        tags: ['Ajuda'],
        summary: 'Pergunta livre (dataset ou IA), em Server-Sent Events',
        description: [
          'Se a pergunta casa com o dataset, responde `topic`. Senão, a IA responde com base no manual e num retrato dos dados do escopo (`operator`/`field`).',
          '',
          'Eventos: `topic` {topicId} · `start` {source} seguido de `delta` {text}… · `refusal` {reason, message} (mensagem fixa; descarta deltas) · `unavailable` (IA não configurada) · `error` {code, message} (falha do provedor; descarta deltas) · sempre `done` no fim.',
          '',
          'Limite: 10 perguntas por minuto por IP (429 com `Retry-After`).',
        ].join('\n'),
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['question'],
                additionalProperties: false,
                properties: {
                  question: { type: 'string', minLength: 1, maxLength: 500 },
                  operator: { type: 'string', maxLength: 120 },
                  field: { type: 'string', maxLength: 120 },
                  history: { type: 'array', maxItems: 20, description: 'Últimas trocas; só as 5 mais recentes são usadas.', items: { type: 'object', properties: { question: { type: 'string' }, answer: { type: 'string' } } } },
                },
              },
              example: { question: 'Quais poços têm o maior R$ em risco?', operator: 'Petrobras', history: [] },
            },
          },
        },
        responses: {
          200: { description: 'Stream SSE.', content: { 'text/event-stream': { example: 'event: start\ndata: {"source":"ia"}\n\nevent: delta\ndata: {"text":"O primeiro poço…"}\n\nevent: done\ndata: {}\n\n' } } },
          400: badRequest,
          429: errorResponse('Muitas perguntas em sequência.', { error: { code: 'RATE_LIMITED', message: 'Muitas perguntas em sequência. Aguarde um instante e tente novamente.', details: { retryAfter: 42 } } }),
        },
      },
    },
    '/api/v1/parameters': {
      get: {
        tags: ['Parâmetros'],
        summary: 'Parâmetros da fila, padrões e definições',
        description: 'Valores em unidades de gente (10 = 10%, 517 = R$ 517/bbl). `definitions` descreve cada parâmetro (rótulo, explicação, grupo, unidade, faixa) e é usado para montar a tela de Parâmetros.',
        responses: { 200: { description: 'Parâmetros.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ParametersState' } } } } },
      },
      put: {
        tags: ['Parâmetros'],
        summary: 'Salva parâmetros alterados',
        description: 'Envie só as chaves que mudam. A fila é recalculada na hora para toda a equipe. Um valor igual ao padrão remove o ajuste.',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', required: ['values'], properties: { values: { type: 'object', additionalProperties: true } } }, example: { values: { investigateDrop: 20, barrelPrice: 600 } } } },
        },
        responses: {
          200: { description: 'Salvo.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ParametersState' } } } },
          400: errorResponse('Valor inválido. Nada é gravado.', {
            error: { code: 'VALIDATION_ERROR', message: 'Parâmetros inválidos.', details: [{ param: 'observeDrop', message: 'A queda para observar (12%) precisa ser menor que a queda para investigar (10%).' }] },
          }),
        },
      },
      delete: {
        tags: ['Parâmetros'],
        summary: 'Volta todos os parâmetros ao padrão',
        responses: { 200: { description: 'Restaurado.', content: { 'application/json': { schema: { $ref: '#/components/schemas/ParametersState' } } } } },
      },
    },
    '/api/v1/parameters/simulate': {
      post: {
        tags: ['Parâmetros'],
        summary: 'Impacto de valores em teste na fila, sem salvar',
        description: 'Compara a fila com os parâmetros salvos (`current`) e com os valores enviados (`preview`). Conta pelo alerta calculado.',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['operator'],
                properties: { operator: { type: 'string' }, field: { type: 'string' }, values: { type: 'object', additionalProperties: true } },
              },
              example: { operator: 'Petrobras', values: { investigateDrop: 20 } },
            },
          },
        },
        responses: {
          200: {
            description: 'Impacto.',
            content: { 'application/json': { schema: { type: 'object', properties: { current: { $ref: '#/components/schemas/QueueImpact' }, preview: { $ref: '#/components/schemas/QueueImpact' } } } } },
          },
          400: badRequest,
        },
      },
    },
    '/api/v1/decisions': {
      get: {
        tags: ['Decisões'],
        summary: 'Todas as decisões registradas',
        responses: {
          200: { description: 'Decisões, da mais recente para a mais antiga.', content: { 'application/json': { schema: { type: 'object', properties: { data: { type: 'array', items: { $ref: '#/components/schemas/Decision' } } } } } } },
        },
      },
    },
    '/api/v1/decisions/{wellId}': {
      put: {
        tags: ['Decisões'],
        summary: 'Registra uma decisão sobre um poço',
        description: [
          'Regras (RN-60 a RN-64):',
          '- sem decisão: pode marcar **Visita marcada** ou **Descartado**;',
          '- **Visitado** só depois de **Visita marcada**;',
          '- com uma decisão registrada, reabra o alerta (DELETE) antes de tomar outra;',
          '- observação obrigatória para **Descartado** e **Visitado** (até 500 caracteres).',
        ].join('\n'),
        parameters: [{ name: 'wellId', in: 'path', required: true, schema: { type: 'string' }, example: '4-LUC-3-AM' }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { type: 'string', enum: ['Visita marcada', 'Visitado', 'Descartado'] }, note: { type: 'string', maxLength: 500 } },
              },
              example: { status: 'Visita marcada', note: 'Equipe do Polo Urucu na quinta.' },
            },
          },
        },
        responses: {
          200: { description: 'Decisão registrada.', content: { 'application/json': { schema: { $ref: '#/components/schemas/Decision' } } } },
          400: badRequest,
          404: errorResponse('Poço não existe.', { error: { code: 'NOT_FOUND', message: 'Poço XYZ não encontrado.' } }),
          409: errorResponse('Transição não permitida.', { error: { code: 'CONFLICT', message: 'O poço 4-LUC-3-AM já está como "Visita marcada". Reabra o alerta antes de tomar outra decisão.' } }),
        },
      },
      delete: {
        tags: ['Decisões'],
        summary: 'Reabre o alerta (apaga a decisão)',
        description: 'Idempotente: reabrir um poço sem decisão também responde 204.',
        parameters: [{ name: 'wellId', in: 'path', required: true, schema: { type: 'string' }, example: '4-LUC-3-AM' }],
        responses: { 204: { description: 'Alerta reaberto.' } },
      },
    },
    '/api/v1/idle': {
      get: {
        tags: ['Poços parados'],
        summary: 'Poços parados com potencial de reativação, por escopo e camada',
        description: [
          'Informe ao menos um de `operator`, `field` ou `basin`.',
          '',
          '- `layer=history` (padrão): poço que produziu no banco e está há `idleMonths` meses ou mais sem petróleo (RN-80).',
          '- `layer=registry`: poço fechado na Tabela de Poços da ANP, sem produção no banco (RN-87). Confiança sempre baixa.',
          '',
          'Ordem: receita provável × peso da confiança (`score`). `rank` é a posição no escopo e na camada e não muda com filtros.',
          '`meta.evaluation` traz o acerto medido do modelo e da referência (RN-84). `meta.totals` soma os dois escopos sem os descartados.',
        ].join('\n'),
        parameters: [
          ...[
          textFilter('operator', 'Operadora (modo "Minha operadora").', 'Petrobras'),
          textFilter('field', 'Campo (modo "Por campo ou bacia", de qualquer operadora).', 'CARMÓPOLIS'),
          textFilter('basin', 'Bacia.', 'Recôncavo'),
        ],
          { name: 'layer', in: 'query', schema: { type: 'string', enum: ['history', 'registry'], default: 'history' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['active', 'discarded', 'all'], default: 'active' }, description: '`active` esconde os descartados.' },
          { name: 'confidence', in: 'query', schema: { type: 'string', enum: ['alta', 'média', 'baixa'] } },
          { name: 'search', in: 'query', schema: { type: 'string', maxLength: 120 }, description: 'Busca no código do poço, campo e operadora.' },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['score', 'revenue', 'idle'], default: 'score' } },
          { name: 'page', in: 'query', schema: { type: 'integer', minimum: 1, default: 1 } },
          { name: 'pageSize', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 200, default: 20 } },
        ],
        responses: {
          200: {
            description: 'Página da lista.',
            content: {
              'application/json': {
                example: {
                  data: [{ rank: 1, wellId: '7-RUC-62HP-AM', layer: 'history', operator: 'Petrobras', field: 'RIO URUCU', basin: 'Solimões', state: 'Amazonas', situation: 'FECHADO', registered: true, lastPeriod: '2026-03', monthsIdle: 7, preRate: 44.92, preBsw: 0.94, low: 27.62, probable: 44.33, high: 107.73, revenueLow: 5212000, revenueYear: 8365886, revenueHigh: 20329000, confidence: 'alta', confidenceReasons: ['18 vizinhos produzindo para comparar'], peers: 18, sameFormationPeers: 0, peerMedianRate: 56.99, score: 8365886, inQueue: true, decision: null }],
                  meta: { operator: 'Petrobras', field: '', basin: '', period: '2026-10', layer: 'history', totals: { history: { wells: 112, probable: 935.93, revenueYear: 176000000 }, registry: { wells: 763, probable: 7723.08, revenueYear: 1457000000 } }, counts: { alta: 88, média: 23, baixa: 1 }, evaluation: { samples: 352, trainSamples: 220, testSamples: 132, testedOn: ['2026-08', '2026-09', '2026-10'], modelError: 0.4823, baselineError: 0.4669, usesModel: false, baselineFactor: 0.987, bandLow: 0.6229, bandHigh: 2.43, coverage: 0.6136, ready: true, uptime: 0.889 }, page: 1, pageSize: 20, total: 112, totalPages: 6 },
                },
              },
            },
          },
          400: badRequest,
        },
      },
    },
    '/api/v1/idle/wells/{wellId}': {
      get: {
        tags: ['Poços parados'],
        summary: 'Detalhe de um poço parado',
        description: 'Tudo da linha da lista, mais: coordenadas, profundidade, formação, razão de retorno (`factor`), origem da estimativa (`method`: model, baseline ou neighbors), sinais antes da parada (hipóteses), o que mais pesou no modelo, até 20 vizinhos e a série mensal.',
        parameters: [{ name: 'wellId', in: 'path', required: true, schema: { type: 'string' }, example: '7-RUC-62HP-AM' }],
        responses: { 200: { description: 'Detalhe.' }, 404: errorResponse('Não é um poço parado.', { error: { code: 'NOT_FOUND', message: 'O poço X não está entre os poços parados.' } }) },
      },
    },
    '/api/v1/idle/areas': {
      get: {
        tags: ['Poços parados'],
        summary: 'Campos e bacias com poços parados',
        description: 'Para o modo "Por campo ou bacia". Ordenados pela receita provável da camada "com histórico".',
        responses: { 200: { description: 'Campos e bacias.', content: { 'application/json': { example: { period: '2026-10', fields: [{ field: 'CARMÓPOLIS', basin: 'Sergipe', history: 88, registry: 638, revenueYear: 91786274 }], basins: [{ basin: 'Recôncavo', history: 178, registry: 1536, revenueYear: 338614849 }] } } } } },
      },
    },
    '/api/v1/idle/ids': {
      get: {
        tags: ['Poços parados'],
        summary: 'Códigos dos poços parados de uma operadora (selo na fila)',
        parameters: [{ ...textFilter('operator', 'Operadora.', 'Petrobras'), required: true }],
        responses: { 200: { description: 'Códigos.', content: { 'application/json': { example: { data: ['7-RUC-62HP-AM'] } } } } },
      },
    },
    '/api/v1/idle/decisions/{wellId}': {
      put: {
        tags: ['Poços parados'],
        summary: 'Registra uma decisão sobre um poço parado',
        description: [
          'Regras (RN-88):',
          '- **Avaliar reativação**, **Reativação proposta** ou **Descartado** (com motivo obrigatório);',
          '- de **Avaliar reativação** pode avançar para **Reativação proposta**; outras trocas exigem reabrir (DELETE);',
          '- independente da decisão da fila do mesmo poço.',
        ].join('\n'),
        parameters: [{ name: 'wellId', in: 'path', required: true, schema: { type: 'string' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['status'], properties: { status: { type: 'string', enum: ['Avaliar reativação', 'Reativação proposta', 'Descartado'] }, note: { type: 'string', maxLength: 500 } } }, example: { status: 'Descartado', note: 'Poço com dano mecânico conhecido.' } } } },
        responses: { 200: { description: 'Decisão registrada.' }, 400: badRequest, 404: errorResponse('Poço não existe.', { error: { code: 'NOT_FOUND', message: 'Poço XYZ não encontrado.' } }), 409: errorResponse('Transição não permitida.', { error: { code: 'CONFLICT', message: 'O poço X já está como "Descartado". Reabra antes de tomar outra decisão.' } }) },
      },
      delete: {
        tags: ['Poços parados'],
        summary: 'Reabre o poço (apaga a decisão)',
        parameters: [{ name: 'wellId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 204: { description: 'Reaberto.' } },
      },
    },
    '/api/v1/idle/dossier': {
      post: {
        tags: ['Poços parados'],
        summary: 'Dossiê de reativação de um poço ou de um escopo, em Server-Sent Events',
        description: [
          'Envie `wellId` (dossiê do poço) ou um escopo (`operator`, `field`, `basin`), não os dois. `audience`: `operator` (tom operacional) ou `buyer` (comprador de campos).',
          '',
          'Os números vêm sempre do backend. Com IA configurada, o LLM redige a partir deles; sem IA, sai um texto padrão com os mesmos números (RN-89).',
          '',
          'Eventos: `start` {source: ia | modelo, cached} · `delta` {text}… · `replace` {text, source, notice} (o provedor falhou no meio: troque tudo por este texto) · `done`.',
          '',
          'Limite: 10 dossiês por minuto por IP (429 com `Retry-After`).',
        ].join('\n'),
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, properties: { wellId: { type: 'string' }, operator: { type: 'string' }, field: { type: 'string' }, basin: { type: 'string' }, audience: { type: 'string', enum: ['operator', 'buyer'], default: 'operator' } } }, example: { field: 'CARMÓPOLIS', audience: 'buyer' } } } },
        responses: {
          200: { description: 'Stream SSE.', content: { 'text/event-stream': { example: 'event: start\ndata: {"source":"modelo","cached":false}\n\nevent: delta\ndata: {"text":"Potencial escondido em campo CARMÓPOLIS…"}\n\nevent: done\ndata: {}\n\n' } } },
          400: badRequest,
          404: errorResponse('Não é um poço parado.', { error: { code: 'NOT_FOUND', message: 'O poço X não está entre os poços parados.' } }),
          429: errorResponse('Muitos dossiês em sequência.', { error: { code: 'RATE_LIMITED', message: 'Muitos dossiês em pouco tempo. Aguarde um minuto e tente de novo.', details: { retryAfter: 42 } } }),
        },
      },
    },
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Saúde da API e do banco',
        responses: {
          200: {
            description: 'API e banco respondendo.',
            content: {
              'application/json': {
                example: { status: 'ok', uptimeSeconds: 42, database: { records: 76000, wells: 9000, periods: 12, latestPeriod: '2026-10' } },
              },
            },
          },
          500: errorResponse('Banco indisponível.', { error: { code: 'INTERNAL_ERROR', message: 'Erro interno. Tente de novo em instantes.' } }),
        },
      },
    },
  },
  components: {
    schemas: {
      Error: {
        type: 'object',
        required: ['error'],
        properties: {
          error: {
            type: 'object',
            required: ['code', 'message'],
            properties: {
              code: { type: 'string', enum: ['VALIDATION_ERROR', 'INVALID_JSON', 'NOT_FOUND', 'CONFLICT', 'PAYLOAD_TOO_LARGE', 'INVALID_FILE', 'INTERNAL_ERROR'] },
              message: { type: 'string' },
              details: { type: 'array', items: { type: 'object', properties: { param: { type: 'string' }, message: { type: 'string' } } } },
            },
          },
        },
      },
      WellInfo: {
        type: 'object',
        description: 'Dados cadastrais do poço como a ANP publicou no mês.',
        properties: {
          wellId: { type: 'string', description: 'Nome Poço ANP (identificador único).', example: '7-CER-36D-BA' },
          wellOperatorName: { type: 'string', description: 'Nome do poço usado pelo operador.' },
          state: { type: 'string', example: 'Bahia' },
          basin: { type: 'string', example: 'Recôncavo' },
          field: { type: 'string', description: 'Campo principal: o de maior produção de petróleo no mês.', example: 'RIACHO OURICURI' },
          fields: { type: 'array', items: { type: 'string' }, description: 'Todos os campos em que o poço apareceu no mês, do principal para o menor.' },
          operator: { type: 'string', example: 'Petrobras' },
          contract: { type: 'string', description: 'Número do contrato de concessão.' },
          installation: { type: 'string', description: 'Instalação de destino da produção.' },
          installationType: { type: 'string' },
          stream: { type: 'string', description: 'Corrente de petróleo.' },
          api: { type: 'number', nullable: true, description: 'Grau API do petróleo; null quando a ANP não informa.', example: 36.5 },
        },
      },
      MonthlyVolumes: {
        type: 'object',
        properties: {
          period: { type: 'string', example: '2026-10' },
          oil: number('Óleo, bbl/dia.', 12.3485),
          condensate: number('Condensado, bbl/dia.', 0),
          petroleum: number('Petróleo = óleo + condensado, bbl/dia.', 12.3485),
          gasAssoc: number('Gás associado, mil m³/dia.'),
          gasNonAssoc: number('Gás não associado, mil m³/dia.'),
          gasTotal: number('Gás total, mil m³/dia.', 0.0793),
          gasRoyalties: number('Volume de gás para royalties, m³/mês.'),
          water: number('Água, bbl/dia.', 252.5016),
          hours: number('Horas produzindo no mês.', 744),
          bsw: { type: 'number', nullable: true, description: 'Calculado: água ÷ (petróleo + água). null sem fluido.', example: 0.9534 },
          uptime: number('Calculado: horas ÷ (dias do mês × 24), entre 0 e 1.', 1),
        },
      },
      ProductionRecord: {
        allOf: [
          { $ref: '#/components/schemas/WellInfo' },
          { $ref: '#/components/schemas/MonthlyVolumes' },
          {
            type: 'object',
            properties: {
              sourceRows: { type: 'integer', description: 'Quantas linhas do CSV foram somadas neste registro.', example: 1 },
              sourceFile: { type: 'string', description: 'Arquivo de origem.', example: '2026_10_producao_Terra.csv' },
            },
          },
        ],
      },
      ProductionPage: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/ProductionRecord' } },
          meta: {
            type: 'object',
            properties: {
              page: { type: 'integer', example: 1 },
              pageSize: { type: 'integer', example: 50 },
              total: { type: 'integer', description: 'Registros que atendem aos filtros.', example: 6438 },
              totalPages: { type: 'integer', example: 129 },
              period: { type: 'string', nullable: true, description: 'Mês efetivamente filtrado (com `latest` já resolvido); null sem `period`.', example: '2026-10' },
            },
          },
        },
      },
      WellDetail: {
        type: 'object',
        properties: {
          well: { $ref: '#/components/schemas/WellInfo' },
          firstPeriod: { type: 'string', example: '2025-11' },
          lastPeriod: { type: 'string', example: '2026-10' },
          history: {
            type: 'array',
            items: {
              allOf: [
                { $ref: '#/components/schemas/MonthlyVolumes' },
                { type: 'object', properties: { operator: { type: 'string' }, field: { type: 'string' } } },
              ],
            },
          },
        },
      },
      PeriodSummary: {
        type: 'object',
        properties: {
          period: { type: 'string', example: '2026-10' },
          days: { type: 'integer', example: 31 },
          wells: { type: 'integer', description: 'Poços com linha no mês.' },
          producingWells: { type: 'integer', description: 'Poços com petróleo > 0.' },
          operators: { type: 'integer' },
          petroleum: number('Soma das médias diárias, bbl/dia.'),
          water: number('Soma das médias diárias, bbl/dia.'),
          gasTotal: number('Soma das médias diárias, mil m³/dia.'),
          bsw: { type: 'number', nullable: true, description: 'BSW do total do mês.' },
          sourceFile: { type: 'string' },
          importedAt: { type: 'string', format: 'date-time' },
          anpUpdatedAt: { type: 'string', nullable: true, description: 'Coluna "Data de atualização" da ANP, como veio no arquivo (DD/MM/AAAA).' },
        },
      },
      OperatorSummary: {
        type: 'object',
        properties: {
          operator: { type: 'string' },
          wells: { type: 'integer' },
          producingWells: { type: 'integer' },
          basins: { type: 'integer' },
          fields: { type: 'integer', description: 'Campos distintos (pelo campo principal de cada poço).' },
          petroleum: number('bbl/dia.'),
          water: number('bbl/dia.'),
          gasTotal: number('mil m³/dia.'),
          bsw: { type: 'number', nullable: true },
        },
      },
      Decision: {
        type: 'object',
        properties: {
          wellId: { type: 'string', example: '4-LUC-3-AM' },
          status: { type: 'string', enum: ['Visita marcada', 'Visitado', 'Descartado'] },
          note: { type: 'string', example: 'Equipe do Polo Urucu na quinta.' },
          period: { type: 'string', nullable: true, description: 'Mês da fila quando a decisão foi tomada.', example: '2026-10' },
          decidedAt: { type: 'string', format: 'date-time' },
        },
      },
      Reason: {
        type: 'object',
        description: 'Motivo para o poço estar na posição em que está.',
        properties: {
          kind: { type: 'string', enum: ['stopped', 'downtime', 'drop', 'water', 'trend'] },
          tone: { type: 'string', enum: ['amber', 'primary', 'neutral'], description: 'amber = grave; primary = atenção; neutral = informativo.' },
          text: { type: 'string', example: 'Vazão por dia produzido 25,5% abaixo da curva de declínio (516 bbl/dia esperados, 384,4 reais).' },
        },
      },
      QueueItem: {
        type: 'object',
        properties: {
          rank: { type: 'integer', description: 'Posição na fila completa (1 = maior R$ em risco).', example: 1 },
          wellId: { type: 'string', example: '1-BRSA-769-AM' },
          wellOperatorName: { type: 'string' },
          operator: { type: 'string', example: 'Petrobras' },
          field: { type: 'string', example: 'ARARA AZUL' },
          fields: { type: 'array', items: { type: 'string' } },
          basin: { type: 'string', example: 'Solimões' },
          state: { type: 'string', description: 'Estado (UF por extenso).', example: 'Amazonas' },
          installation: { type: 'string' },
          api: { type: 'number', nullable: true },
          period: { type: 'string', example: '2026-10' },
          petroleum: number('bbl/dia no mês da fila.', 1060.6632),
          water: number('bbl/dia.'),
          gas: number('Gás total, mil m³/dia.'),
          hours: number('Horas produzindo no mês.'),
          uptime: number('Fração do mês produzindo (0 a 1).'),
          bsw: { type: 'number', nullable: true },
          rate: { type: 'number', nullable: true, description: 'Vazão por dia produzido: petróleo ÷ fração do mês operada (RN-52).' },
          previous: { type: 'number', nullable: true, description: 'Petróleo do mês anterior; null com um só mês no banco.' },
          expected: { type: 'number', nullable: true, description: 'Petróleo esperado no mês (média diária) = real + perda; null sem produção no mês anterior.' },
          expectedRate: { type: 'number', nullable: true, description: 'Vazão por dia produzido esperada (RN-53).' },
          expectedSource: { type: 'string', nullable: true, enum: ['curve', 'previous', 'current', 'typical'], description: 'curve = curva de declínio; typical = pico do poço × curva-tipo dos parecidos com a mesma idade (poço novo ou com poucos meses após o pico); previous = último mês válido × variação dos parecidos; current = sem produção no mês anterior (só mede horas paradas).' },
          targetUptime: number('Fração do mês que o poço deveria operar (mediana dos parecidos, limitada).'),
          dev: { type: 'number', nullable: true, description: 'Desvio da vazão por dia produzido: real ÷ esperada − 1 (ex.: −0,27 = 27% abaixo).' },
          rateLossBbl: number('Perda por vazão abaixo da esperada nas horas operadas (bbl/dia).'),
          downtimeLossBbl: number('Perda por horas paradas além do normal dos parecidos (bbl/dia).'),
          lossBbl: number('Perda estimada em bbl/dia = rateLossBbl + downtimeLossBbl.'),
          loss: { type: 'integer', description: 'R$ em risco no mês (lossBbl × dias × preço). É o valor mostrado.', example: 1988000 },
          adjustedLoss: { type: 'integer', description: 'R$ em risco × peso da confiança (1 normal; 0,5 por padrão com confiança baixa). A fila é ordenada por ele (RN-58, RN-66).', example: 994000 },
          confianca: { type: 'string', enum: ['normal', 'baixa'], description: 'Baixa: poço novo (idade < 6 meses), curva-tipo dos parecidos, ou ajuste próprio com o mínimo de meses (RN-66).' },
          motivo_confianca: { type: 'string', nullable: true, example: 'Poço novo (4 meses de produção)', description: '"Poço novo (X meses de produção)", "Curva-tipo de N poços parecidos" ou "Ajuste com poucos meses"; null com confiança normal.' },
          alert: { type: 'string', enum: ['Investigar', 'Observar', 'Pode esperar', 'Sem referência'], description: 'Alerta calculado. "Sem referência": poço novo sem poços parecidos de mesma idade para a curva-tipo; fica no fim da fila e não conta em "Investigar".' },
          status: { type: 'string', enum: ['Investigar', 'Observar', 'Pode esperar', 'Sem referência', 'Visita marcada', 'Visitado', 'Descartado'], description: 'Situação exibida: a decisão, se houver; senão, o alerta.' },
          decision: { allOf: [{ $ref: '#/components/schemas/Decision' }], nullable: true },
          reasons: { type: 'array', items: { $ref: '#/components/schemas/Reason' } },
        },
      },
      QueueMeta: {
        type: 'object',
        properties: {
          operator: { type: 'string' },
          field: { type: 'string', description: 'Vazio = todos os campos.' },
          period: { type: 'string', nullable: true, example: '2026-10' },
          previousPeriod: { type: 'string', nullable: true, example: '2026-09' },
          periods: { type: 'array', items: { type: 'string' } },
        },
      },
      QueuePage: {
        type: 'object',
        properties: {
          data: { type: 'array', items: { $ref: '#/components/schemas/QueueItem' } },
          meta: {
            allOf: [
              { $ref: '#/components/schemas/QueueMeta' },
              { type: 'object', properties: { page: { type: 'integer' }, pageSize: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } } },
            ],
          },
        },
      },
      FieldSummary: {
        type: 'object',
        properties: {
          field: { type: 'string' },
          wells: { type: 'integer' },
          producing: { type: 'integer' },
          petroleum: { type: 'number' },
          water: { type: 'number' },
          bsw: { type: 'number', nullable: true },
          uptime: { type: 'number', nullable: true, description: 'Mediana do tempo produzindo dos poços com produção.' },
          investigate: { type: 'integer', description: 'Poços com situação Investigar (considera decisões).' },
          healthy: { type: 'number', description: 'Fração de poços com alerta "Pode esperar" (não considera decisões).' },
          loss: { type: 'integer', description: 'R$/mês.' },
          series: { type: 'array', items: { type: 'number' }, description: 'Petróleo do campo em cada mês do banco.' },
        },
      },
      QueueSummary: {
        allOf: [
          { $ref: '#/components/schemas/QueueMeta' },
          {
            type: 'object',
            properties: {
              totals: {
                type: 'object',
                properties: {
                  wells: { type: 'integer', example: 874 },
                  producing: { type: 'integer', example: 719 },
                  petroleum: { type: 'number' },
                  water: { type: 'number' },
                  gas: { type: 'number' },
                  bsw: { type: 'number', nullable: true },
                  loss: { type: 'integer', description: 'R$/mês, soma da fila.' },
                  investigateLoss: { type: 'integer', description: 'R$/mês dos poços em Investigar.' },
                  decided: { type: 'integer', description: 'Poços com decisão.' },
                  alerts: { type: 'integer', description: 'Poços cuja situação não é "Pode esperar" nem "Sem referência".' },
                  byStatus: { type: 'object', additionalProperties: { type: 'integer' }, example: { Investigar: 352, Observar: 129, 'Pode esperar': 393, 'Visita marcada': 0, Visitado: 0, Descartado: 0 } },
                },
              },
              fields: { type: 'array', items: { $ref: '#/components/schemas/FieldSummary' } },
              topLosses: { type: 'array', description: 'Até 10 poços com perda > 0, na ordem da fila.', items: { $ref: '#/components/schemas/QueueItem' } },
              firstWellId: { type: 'string', nullable: true, description: 'Primeiro poço da fila (selecionado por padrão no frontend).' },
            },
          },
        ],
      },
      QueueWellDetail: {
        allOf: [
          { $ref: '#/components/schemas/QueueItem' },
          {
            type: 'object',
            properties: {
              contract: { type: 'string' },
              stream: { type: 'string' },
              installationType: { type: 'string' },
              ownFactor: { type: 'number', nullable: true, description: 'Fator mensal da curva de declínio (igual a curve.factor).' },
              age: { type: 'integer', nullable: true, description: 'Meses de produção até o mês da fila, contando os dois extremos (início = primeiro mês válido com petróleo). null: já produzia no primeiro mês do banco, idade desconhecida (conta como maduro).' },
              peakPeriod: { type: 'string', nullable: true, example: '2026-08', description: 'Pico de onde o ajuste partiu (poço jovem ou salto de vazão). Os meses antes dele ficam fora do ajuste (subida inicial).' },
              fitRestart: { type: 'string', nullable: true, enum: ['young', 'jump'], description: 'young = poço jovem (idade < 12 meses): ajuste do pico em diante; jump = salto de vazão > 30% reiniciou o ajuste.' },
              typical: {
                type: 'object',
                nullable: true,
                description: 'Curva-tipo dos poços parecidos com a mesma idade (RN-53), quando é a base do esperado (expectedSource = typical).',
                properties: {
                  count: { type: 'integer', description: 'Candidatos usados.' },
                  scope: { type: 'string', enum: ['basin', 'state'], description: 'Onde foram buscados: bacia; estado quando a bacia tinha poucos.' },
                  peak: { type: 'string', example: '2026-08' },
                  peakRate: { type: 'number', description: 'Vazão do pico do poço.' },
                  months: { type: 'integer', description: 'Meses entre o pico e o mês da fila (k).' },
                  ratio: { type: 'number', description: 'Mediana de r(k) = vazão k meses depois do pico ÷ vazão do pico, entre os candidatos.' },
                  rate: { type: 'number', description: 'Vazão esperada = peakRate × ratio.' },
                  points: { type: 'array', items: { type: 'object', properties: { period: { type: 'string' }, rate: { type: 'number' } } }, description: 'Curva-tipo mês a mês, do pico ao mês da fila.' },
                },
              },
              curve: {
                type: 'object',
                nullable: true,
                description: 'Curva de declínio exponencial ajustada na vazão por dia produzido (RN-53); null com poucos meses válidos, e em poço novo.',
                properties: {
                  model: { type: 'string', enum: ['exponential'] },
                  qi: { type: 'number', description: 'Vazão da curva no primeiro mês do ajuste.' },
                  factor: { type: 'number', description: 'Fator mensal (0,95 = queda de 5% ao mês).' },
                  decline: { type: 'number', description: '1 − fator.' },
                  clamped: { type: 'boolean', description: 'O ajuste passou dos limites e o fator foi limitado.' },
                  from: { type: 'string' },
                  to: { type: 'string' },
                  months: { type: 'integer', description: 'Meses usados no ajuste.' },
                  points: { type: 'array', items: { type: 'object', properties: { period: { type: 'string' }, rate: { type: 'number' } } }, description: 'Vazão da curva mês a mês; o último ponto é a previsão do mês da fila.' },
                },
              },
              series: {
                type: 'array',
                items: { type: 'object', properties: { period: { type: 'string' }, petroleum: { type: 'number', nullable: true }, water: { type: 'number', nullable: true }, uptime: { type: 'number', nullable: true }, rate: { type: 'number', nullable: true } } },
              },
              peers: {
                type: 'object',
                description: 'Poços parecidos usados no cálculo (RN-51).',
                properties: {
                  criterion: { type: 'string', nullable: true, enum: ['basin-band', 'basin', 'state-band', 'state'], description: 'Critério usado: bacia e faixa de vazão; bacia; estado e faixa; estado.' },
                  rateMin: { type: 'number', nullable: true, description: 'Limite inferior da faixa de vazão base.' },
                  rateMax: { type: 'number', nullable: true, description: 'Limite superior da faixa de vazão base.' },
                  baseRate: { type: 'number', nullable: true, description: 'Vazão base do poço.' },
                  rate: { type: 'number', nullable: true, description: 'Mediana da vazão por dia produzido dos parecidos no mês.' },
                  count: { type: 'integer' },
                  operators: { type: 'integer' },
                  petroleum: { type: 'number', nullable: true },
                  bsw: { type: 'number', nullable: true },
                  uptime: { type: 'number', nullable: true },
                  factor: { type: 'number', nullable: true, description: 'Variação mediana da vazão por dia produzido no mês (0,7 a 1,3); null com menos de 3 pares.' },
                },
              },
              queueSize: { type: 'integer' },
            },
          },
        ],
      },
      NeighborsResponse: {
        type: 'object',
        properties: {
          wellId: { type: 'string' },
          operator: { type: 'string' },
          basin: { type: 'string' },
          period: { type: 'string' },
          previousPeriod: { type: 'string', nullable: true },
          criterion: { type: 'string', nullable: true, enum: ['basin-band', 'basin', 'state-band', 'state'] },
          baseRate: { type: 'number', nullable: true },
          rateMin: { type: 'number', nullable: true },
          rateMax: { type: 'number', nullable: true },
          operators: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                operator: { type: 'string' },
                wells: { type: 'integer' },
                petroleum: { type: 'number' },
                perWell: { type: 'number', nullable: true, description: 'Mediana de petróleo por poço.' },
                bsw: { type: 'number', nullable: true, description: 'Mediana do BSW por poço.' },
                uptime: { type: 'number', nullable: true, description: 'Mediana do tempo produzindo.' },
              },
            },
          },
          peers: {
            type: 'object',
            properties: {
              data: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    wellId: { type: 'string' },
                    operator: { type: 'string' },
                    field: { type: 'string' },
                    petroleum: { type: 'number' },
                    bsw: { type: 'number', nullable: true },
                    uptime: { type: 'number' },
                    rate: { type: 'number', nullable: true, description: 'Vazão por dia produzido no mês.' },
                    baseRate: { type: 'number', description: 'Vazão base usada para decidir se é parecido.' },
                    change: { type: 'number', nullable: true, description: 'Variação frente ao mês anterior.' },
                  },
                },
              },
              meta: { type: 'object', properties: { page: { type: 'integer' }, pageSize: { type: 'integer' }, total: { type: 'integer' }, totalPages: { type: 'integer' } } },
            },
          },
        },
      },
      ParametersState: {
        type: 'object',
        properties: {
          values: { type: 'object', additionalProperties: true, description: 'Valor em uso de cada parâmetro.', example: { investigateDrop: 10, observeDrop: 3.5, barrelPrice: 517, lossDays: 30 } },
          defaults: { type: 'object', additionalProperties: true, description: 'Valor padrão de cada parâmetro.' },
          customized: { type: 'array', items: { type: 'string' }, description: 'Chaves diferentes do padrão.' },
          updatedAt: { type: 'string', format: 'date-time', nullable: true },
          definitions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                key: { type: 'string', example: 'investigateDrop' },
                label: { type: 'string', example: 'Queda para investigar' },
                description: { type: 'string' },
                group: { type: 'string', enum: ['triage', 'value', 'advanced'] },
                section: { type: 'string', enum: ['calculation', 'display'], description: 'Só no grupo advanced.' },
                unit: { type: 'string', enum: ['percent', 'points', 'brl_per_bbl', 'days', 'times', 'wells', 'months', 'factor', 'text'] },
                type: { type: 'string', enum: ['number', 'text'] },
                default: { oneOf: [{ type: 'number' }, { type: 'string' }] },
                min: { type: 'number' },
                max: { type: 'number' },
                step: { type: 'number' },
                integer: { type: 'boolean' },
                maxLength: { type: 'integer' },
              },
            },
          },
        },
      },
      QueueImpact: {
        type: 'object',
        properties: {
          wells: { type: 'integer' },
          byAlert: { type: 'object', additionalProperties: { type: 'integer' }, example: { Investigar: 286, Observar: 195, 'Pode esperar': 393, 'Sem referência': 0 } },
          loss: { type: 'integer', description: 'Perda total, R$/mês.' },
          investigateLoss: { type: 'integer', description: 'Perda dos poços em Investigar, R$/mês.' },
        },
      },
      ImportResult: {
        type: 'object',
        properties: {
          file: { type: 'string' },
          status: { type: 'string', enum: ['imported', 'skipped', 'failed'] },
          periods: { type: 'array', items: { type: 'string' } },
          replacedPeriods: { type: 'array', items: { type: 'string' }, description: 'Meses que já existiam e foram substituídos.' },
          rows: { type: 'integer' },
          records: { type: 'integer' },
          reason: { type: 'string', description: 'Por que foi ignorado, ou observações da leitura.' },
        },
      },
      SourceFile: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          fileName: { type: 'string', example: '2026_10_producao_Terra.csv' },
          sha256: { type: 'string', description: 'Hash do conteúdo; evita importar o mesmo arquivo duas vezes.' },
          rowCount: { type: 'integer', description: 'Linhas de dados válidas no CSV.' },
          records: { type: 'integer', description: 'Registros (poço × mês) deste arquivo ainda no banco.' },
          periods: { type: 'array', items: { type: 'string' } },
          anpUpdatedAt: { type: 'string', nullable: true },
          importedAt: { type: 'string', format: 'date-time' },
        },
      },
    },
  },
} as const
