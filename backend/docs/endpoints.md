# Endpoints da API

Referência de todas as rotas, com parâmetros, exemplos reais (dos CSVs de `dadosPublicosPocos/`) e erros.
A mesma informação está, de forma interativa, no **Swagger**: com o backend no ar, abra <http://localhost:3333/docs> e use "Try it out" para testar cada rota no navegador.

As regras citadas como `RN-xx` estão em [regras-de-negocio.md](regras-de-negocio.md).

## Convenções

| | |
|---|---|
| URL base | `http://localhost:3333` (porta configurável em `PORT`) |
| Prefixo dos dados | `/api/v1` |
| Formato | JSON, UTF-8. Escrita só em três lugares: decisões (`PUT`/`DELETE`), envio de CSV (`POST`) e remoção de mês (`DELETE`). |
| Autenticação | Nenhuma (uso local). Qualquer pessoa com acesso à API pode registrar decisões e importar ou remover meses. |
| CORS | Liberado para qualquer origem por padrão (`CORS_ORIGIN`). Em desenvolvimento o frontend nem precisa dele: o Vite repassa `/api` para o backend. |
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
| 400 | `INVALID_JSON` | Corpo da requisição não é JSON válido. |
| 404 | `NOT_FOUND` | Poço ou mês inexistente, poço fora da fila pedida, ou rota que não existe. |
| 409 | `CONFLICT` | Decisão não permitida a partir da situação atual (RN-61). |
| 413 | `PAYLOAD_TOO_LARGE` | CSV maior que 30 MB, ou JSON maior que 16 KB. |
| 422 | `INVALID_FILE` | O CSV enviado não é a exportação de Produção por Poço da ANP. |
| 500 | `INTERNAL_ERROR` | Erro inesperado. A mensagem é genérica; o detalhe vai para o log do servidor. |

---

## Resumo das rotas

### Fila de investigação (o que o frontend usa)

