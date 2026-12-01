# Endpoints da API

Referência de todas as rotas, com parâmetros, exemplos reais (dos CSVs de `dadosPublicosPocos/`) e erros.
A mesma informação está, de forma interativa, no **Swagger**: com o backend no ar, abra <http://localhost:3333/docs> e use "Try it out" para testar cada rota no navegador.

As regras citadas como `RN-xx` estão em [regras-de-negocio.md](regras-de-negocio.md).

## Convenções

| | |
|---|---|
| URL base | `http://localhost:3333` (porta configurável em `PORT`) |
| Prefixo dos dados | `/api/v1` |
| Formato | JSON, UTF-8. Só leitura: todas as rotas são `GET`. |
| Autenticação | Nenhuma (uso local). |
| CORS | Liberado para qualquer origem por padrão (`CORS_ORIGIN`), então o frontend em `localhost:5173` pode chamar direto. |
| Meses | `AAAA-MM`, ex.: `2026-10`. Onde indicado, `latest` = mês mais recente do banco. |
| Volumes | **Médias diárias do mês**: petróleo, óleo, condensado e água em bbl/dia; gás em mil m³/dia; royalties de gás em m³/mês. |
| Frações | `bsw` e `uptime` vão de 0 a 1 (0,95 = 95%). |
| Nomes dos campos | camelCase em inglês. Tabela de correspondência com as colunas da ANP em [modelo-de-dados.md](modelo-de-dados.md#de-onde-vem-cada-campo). |

### Formato de erro

Todo erro tem o mesmo formato:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Parâmetros inválidos.",
    "details": [{ "param": "period", "message": "Use o formato AAAA-MM, por exemplo 2026-10." }]
  }
}
```

| Status | `code` | Quando |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Parâmetro com formato inválido, fora do limite ou desconhecido (RN-45). `details` lista **todos** os problemas de uma vez. |
| 404 | `NOT_FOUND` | Poço inexistente ou rota que não existe. |
| 500 | `INTERNAL_ERROR` | Erro inesperado. A mensagem é genérica; o detalhe vai para o log do servidor. |

---

## Resumo das rotas

| Método e rota | Para quê |
|---|---|
| [`GET /api/v1/production`](#get-apiv1production) | **Rota principal.** Produção por poço e mês, com filtros e paginação. |
| [`GET /api/v1/wells/{wellId}`](#get-apiv1wellswellid) | Histórico mês a mês de um poço. |
| [`GET /api/v1/periods`](#get-apiv1periods) | Meses disponíveis, com totais. |
| [`GET /api/v1/operators`](#get-apiv1operators) | Operadoras de um mês, com totais. |
| [`GET /api/v1/imports`](#get-apiv1imports) | Arquivos CSV que estão no banco. |
| [`GET /health`](#get-health) | A API e o banco estão de pé? |
| `GET /docs` | Swagger UI (documentação interativa). |
| `GET /openapi.json` | Especificação OpenAPI 3.0 (para gerar clientes ou importar no Postman/Insomnia). |
| `GET /` | Redireciona para `/docs`. |

---

## `GET /api/v1/production`

Lista os registros de produção. **Cada item é um poço em um mês.** Linhas repetidas do mesmo poço e mês já vêm somadas (RN-20 a RN-22).

### Parâmetros (query string, todos opcionais)

| Parâmetro | Tipo | Padrão | Descrição |
|---|---|---|---|
| `period` | `AAAA-MM` ou `latest` | (todos os meses) | Um único mês. Não combina com `from`/`to`. |
| `from` | `AAAA-MM` | | Primeiro mês do intervalo (inclusive). |
| `to` | `AAAA-MM` | | Último mês do intervalo (inclusive). Precisa ser ≥ `from`. |
| `operator` | texto | | Operadora, valor exato sem diferenciar maiúsculas (RN-40). Ex.: `Petrobras`. |
| `basin` | texto | | Bacia. Ex.: `Recôncavo` (com acento). |
| `state` | texto | | Estado por extenso. Ex.: `Bahia`. |
| `field` | texto | | Campo. Encontra também poços em que esse campo é secundário. |
| `wellId` | texto | | Código do poço na ANP. Ex.: `7-CER-36D-BA`. |
| `producing` | `true` ou `false` | | `true`: só petróleo > 0; `false`: só petróleo = 0. |
| `sort` | `period`, `wellId`, `operator`, `field`, `petroleum`, `oil`, `water`, `gas`, `hours` | `period` | Campo de ordenação (`gas` = gás total). |
| `order` | `asc` ou `desc` | `desc` | Direção. |
| `page` | inteiro ≥ 1 | `1` | Página. |
| `pageSize` | inteiro de 1 a 500 | `50` | Itens por página. |

### Exemplos

```bash
# Mês mais recente de um poço
curl "http://localhost:3333/api/v1/production?period=latest&wellId=7-CER-36D-BA"

# Os 10 maiores produtores da Petrobras no último mês
curl "http://localhost:3333/api/v1/production?period=latest&operator=Petrobras&sort=petroleum&order=desc&pageSize=10"

