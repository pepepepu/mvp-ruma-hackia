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
    { name: 'Produção', description: 'Registros de produção por poço e mês (o dado carregado dos CSVs).' },
    { name: 'Resumos', description: 'Agregados por mês e por operadora.' },
    { name: 'Carga', description: 'Arquivos da ANP importados para o banco.' },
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
              code: { type: 'string', enum: ['VALIDATION_ERROR', 'NOT_FOUND', 'INTERNAL_ERROR'] },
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