| Método e rota | Para quê | Tela |
|---|---|---|
| [`GET /api/v1/queue`](#get-apiv1queue) | Fila paginada, com busca e filtros. | Fila, Poços, Intervenções |
| [`GET /api/v1/queue/summary`](#get-apiv1queuesummary) | Totais, resumo por campo e maiores perdas. | Fila, Poços, Relatórios, menu |
| [`GET /api/v1/queue/wells/{wellId}`](#get-apiv1queuewellswellid) | Detalhe de um poço da fila. | Fila, Poços parecidos |
| [`GET /api/v1/queue/wells`](#get-apiv1queuewells) | Lista leve de todos os poços da fila. | Seletor em Poços parecidos |
| [`GET /api/v1/queue/export.csv`](#get-apiv1queueexportcsv) | Fila completa em CSV. | Botão Exportar |
| [`GET /api/v1/wells/{wellId}/neighbors`](#get-apiv1wellswellidneighbors) | Poços parecidos (RN-51), paginados. | Poços parecidos |
| [`GET /api/v1/fields`](#get-apiv1fields) | Campos de uma operadora. | Dados e fontes, filtros |
| [`GET /api/v1/decisions`](#decisões) | Todas as decisões. | — |
| [`PUT /api/v1/decisions/{wellId}`](#decisões) | Registra uma decisão. | Detalhe do poço |
| [`DELETE /api/v1/decisions/{wellId}`](#decisões) | Reabre o alerta. | Detalhe do poço |
| [`GET /api/v1/parameters`](#parâmetros-da-fila) | Parâmetros da fila, padrões e definições. | Parâmetros, textos e destaques |
| [`PUT /api/v1/parameters`](#parâmetros-da-fila) | Salva parâmetros alterados. | Parâmetros |
| [`DELETE /api/v1/parameters`](#parâmetros-da-fila) | Volta todos ao padrão. | — |
| [`POST /api/v1/parameters/simulate`](#parâmetros-da-fila) | Impacto de valores em teste, sem salvar. | Parâmetros |

### Poços parados

| Método e rota | Para quê | Tela |
|---|---|---|
| [`GET /api/v1/idle`](#poços-parados) | Poços parados de um escopo (operadora, campo ou bacia) e camada, com estimativa de reativação e acerto do modelo. | Poços parados |
| [`GET /api/v1/idle/wells/{wellId}`](#poços-parados) | Detalhe: vizinhos, sinais da parada, série, origem da estimativa. | Poços parados |
| [`GET /api/v1/idle/areas`](#poços-parados) | Campos e bacias com poços parados. | Modo "Por campo ou bacia" |
| [`GET /api/v1/idle/ids`](#poços-parados) | Códigos dos parados de uma operadora. | Selo "Parado" na fila |
| [`PUT`/`DELETE /api/v1/idle/decisions/{wellId}`](#poços-parados) | Avaliar reativação, reativação proposta, descartado; reabrir. | Poços parados |
| [`POST /api/v1/idle/dossier`](#poços-parados) | Dossiê de reativação de um poço ou de um escopo, em SSE. | Poços parados |
| `POST /api/v1/locations` | Envia a Tabela de Poços da ANP (coordenadas e cadastro). | Mapa do risco |

### Dados da ANP

| Método e rota | Para quê |
|---|---|
| [`GET /api/v1/production`](#get-apiv1production) | Produção por poço e mês, como veio da ANP, com filtros e paginação. |
| [`GET /api/v1/wells/{wellId}`](#get-apiv1wellswellid) | Histórico mês a mês de um poço. |
| [`GET /api/v1/periods`](#get-apiv1periods) | Meses disponíveis, com totais. Usado em Dados e fontes. |
| [`DELETE /api/v1/periods/{period}`](#delete-apiv1periodsperiod) | Remove um mês do banco. |
| [`GET /api/v1/operators`](#get-apiv1operators) | Operadoras de um mês, com totais. Usado no seletor de operadora. |
| [`GET /api/v1/imports`](#get-apiv1imports) | Arquivos CSV que estão no banco. |
| [`POST /api/v1/imports`](#post-apiv1imports) | Envia um CSV da ANP. |

### Sistema

| Método e rota | Para quê |
|---|---|
| [`GET /health`](#get-health) | A API e o banco estão de pé? |
| `GET /docs` | Swagger UI (documentação interativa). |
| `GET /openapi.json` | Especificação OpenAPI 3.0 (para gerar clientes ou importar no Postman/Insomnia). |
| `GET /` | Redireciona para `/docs`. |

---

## `GET /api/v1/queue`

A fila de investigação de uma operadora, **paginada no servidor**. Cada item é um poço no mês da fila, com a posição, o alerta, a perda estimada e os motivos. Regras do cálculo em [regras-de-negocio.md, seção 7](regras-de-negocio.md#7-fila-de-investigação).

Dois tipos de parâmetro, com papéis diferentes:

- **Escopo** (`operator`, `field`): define *qual* fila. Muda quem entra e a numeração.
- **Filtros** (`status`, `search`, `filterField`): escolhem quais linhas da fila aparecem. **Não mudam a numeração**: o poço 14º continua 14º quando você busca por ele.

| Parâmetro | Tipo | Padrão | Descrição |
|---|---|---|---|
| `operator` | texto, **obrigatório** | | Operadora, valor exato (use os nomes de `/api/v1/operators`). |
| `field` | texto | (todos) | Restringe a fila a um campo (inclui poços em que o campo é secundário). |
| `status` | `all`, `priority`, `decided` ou uma situação | `all` | `priority` = Investigar + Observar. `decided` = poços com decisão. Situações: `Investigar`, `Observar`, `Pode esperar`, `Sem referência`, `Visita marcada`, `Visitado`, `Descartado` (já considerando decisões). |
| `search` | texto | | Procura no código do poço, nome no operador, campo e instalação. Não diferencia maiúsculas nem acentos. |
| `filterField` | texto | | Só poços cujo **campo principal** é este. |
| `page` | inteiro ≥ 1 | `1` | |
| `pageSize` | 1 a 200 | `20` | |

```bash
# Primeira página da fila da Petrobras
curl "http://localhost:3333/api/v1/queue?operator=Petrobras"

# Só os prioritários, 8 por página, página 2
curl "http://localhost:3333/api/v1/queue?operator=Petrobras&status=priority&pageSize=8&page=2"

# Busca, mantendo a posição de cada poço na fila
curl "http://localhost:3333/api/v1/queue?operator=Petrobras&search=luc"
```

### Resposta 200 (fila)

```json
{
  "data": [
    {
      "rank": 1,
      "wellId": "7-ROU-38D-BA",
      "wellOperatorName": "7-ROU-38D-BA",
      "operator": "Petrobras",
      "field": "RIACHO OURICURI",
      "fields": ["RIACHO OURICURI"],
      "basin": "Recôncavo",
      "state": "Bahia",
      "installation": "Estação Coletora Riacho Ouricuri",
      "api": 36.5,
      "period": "2026-10",
      "petroleum": 182.6307,
      "water": 826.3029,
      "gas": 1.1731,
      "hours": 743,
      "uptime": 0.998656,
      "bsw": 0.818986,
      "rate": 182.876502,
      "previous": 271.411,
      "expected": 310.409758,
      "expectedRate": 310.827537,
      "expectedSource": "curve",
      "targetUptime": 0.988575,
      "dev": -0.411646,
      "rateLossBbl": 127.779058,
      "downtimeLossBbl": 0,
      "lossBbl": 127.779058,
      "loss": 1981853,
      "alert": "Investigar",
      "status": "Investigar",
      "decision": null,
      "reasons": [
        { "kind": "drop", "tone": "amber", "text": "Vazão por dia produzido 41,2% abaixo da curva de declínio (310,8 bbl/dia esperados, 182,9 reais)." },
        { "kind": "trend", "tone": "neutral", "text": "Curva de declínio: queda de 6,8% ao mês (ajustada em 3 meses)." }
      ]
    }
  ],
  "meta": {
    "operator": "Petrobras", "field": "", "period": "2026-10", "previousPeriod": "2026-09",
    "periods": ["2025-11", "…", "2026-10"],
    "page": 1, "pageSize": 1, "total": 874, "totalPages": 874
  }
}
```

| Campo | Significado |
|---|---|
| `rank` | Posição na fila completa (1 = maior R$ em risco). |
| `rate` | Vazão por dia produzido: petróleo ÷ tempo produzindo (RN-52). `null` sem produção. |
| `previous` | Petróleo do mês anterior (bbl/dia); `null` com um só mês no banco. |
| `expectedRate` | Vazão por dia produzido esperada (RN-53). |
| `expectedSource` | De onde vem a vazão esperada: `curve` (curva de declínio), `typical` (pico do poço × curva-tipo dos parecidos com a mesma idade, para poço novo ou com poucos meses após o pico), `previous` (último mês válido × variação dos parecidos) ou `current` (sem produção no mês anterior; só mede horas paradas). |
| `expected` | Petróleo esperado no mês (média do mês corrido) = real + perda; `null` com origem `current`. |
| `targetUptime` | Tempo de operação normal: mediana dos poços parecidos, limitada (RN-55). |
| `dev` | Desvio da vazão: real ÷ esperada − 1 (RN-54). |
| `rateLossBbl` / `downtimeLossBbl` | As duas parcelas da perda em bbl/dia: vazão abaixo da esperada nas horas operadas, e horas paradas além do normal (RN-55). |
| `lossBbl` / `loss` | Perda total em bbl/dia e **R$ em risco** por mês (RN-55). É o valor mostrado. |
| `adjustedLoss` | `loss` × peso da confiança (1 normal; 0,5 baixa). A fila é ordenada por ele (RN-58). |
| `confianca` / `motivo_confianca` | `normal` ou `baixa`, e o motivo: `Poço novo (X meses de produção)`, `Curva-tipo de N poços parecidos` ou `Ajuste com poucos meses` (RN-66). |
| `alert` | Alerta calculado (RN-56). |
| `status` | O que a tela mostra: a decisão, se houver; senão, o alerta. |
| `decision` | A decisão registrada (`status`, `note`, `period`, `decidedAt`) ou `null`. |
| `reasons` | Motivos (RN-57). `tone`: `amber` = grave, `primary` = atenção, `neutral` = informativo. |
| `meta.previousPeriod` | Mês anterior ao da fila; `null` com um mês só. |

Uma operadora que não existe devolve a fila vazia (`total: 0`), e não erro.

---

## `GET /api/v1/queue/summary`

Totais da fila, resumo por campo e as maiores perdas. Mesmo escopo de `/queue` (`operator` obrigatório, `field` opcional).

```bash
curl "http://localhost:3333/api/v1/queue/summary?operator=Petrobras"
```

```json
{
  "operator": "Petrobras",
  "field": "",
  "period": "2026-10",
  "previousPeriod": "2026-09",
  "periods": ["2025-11", "…", "2026-10"],
  "totals": {
    "wells": 874,
    "producing": 719,
    "petroleum": 19910.0196,
    "water": 343346.495,
    "gas": 13159.9661,
    "bsw": 0.94519,
    "loss": 87377387,
    "investigateLoss": 84631302,
    "decided": 0,
    "alerts": 481,
    "byStatus": { "Investigar": 352, "Observar": 129, "Pode esperar": 393, "Visita marcada": 0, "Visitado": 0, "Descartado": 0 }
  },
  "fields": [
    {
      "field": "LESTE DO URUCU", "wells": 32, "producing": 28, "petroleum": 4402.9754, "water": 11146.5401,
      "bsw": 0.716842, "uptime": 1, "investigate": 23, "healthy": 0.25, "loss": 23992349,
      "series": [4724.714, 4579.2885, "…", 4402.9754]
    }
  ],
  "topLosses": ["(até 10 itens no formato de /queue)"],
  "firstWellId": "1-BRSA-769-AM"
}
```

| Campo | Significado |
|---|---|
| `totals.byStatus` | Quantos poços em cada situação, já considerando as decisões. A soma é `wells`. |
| `totals.investigateLoss` | Perda (R$/mês) dos poços em "Investigar". |
| `totals.alerts` | Poços cuja situação não é "Pode esperar". |
| `fields[].series` | Petróleo do campo em cada mês do banco (minigráfico dos cartões). |
| `fields[].healthy` | Fração de poços com alerta "Pode esperar". |
| `topLosses` | Até 10 poços com perda > 0, na ordem da fila. |
| `firstWellId` | Primeiro da fila; o frontend o seleciona por padrão. |

---

## `GET /api/v1/queue/wells/{wellId}`

Detalhe de um poço **dentro de uma fila** (`operator` obrigatório, `field` opcional): tudo de `/queue` mais a série mensal, a curva de declínio, os poços parecidos usados no cálculo e o tamanho da fila.

```bash
curl "http://localhost:3333/api/v1/queue/wells/1-BRSA-769-AM?operator=Petrobras"
```

Campos além dos de `/queue`:

| Campo | Significado |
|---|---|
| `series[]` | `{ period, petroleum, water, uptime, rate }` de cada mês do banco; `null` nos meses em que o poço não aparece. `rate` é a vazão por dia produzido. |
| `curve` | Curva de declínio (RN-53) ou `null`: `{ model, qi, factor, decline, clamped, from, to, months, points[] }`. `points` traz a vazão da curva de `from` até o mês da fila; o último ponto é a vazão esperada. |
| `peers` | Poços parecidos (RN-51): `{ criterion, rateMin, rateMax, baseRate, count, operators, petroleum, rate, bsw, uptime, factor }`. `criterion` diz qual etapa da regra valeu (`basin-band`, `basin`, `state-band`, `state`); `rateMin`/`rateMax` é a faixa de vazão base, ou `null` sem faixa. |
| `ownFactor` | Fator mensal da curva (igual a `curve.factor`), ou `null`. |
| `typical` | Curva-tipo dos parecidos com a mesma idade (RN-53), ou `null`: `{ count, scope, peak, peakRate, months, ratio, rate, points[] }`. Presente quando `expectedSource = typical`; `points` vai do pico ao mês da fila. |
| `age` | Meses de produção até o mês da fila; `null` se o poço já produzia no primeiro mês do banco (idade desconhecida, conta como maduro). |
| `peakPeriod` / `fitRestart` | Mês do pico de onde o ajuste partiu e por quê (`young`: poço jovem; `jump`: salto de vazão). Os meses antes dele ficam fora do ajuste. `null` no caso normal. |

Exemplo de `curve` e `peers` do mesmo poço:

```json
{
  "curve": {
    "model": "exponential", "qi": 384.439836, "factor": 0.931602, "decline": 0.068398, "clamped": false,
    "from": "2026-07", "to": "2026-09", "months": 3,
    "points": [
      { "period": "2026-07", "rate": 384.439836 }, { "period": "2026-08", "rate": 358.144883 },
      { "period": "2026-09", "rate": 333.648455 }, { "period": "2026-10", "rate": 310.827537 }
    ]
  },
  "peers": {
    "criterion": "basin-band", "rateMin": 140.183587, "rateMax": 560.734347, "baseRate": 280.367174,
    "count": 6, "operators": 2, "petroleum": 354.3553, "rate": 359.685777, "bsw": 0.732816, "uptime": 0.988575, "factor": 1.018165
  }
}
```
| `contract`, `stream`, `installationType` | Cadastro da ANP. |
| `queueSize` | Quantos poços a fila tem. |

`404` se o poço não estiver nessa fila (outra operadora ou fora do campo pedido).

---

## `GET /api/v1/queue/wells`

Todos os poços da fila, só com código, campo e posição. Serve para preencher seletores sem paginar (a maior fila, da 3R Potiguar, tem cerca de 2,8 mil poços e 180 KB).

```json
{ "data": [{ "wellId": "1-BRSA-769-AM", "field": "ARARA AZUL", "rank": 1 }] }
```

---

## `GET /api/v1/queue/export.csv`

A fila completa (`operator` obrigatório, `field` opcional) em CSV: colunas da ANP mais posição, BSW, tempo produzindo, vazão por dia produzido, vazão esperada e sua origem, petróleo esperado, desvio da vazão, as duas parcelas da perda, R$ em risco, situação, motivos e observação. Separado por ponto e vírgula, com vírgula decimal, em UTF-8 com BOM (abre direto no Excel). Vem como anexo, com o nome `ruma-fila-<operadora>-<mês>.csv`.

```bash
curl -OJ "http://localhost:3333/api/v1/queue/export.csv?operator=Petrobras"
```

---

## `GET /api/v1/wells/{wellId}/neighbors`

Poços parecidos com um poço de **qualquer** operadora, pela mesma regra da fila (RN-51), do mais próximo ao mais distante em vazão base. Traz também as operadoras da bacia.

| Parâmetro | Tipo | Padrão |
|---|---|---|
| `page` | inteiro ≥ 1 | `1` |
| `pageSize` | 1 a 200 | `10` |

```bash
curl "http://localhost:3333/api/v1/wells/7-BA-463D-BA/neighbors?pageSize=2"
```

```json
{
  "wellId": "7-BA-463D-BA",
  "operator": "Petrobras",
  "basin": "Recôncavo",
  "period": "2026-10",
  "previousPeriod": "2026-09",
  "criterion": "basin-band",
  "baseRate": 17.288284,
  "rateMin": 8.644142,
  "rateMax": 34.576568,
  "operators": [
    { "operator": "Petrobras", "wells": 654, "petroleum": 10824.0449, "perWell": 11.346, "bsw": 0.967368, "uptime": 0.922715 },
    { "operator": "PetroRecôncavo", "wells": 259, "petroleum": 3774.4563, "perWell": 10.0919, "bsw": 0.899405, "uptime": 0.991935 }
  ],
  "peers": {
    "data": [
      { "wellId": "7-CS-258-BA", "operator": "PetroRecôncavo", "field": "CASSARONGONGO", "petroleum": 16.5534, "bsw": 0.727105, "uptime": 1, "rate": 16.5534, "baseRate": 17.296469, "change": -0.038956 },
      { "wellId": "7-MG-215-BA", "operator": "PetroRecôncavo", "field": "MIRANGA", "petroleum": 16.5611, "bsw": 0.954948, "uptime": 1, "rate": 16.5611, "baseRate": 17.32384, "change": 0.019703 }
    ],
    "meta": { "page": 1, "pageSize": 2, "total": 219, "totalPages": 110 }
  }
}
```

`criterion`, `baseRate`, `rateMin` e `rateMax` dizem qual regra escolheu os poços (RN-51). `peers` é exatamente o conjunto usado nas medianas de `peers` no detalhe do poço. Um parecido pode ter `petroleum: 0` no mês, se produziu só no mês anterior. `operators` traz **todas** as operadoras da bacia, inclusive a do poço, com medianas por poço (`perWell`, `bsw`, `uptime`).

---

## `GET /api/v1/fields`

Campos de uma operadora (pelo campo principal de cada poço), em ordem alfabética. Parâmetro obrigatório: `operator`.

```json
{ "data": ["ARARA AZUL", "BURACICA", "LESTE DO URUCU"] }
```

---

## Decisões

Regras completas em [regras-de-negocio.md, seção 8](regras-de-negocio.md#8-decisões).

### `PUT /api/v1/decisions/{wellId}`

```bash
curl -X PUT "http://localhost:3333/api/v1/decisions/4-LUC-3-AM" \
  -H "Content-Type: application/json" \
  -d '{ "status": "Visita marcada", "note": "Equipe do Polo Urucu na quinta." }'
```

| Campo do corpo | Obrigatório | Descrição |
|---|---|---|
| `status` | sim | `Visita marcada`, `Visitado` ou `Descartado`. |
| `note` | para `Visitado` e `Descartado` | Até 500 caracteres. |

Resposta 200:

```json
{ "wellId": "4-LUC-3-AM", "status": "Visita marcada", "note": "Equipe do Polo Urucu na quinta.", "period": "2026-10", "decidedAt": "2026-12-01T13:22:41.512Z" }
```

| Status | Quando |
|---|---|
| 400 | `status` inválido, observação faltando ou longa demais. |
| 404 | O poço não existe no banco. |
| 409 | Transição não permitida: já há decisão (reabra antes), ou `Visitado` sem `Visita marcada`. |

### `DELETE /api/v1/decisions/{wellId}`

Reabre o alerta: apaga a decisão e o poço volta à situação calculada. Responde `204` sempre, mesmo se não havia decisão.

### `GET /api/v1/decisions`

Todas as decisões, da mais recente para a mais antiga: `{ "data": [ ...decisões ] }`. Para ver as decisões de uma operadora com os dados do poço, use `GET /api/v1/queue?operator=…&status=decided`.

---

## Parâmetros da fila

Limites, preço do barril e destaques usados no cálculo da fila. Valem para toda a equipe. Regras em [regras-de-negocio.md, seção 10](regras-de-negocio.md#10-parâmetros-da-fila), com a tabela de todos os parâmetros.

Os valores ficam **em unidades de gente**: `10` = 10%, `517` = R$ 517/bbl, `0.85` = fator 0,85.

### `GET /api/v1/parameters`

```json
{
  "values": { "investigateDrop": 10, "observeDrop": 3.5, "barrelPrice": 517, "lossDays": 30, "…": "…" },
  "defaults": { "investigateDrop": 10, "…": "…" },
  "customized": [],
  "updatedAt": null,
  "definitions": [
    {
      "key": "investigateDrop",
      "label": "Queda para investigar",
      "description": "Produção este percentual ou mais abaixo do esperado leva o poço para \"Investigar\".",
      "group": "triage",
      "unit": "percent",
      "type": "number",
      "default": 10, "min": 1, "max": 90, "step": 0.5
    }
  ]
}
```

| Campo | Significado |
|---|---|
| `values` | Valores em uso (salvos ou padrão), um por chave. |
| `customized` | Chaves com valor diferente do padrão. |
| `updatedAt` | Última alteração; `null` se tudo está no padrão. |
| `definitions[]` | Como mostrar cada parâmetro: `label`, `description`, `group` (`triage`, `value`, `advanced`), `section` (`calculation` ou `display`, no grupo avançado), `unit`, `type` (`number` ou `text`), `default`, faixa (`min`, `max`, `step`, `integer`) ou `maxLength`. A tela de Parâmetros é montada a partir desta lista. |

### `PUT /api/v1/parameters`

Salva só as chaves enviadas em `values`. A fila é recalculada na hora para todo mundo. Responde o mesmo formato do `GET`.

```bash
curl -X PUT "http://localhost:3333/api/v1/parameters" \
  -H "Content-Type: application/json" \
  -d '{ "values": { "investigateDrop": 20, "barrelPrice": 600, "barrelPriceNote": "Brent US$ 105 × R$ 5,70 em nov/2026" } }'
```

| Status | Quando |
|---|---|
| 200 | Salvo. |
| 400 | Valor fora da faixa, decimal num parâmetro inteiro, chave desconhecida, ou regra entre parâmetros quebrada (ex.: queda para observar maior ou igual à de investigar). `details` diz qual parâmetro e por quê. Nada é gravado. |

### `DELETE /api/v1/parameters`

Volta todos os parâmetros ao padrão. Responde o mesmo formato do `GET`.

### `POST /api/v1/parameters/simulate`

Calcula, sem gravar, como ficaria a fila de uma operadora com os valores em teste. Conta pelo **alerta calculado** (as decisões não dependem dos parâmetros). No exemplo, subir a queda para investigar de 10% para 20% tira 66 poços de "Investigar"; a perda total não muda, porque ela vem do esperado, e não do limite.

```bash
curl -X POST "http://localhost:3333/api/v1/parameters/simulate" \
  -H "Content-Type: application/json" \
  -d '{ "operator": "Petrobras", "values": { "investigateDrop": 20 } }'
```

```json
{
  "current": { "wells": 874, "byAlert": { "Investigar": 352, "Observar": 129, "Pode esperar": 393 }, "loss": 87377387, "investigateLoss": 84631302 },
  "preview": { "wells": 874, "byAlert": { "Investigar": 286, "Observar": 195, "Pode esperar": 393 }, "loss": 87377387, "investigateLoss": 80128297 }
}
```

| Campo do corpo | Descrição |
|---|---|
| `operator` | Obrigatório. Operadora da fila. |
| `field` | Opcional. Campo. |
| `values` | Alterações a testar, como no `PUT`. Mesmas validações (400 se inválidas). |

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
| `wells` | Poços listados pela ANP no mês. **Cuidado:** nov e dez/2025 listam ~2 mil poços fechados a mais (ver [observações](regras-de-negocio.md#9-observações-sobre-os-dados-atuais)). |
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

## `POST /api/v1/imports`

Envia um CSV da ANP para o banco. O **corpo é o conteúdo do arquivo**, sem edição (até 30 MB), com `Content-Type: text/csv` ou `application/octet-stream`. Segue as mesmas regras da carga inicial (RN-11 a RN-17), e a fila é recalculada na próxima consulta.

| Parâmetro | Descrição |
|---|---|
| `fileName` (query) | Nome do arquivo, só para registro. Sem pastas. Padrão: `upload.csv`. |

```bash
curl -X POST --data-binary @dadosPublicosPocos/2026_10_producao_Terra.csv \
  -H "Content-Type: text/csv" \
  "http://localhost:3333/api/v1/imports?fileName=2026_10_producao_Terra.csv"
```

```json
{ "file": "2026_10_producao_Terra.csv", "status": "imported", "periods": ["2026-10"], "replacedPeriods": ["2026-10"], "rows": 6438, "records": 6285 }
```

| Status | Quando |
|---|---|
| 201 | Importado (`status: imported`). `replacedPeriods` lista os meses substituídos. |
| 200 | Ignorado: conteúdo idêntico a um arquivo já importado (`status: skipped`, com `reason`). |
| 400 | Corpo vazio ou `fileName` inválido. |
| 413 | Arquivo maior que 30 MB. |
| 422 | Não é a exportação de Produção por Poço da ANP (a mensagem diz quais colunas faltam). |

---

## `DELETE /api/v1/periods/{period}`

Remove um mês inteiro (`AAAA-MM`) do banco e recalcula a fila. Responde `204`, ou `404` se o mês não existe. **Atenção (RN-19):** se a planilha do mês continuar em `dadosPublicosPocos/`, o mês volta na próxima vez que o backend subir.

---

## Poços parados

Regras em [regras-de-negocio.md, seção 11](regras-de-negocio.md#11-poços-parados) (RN-80 a RN-89).

### `GET /api/v1/idle`

| Parâmetro | Padrão | Descrição |
|---|---|---|
| `operator`, `field`, `basin` | — | Escopo. Informe ao menos um (senão, 400). Filtros exatos, sem diferenciar maiúsculas. |
| `layer` | `history` | `history` (produziu no banco e parou, RN-80) ou `registry` (fechado só no cadastro, RN-87). |
| `status` | `active` | `active` (sem os descartados), `discarded` ou `all`. |
| `confidence` | — | `alta`, `média` ou `baixa`. |
| `search` | — | Busca no código do poço, campo e operadora. |
| `sort` | `score` | `score` (receita provável × confiança), `revenue` ou `idle` (meses parado). |
| `page`, `pageSize` | 1, 20 | Máximo 200 por página. |

```bash
curl 'http://localhost:3333/api/v1/idle?operator=Petrobras&pageSize=1'
```

```json
{
  "data": [{
    "rank": 2, "wellId": "7-RUC-62HP-AM", "layer": "history", "operator": "Petrobras", "field": "RIO URUCU",
    "basin": "Solimões", "state": "Amazonas", "situation": "FECHADO", "registered": true,
    "lastPeriod": "2026-03", "monthsIdle": 7, "preRate": 44.92, "preBsw": 0.9367,
    "low": 27.62, "probable": 44.33, "high": 107.73,
    "revenueLow": 5212000, "revenueYear": 8365886, "revenueHigh": 20329000,
    "confidence": "alta", "confidenceReasons": ["18 vizinhos produzindo para comparar"],
    "peers": 18, "sameFormationPeers": 0, "peerMedianRate": 52.46, "score": 8365886,
    "inQueue": true, "decision": null
  }],
  "meta": {
    "operator": "Petrobras", "field": "", "basin": "", "period": "2026-10", "layer": "history",
    "totals": { "history": { "wells": 112, "probable": 935.93, "revenueYear": 176600000 }, "registry": { "wells": 763, "probable": 7723.08, "revenueYear": 1457400000 } },
    "counts": { "alta": 88, "média": 23, "baixa": 1 },
    "evaluation": { "samples": 352, "trainSamples": 220, "testSamples": 132, "testedOn": ["2026-08", "2026-09", "2026-10"],
      "modelError": 0.4823, "baselineError": 0.4669, "usesModel": false, "baselineFactor": 0.987,
      "bandLow": 0.6229, "bandHigh": 2.43, "coverage": 0.6136, "ready": true, "uptime": 0.889 },
    "page": 1, "pageSize": 1, "total": 112, "totalPages": 112
  }
}
```

- Vazões em bbl/dia (antes de parar: por dia produzido). Receitas em R$ por ano, a `barrelPrice`.
- `rank` é a posição no escopo e na camada, e não muda com filtros. `meta.totals` não conta os descartados.
- `evaluation`: erro típico (mediana do erro, em fração) do modelo e da referência no teste; `usesModel` diz quem estima (RN-84). `coverage` é a fração das voltas do teste dentro da faixa. `uptime` é a fração do tempo operando (média dos poços produzindo no mês de referência) usada na receita por ano.

### `GET /api/v1/idle/wells/{wellId}`

Tudo da linha, mais `latitude`, `longitude`, `depth`, `formation`, `category`, `reclassification`, `factor` (razão de retorno estimada), `method` (`model`, `baseline` ou `neighbors`), `signals` (hipóteses sobre a parada, RN-86), `drivers` (o que mais pesou no modelo, quando é ele que estima), `neighbors` (até 20, com distância, vazão e se é da mesma formação) e `series` (mês a mês). Neste detalhe, `rank` é a posição entre todos os poços da camada, de todas as operadoras. 404 se o poço não é um poço parado.

### `GET /api/v1/idle/areas` e `GET /api/v1/idle/ids?operator=`

`areas`: `{ period, fields: [{ field, basin, history, registry, revenueYear }], basins: [...] }`, pela receita provável. `ids`: `{ data: ["7-RUC-62HP-AM", …] }`, os parados "com histórico" da operadora.

### `PUT /api/v1/idle/decisions/{wellId}` e `DELETE`

Corpo `{ "status": "Avaliar reativação" | "Reativação proposta" | "Descartado", "note": "…" }`. `Descartado` exige `note` (400). De `Avaliar reativação` pode ir para `Reativação proposta`; outra troca responde 409 e pede reabrir (`DELETE`, idempotente, 204). Independente da decisão da fila (RN-88).

### `POST /api/v1/idle/dossier`

Corpo: `wellId` **ou** escopo (`operator`, `field`, `basin`), e `audience` (`operator`, padrão, ou `buyer`). Responde em Server-Sent Events:

```text
event: start    data: {"source":"ia","cached":false}      (ou "modelo": texto padrão, sem IA)
event: delta    data: {"text":"O poço 7-RUC-62HP-AM…"}   (vários)
event: replace  data: {"text":"…","source":"modelo","notice":"…"}   (o provedor falhou no meio: troque tudo)
event: done     data: {}
```

Limite de 10 dossiês por minuto por IP (429 com `Retry-After`). O texto fica em cache pelo hash dos fatos (RN-89).

## Ajuda: `GET /api/v1/help/topics` e `POST /api/v1/help/ask`

O chat "Ajuda do Ruma" responde de duas formas:

1. **Dataset** (`src/modules/help/help.dataset.ts`): perguntas prontas com resposta revisada, de uso da tela e técnicas. `GET /api/v1/help/topics` devolve todas, mais as perguntas iniciais (`starters`). O frontend responde localmente o que casa com o matcher (`help.matcher.ts`, cópia idêntica em `frontend/src/domain/help.ts`).
2. **Assistente (IA)**: o que não casa vai para `POST /api/v1/help/ask`, que responde em **Server-Sent Events**.

```http
POST /api/v1/help/ask
{ "question": "Quais poços têm o maior R$ em risco?", "operator": "Petrobras", "field": "RIACHO OURICURI", "history": [{ "question": "…", "answer": "…" }] }
```

| Evento | Dados | Significado |
|---|---|---|
| `topic` | `{ topicId }` | a pergunta tem resposta pronta |
| `start` | `{ source: "ia" }` | a IA aceitou a pergunta; o texto vem em `delta` |
| `delta` | `{ text }` | pedaço da resposta |
| `refusal` | `{ reason, message }` | `fora_de_contexto`, `sem_dados` ou `sem_operadora`: mensagem fixa (descarta os `delta`) |
| `unavailable` | `{}` | IA não configurada: o frontend mostra sugestões do manual |
| `error` | `{ code, message }` | falha do provedor (`PROVIDER_ERROR`, `PROVIDER_RATE_LIMITED`, `TIMEOUT`); descarta os `delta` |
| `done` | `{}` | sempre o último |

**O que a IA recebe.** Regras, o dataset inteiro como base de conceitos (com os parâmetros atuais) e um retrato dos dados de até ~8 mil tokens: parâmetros, mês da fila, resumo e os 10 primeiros poços da fila do escopo e, se a pergunta citar um código de poço da fila, os últimos 12 meses dele. Sem `operator`, só os parâmetros. Observações das decisões não entram (texto livre de usuários).

**Garantias.**
- A primeira linha da resposta do modelo tem de ser `STATUS: respondida|fora_de_contexto|sem_dados`. O backend segura o stream até lê-la; qualquer coisa diferente de `respondida` (ou linha ausente) vira mensagem fixa (`help.messages.ts`). Se a resposta repetir o marcador interno do prompt ou as marcações `<dados>`, é interrompida e trocada pela recusa.
- Pergunta com no máximo 500 caracteres; pergunta, histórico e dados passam por limpeza de caracteres de controle e de `< > { }`. O histórico (últimas 5 trocas) vai citado dentro da mensagem do usuário, nunca como fala do modelo.
- 10 perguntas por minuto por IP (`429` + `Retry-After`).
- Log só com metadados (origem, resultado, provedor, duração). O texto da pergunta só com `HELP_LOG_QUESTIONS=true`.

**Provedor.** `src/llm/`: a interface `LlmProvider` e os adaptadores `gemini` (API nativa, `streamGenerateContent` com SSE) e `openai-compatible`. Configuração em `.env` (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`, `LLM_BASE_URL`, `LLM_TIMEOUT_MS`). Sem chave, a API sobe e a ajuda responde só com o dataset. Para outro provedor, crie um adaptador que implemente `stream()` e registre em `llm.factory.ts`.

**Testes.** `tests/help.ts` (matcher, trava de STATUS, contexto, serviço, injeção com um modelo falso que obedece a tudo, adaptadores e rotas). `tests/help-eval.ts` roda contra o provedor real só com `HELP_EVAL=1`.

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
2. Escreva o SQL no repositório (`*.repository.ts`) e as regras no serviço (`*.service.ts`). As rotas e os controllers não têm SQL nem regra de negócio.
3. Registre a rota em `*.routes.ts` e, se for um módulo novo, monte-o em `src/app.ts`.
4. Atualize **`src/docs/openapi.ts`** (Swagger) **e este arquivo**.
5. Se o frontend for usar a rota, acrescente o tipo em `frontend/src/api/types.ts` e a função em `frontend/src/api/ruma.ts`.
6. Cubra a rota em `tests/` e rode `npm test`.