# Poços parados da bacia Potiguar em outubro de 2026
curl "http://localhost:3333/api/v1/production?period=2026-10&basin=Potiguar&producing=false"

# Um campo no primeiro semestre de 2026, página 2
curl "http://localhost:3333/api/v1/production?field=RIACHO%20OURICURI&from=2026-01&to=2026-06&page=2"
```

### Resposta 200

```json
{
  "data": [
    {
      "wellId": "7-CER-36D-BA",
      "wellOperatorName": "7-CER-36D-BA",
      "state": "Bahia",
      "basin": "Recôncavo",
      "field": "RIACHO OURICURI",
      "fields": ["RIACHO OURICURI"],
      "operator": "Petrobras",
      "contract": "480000036839799",
      "installation": "Óleo Cidade de Entre Rios",
      "installationType": "INSTALACAO EMB/DESEMB",
      "stream": "Baiano Mistura",
      "api": 36.5,
      "period": "2026-10",
      "oil": 12.3485,
      "condensate": 0,
      "petroleum": 12.3485,
      "gasAssoc": 0.0793,
      "gasNonAssoc": 0,
      "gasTotal": 0.0793,
      "gasRoyalties": 2.459,
      "water": 252.5016,
      "hours": 744,
      "bsw": 0.953376,
      "uptime": 1,
      "sourceRows": 1,
      "sourceFile": "2026_10_producao_Terra.csv"
    }
  ],
  "meta": { "page": 1, "pageSize": 50, "total": 1, "totalPages": 1, "period": "2026-10" }
}
```

| Campo | Significado |
|---|---|
| `wellId` | Nome Poço ANP: identificador do poço. |
| `wellOperatorName` | Nome que a operadora usa para o poço. |
| `field` / `fields` | Campo principal (o de maior produção) e todos os campos do mês (RN-22). |
| `api` | Grau API do petróleo, ou `null` se a ANP não informou. |
| `oil`, `condensate`, `petroleum`, `water` | bbl/dia. `petroleum` = óleo + condensado. |
| `gasAssoc`, `gasNonAssoc`, `gasTotal` | mil m³/dia. |
| `gasRoyalties` | m³/mês. |
| `hours` | Horas produzindo no mês, como a ANP informou (pode passar das horas do mês). |
| `bsw` | **Calculado**: água ÷ (petróleo + água); `null` sem fluido (RN-30). |
| `uptime` | **Calculado**: horas ÷ horas do mês, de 0 a 1 (RN-31). |
| `sourceRows` | Linhas do CSV somadas neste registro. |
| `sourceFile` | Arquivo de onde o registro veio. |
| `meta.total` | Total de registros com esses filtros (todas as páginas). |
| `meta.period` | Mês efetivamente consultado (`latest` já resolvido), ou `null` sem `period`. |

### Erros

| Situação | Status |
|---|---|
| `period=2026-13`, `pageSize=1000`, `producing=sim` | 400 |
| `period` junto com `from` ou `to` | 400 |
| `from` maior que `to` | 400 |
| Parâmetro que não existe (ex.: `opertor=`) | 400, `"Parâmetro desconhecido"` |
| Filtro que não encontra nada | **200** com `data: []` e `total: 0` |

---

## `GET /api/v1/wells/{wellId}`

Histórico de um poço: o cadastro do mês mais recente e a série de todos os meses importados, do mais antigo ao mais recente. Um mês em que o poço não aparece na ANP **não aparece na série** (não vira zero).

| Parâmetro | Onde | Descrição |
|---|---|---|
| `wellId` | caminho | Código do poço na ANP, sem diferenciar maiúsculas. |

```bash
curl "http://localhost:3333/api/v1/wells/7-CER-36D-BA"
```

### Resposta 200 (série encurtada)

```json
{
  "well": {
    "wellId": "7-CER-36D-BA",
    "wellOperatorName": "7-CER-36D-BA",
    "state": "Bahia",
    "basin": "Recôncavo",
    "field": "RIACHO OURICURI",
    "fields": ["RIACHO OURICURI"],
    "operator": "Petrobras",
    "contract": "480000036839799",
    "installation": "Óleo Cidade de Entre Rios",
    "installationType": "INSTALACAO EMB/DESEMB",
    "stream": "Baiano Mistura",
    "api": 36.5
  },
  "firstPeriod": "2026-02",
  "lastPeriod": "2026-10",
  "history": [
    {
      "period": "2026-09", "oil": 9.2125, "condensate": 0, "petroleum": 9.2125,
      "gasAssoc": 0.0592, "gasNonAssoc": 0, "gasTotal": 0.0592, "gasRoyalties": 1.775,
      "water": 244.1847, "hours": 716, "bsw": 0.963644, "uptime": 0.994444,
      "operator": "Petrobras", "field": "RIACHO OURICURI"
    },
    {
      "period": "2026-10", "oil": 12.3485, "condensate": 0, "petroleum": 12.3485,
      "gasAssoc": 0.0793, "gasNonAssoc": 0, "gasTotal": 0.0793, "gasRoyalties": 2.459,
      "water": 252.5016, "hours": 744, "bsw": 0.953376, "uptime": 1,
      "operator": "Petrobras", "field": "RIACHO OURICURI"
    }
  ]
}
```

Cada item de `history` traz a operadora e o campo **daquele mês** (RN-24).

### Erros

`404 NOT_FOUND` quando o poço não existe no banco:

```json
{ "error": { "code": "NOT_FOUND", "message": "Poço NAO-EXISTE não encontrado." } }
```

---

## `GET /api/v1/periods`

Os meses que estão no banco, em ordem cronológica, com os totais de cada um. Não tem parâmetros.

```bash
curl "http://localhost:3333/api/v1/periods"
```

```json
{
  "data": [
    {
      "period": "2026-10",
      "days": 31,
      "wells": 6285,
      "producingWells": 5988,
      "operators": 37,
      "petroleum": 80795.387,
      "water": 1919252.795,
      "gasTotal": 23782.694,
      "bsw": 0.959603,
      "sourceFile": "2026_10_producao_Terra.csv",
      "importedAt": "2026-12-01T12:46:11.183Z",
      "anpUpdatedAt": "01/12/2026"
    }
  ]
}
```

| Campo | Significado |
|---|---|
| `wells` | Poços listados pela ANP no mês. **Cuidado:** nov e dez/2025 listam ~2 mil poços fechados a mais (ver [observações](regras-de-negocio.md#8-observações-sobre-os-dados-atuais)). |
| `producingWells` | Poços com petróleo > 0. Use este campo para comparar meses. |
| `petroleum`, `water`, `gasTotal` | Soma das médias diárias dos poços (RN-32). |
| `bsw` | BSW do total do mês. |
| `importedAt` | Quando o arquivo entrou no banco. |
| `anpUpdatedAt` | "Data de atualização" da ANP, como veio no arquivo. |

---

## `GET /api/v1/operators`

Operadoras de um mês, da maior para a menor produção de petróleo.

| Parâmetro | Tipo | Padrão | Descrição |
|---|---|---|---|
| `period` | `AAAA-MM` ou `latest` | `latest` | Mês. |
| `basin` | texto | | Restringe a uma bacia. |

```bash
curl "http://localhost:3333/api/v1/operators"
curl "http://localhost:3333/api/v1/operators?period=2026-06&basin=Potiguar"
```

```json
{
  "period": "2026-10",
  "data": [
    { "operator": "Petrobras", "wells": 741, "producingWells": 719, "basins": 2, "fields": 21,
      "petroleum": 19910.02, "water": 343346.527, "gasTotal": 13160.497, "bsw": 0.94519 },
    { "operator": "3R Potiguar", "wells": 2765, "producingWells": 2748, "basins": 1, "fields": 21,
      "petroleum": 17888.384, "water": 967130.57, "gasTotal": 262.197, "bsw": 0.98184 }
  ]
}
```

`fields` conta campos distintos pelo **campo principal** de cada poço. Com o banco vazio, a resposta é `{ "period": null, "data": [] }`.

---

## `GET /api/v1/imports`

Os arquivos CSV que estão no banco. Um arquivo cujos meses foram todos substituídos por outro não aparece (RN-16).

```bash
curl "http://localhost:3333/api/v1/imports"
```

```json
{
  "data": [
    {
      "id": 1,
      "fileName": "2025_11_producao_Terra.csv",
      "sha256": "6ceac527ad1b8fcc91f916d05450fab900ca45a2587df808039f93ddb7107591",
      "rowCount": 7870,
      "records": 7704,
      "periods": ["2025-11"],
      "anpUpdatedAt": "01/12/2026",
      "importedAt": "2026-12-01T12:46:08.662Z"
    }
  ]
}
```

| Campo | Significado |
|---|---|
| `rowCount` | Linhas de dados válidas no CSV. |
| `records` | Registros (poço × mês) gravados. É menor que `rowCount` porque linhas repetidas do mesmo poço são somadas. |
| `sha256` | Impressão digital do conteúdo, usada para não importar o mesmo arquivo duas vezes (RN-12). |

---

## `GET /health`

Confirma que a API responde e que o banco pode ser lido. Útil para monitoramento e para saber se a carga terminou.

```bash
curl "http://localhost:3333/health"
```

```json
{
  "status": "ok",
  "uptimeSeconds": 3,
  "database": { "records": 74857, "wells": 8385, "periods": 12, "latestPeriod": "2026-10" }
}
```

Se o banco estiver inacessível, responde `500 INTERNAL_ERROR`.

---

## Como mudar ou criar uma rota

1. Valide a entrada com zod em `src/modules/<módulo>/<módulo>.schemas.ts`.
2. Escreva o SQL no repositório (`*.repository.ts`). Os controllers não têm SQL.
3. Registre a rota em `*.routes.ts` e, se for um módulo novo, monte-o em `src/app.ts`.
4. Atualize **`src/docs/openapi.ts`** (Swagger) **e este arquivo**.
5. Cubra a rota em `tests/api.ts` e rode `npm test`.
