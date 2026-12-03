# Modelo de dados

O banco é um **arquivo SQLite** em `backend/data/ruma.sqlite` (configurável em `DATABASE_PATH`). Ele é criado na primeira subida e **persiste** entre reinicializações. Não há servidor de banco para instalar: o SQLite vem embutido no Node (`node:sqlite`).

Para inspecionar o banco, use qualquer cliente SQLite (por exemplo, a extensão "SQLite Viewer" do VS Code, ou o DB Browser for SQLite). Abra só para leitura enquanto a API estiver no ar.

## Tabelas

```text
source_files 1 ──── N well_production          decisions               well_registry            app_meta
(um CSV importado)      (um poço em um mês)    (uma por poço e tipo)   (Tabela de Poços da ANP) (chave → valor)
```

`decisions` se liga a `well_production` pelo código do poço (`well_id`), sem chave estrangeira: a decisão é do poço, não de um mês, e sobrevive à remoção de meses.

### `well_production`: um poço em um mês

Chave primária: **(`well_id`, `period`)**. Por isso não existe registro duplicado do mesmo poço no mesmo mês.

| Coluna | Tipo | Descrição |
|---|---|---|
| `well_id` | TEXT | Nome Poço ANP. |
| `period` | TEXT | Mês `AAAA-MM`. O banco recusa outro formato (CHECK). |
| `well_operator_name` | TEXT | Nome do poço na operadora. |
| `state`, `basin` | TEXT | Estado e bacia. |
| `field` | TEXT | Campo principal (o de maior produção no mês). |
| `fields` | TEXT (JSON) | Lista de todos os campos do mês, ex.: `["MAIOR","MENOR"]`. |
| `operator` | TEXT | Operadora naquele mês. |
| `contract`, `installation`, `installation_type`, `stream` | TEXT | Contrato, instalação de destino, tipo da instalação e corrente. |
| `api` | REAL ou NULL | Grau API. |
| `oil`, `condensate`, `petroleum`, `water` | REAL | Médias diárias, bbl/dia. |
| `gas_assoc`, `gas_non_assoc`, `gas_total` | REAL | Médias diárias, mil m³/dia. |
| `gas_royalties` | REAL | m³/mês. |
| `hours` | REAL | Horas produzindo no mês (a maior entre as linhas repetidas). |
| `source_rows` | INTEGER | Linhas do CSV somadas neste registro. |
| `source_file_id` | INTEGER | Arquivo de origem (`source_files.id`). Apagar o arquivo apaga seus registros (ON DELETE CASCADE). |

Índices: `(period, operator)` para a fila de uma operadora em um mês, `(basin, period)` para comparar poços da bacia e `(source_file_id)` para a limpeza na carga.

`bsw` e `uptime` **não são colunas**: são calculados na leitura (RN-30, RN-31).

### `source_files`: arquivos importados

| Coluna | Tipo | Descrição |
|---|---|---|
| `id` | INTEGER | Identificador. |
| `file_name` | TEXT | Nome do arquivo na pasta. |
| `sha256` | TEXT, único | Hash do conteúdo. Garante que o mesmo arquivo não entra duas vezes. |
| `row_count` | INTEGER | Linhas de dados válidas. |
| `anp_updated_at` | TEXT ou NULL | "Data de atualização" da ANP, como veio. |
| `imported_at` | TEXT | Data e hora da importação (ISO 8601, UTC). |
| `superseded_at` | TEXT ou NULL | Quando todos os meses do arquivo foram substituídos por outro. Arquivo substituído fica registrado para não voltar a valer (RN-16) e não aparece em `/api/v1/imports`. |

### `decisions`: decisões da triagem e dos poços parados

Uma linha por poço e tipo (chave primária `well_id`, `kind`).

| Coluna | Tipo | Descrição |
|---|---|---|
| `well_id` | TEXT | Código do poço, como está em `well_production` (ou o nome da Tabela de Poços, para poço só do cadastro). |
| `kind` | TEXT | `queue` (fila de investigação, RN-60) ou `idle` (poços parados, RN-88). |
| `status` | TEXT | Em `queue`: `Visita marcada`, `Visitado` ou `Descartado`. Em `idle`: `Avaliar reativação`, `Reativação proposta` ou `Descartado`. O banco recusa outra combinação. |
| `note` | TEXT | Observação, até 500 caracteres. |
| `period` | TEXT ou NULL | Mês da fila quando a decisão foi tomada. |
| `decided_at` | TEXT | Data e hora (ISO 8601, UTC). |

### `well_registry`: Tabela de Poços da ANP

Um poço por linha (chave primária `well_key`: o nome sem traços nem zeros à esquerda, `1-ABV-1D-RN` = `1ABV 0001D RN`). Substituída inteira a cada arquivo novo. Substituiu `well_locations` na migração 5.

| Coluna | Tipo | Descrição |
|---|---|---|
| `well_key`, `well_name` | TEXT | Chave de comparação e nome como veio (`POCO`). |
| `latitude`, `longitude` | REAL ou NULL | `LATITUDE_BASE_DD`, `LONGITUDE_BASE_DD`. Sem coordenada, o poço continua no cadastro e fica fora do mapa. |
| `situation` | TEXT | `SITUACAO`, em maiúsculas (ex.: `FECHADO`). |
| `category`, `reclassification` | TEXT | `CATEGORIA` e `RECLASSIFICACAO` (ex.: `PRODUTOR COMERCIAL DE PETRÓLEO`). |
| `formation` | TEXT | `GEOLOGIA_FORMACAO_FINAL` (vazio em 86% dos poços fechados). |
| `depth_m` | REAL ou NULL | `PROFUNDIDADE_SONDADOR_M`; na falta, medida ou vertical. Zero vira NULL. |
| `field`, `basin`, `operator`, `state` | TEXT | Campo, bacia, operadora e estado do cadastro. |
| `onshore` | INTEGER ou NULL | 1 em terra, 0 no mar (`TERRA_MAR`). |
| `source` | TEXT | Nome do arquivo de origem. |

Um arquivo só com nome, latitude e longitude também é aceito; as outras colunas ficam vazias.

### `parameters`: parâmetros da fila alterados

Só os parâmetros **diferentes do padrão** (RN-71). Um parâmetro ausente usa o padrão definido em `src/modules/parameters/parameters.definitions.ts`.

| Coluna | Tipo | Descrição |
|---|---|---|
| `key` | TEXT | Chave do parâmetro (ex.: `investigateDrop`). Chave primária. |
| `value` | TEXT | Valor, em unidades de gente (`20` = 20%). Números são guardados como texto e convertidos na leitura. |
| `updated_at` | TEXT | Quando foi salvo (ISO 8601, UTC). |

### `app_meta`: valores da aplicação

| Chave | Valor |
|---|---|
| `data_version` | Número que sobe a cada importação ou remoção de mês. A API compara com o que tem em cache para saber quando reler a produção e recalcular a fila (RN-59). |
| `params_version` | Número que sobe a cada alteração de parâmetro. Faz a API recalcular a fila sem reler a produção. |
| `locations_sha` | Hash do último arquivo da Tabela de Poços importado. Arquivo igual não é relido; vazio força a próxima carga. |

### `schema_migrations`: controle de versão do esquema

Registra quais migrações já rodaram. As migrações ficam em `src/database/migrations.ts` e rodam sozinhas ao abrir o banco. Uma migração aplicada **nunca é editada**: mudanças no esquema entram como uma versão nova no fim da lista.

## De onde vem cada campo

| Coluna do CSV da ANP | Coluna no banco | Campo na API |
|---|---|---|
| Nome Poço ANP | `well_id` | `wellId` |
| Nome Poço Operador | `well_operator_name` | `wellOperatorName` |
| Estado | `state` | `state` |
| Bacia | `basin` | `basin` |
| Campo | `field`, `fields` | `field`, `fields` |
| Operador | `operator` | `operator` |
| Número do Contrato | `contract` | `contract` |
| Período | `period` | `period` |
| Óleo (bbl/dia) | `oil` | `oil` |
| Condensado (bbl/dia) | `condensate` | `condensate` |
| Petróleo (bbl/dia) | `petroleum` | `petroleum` |
| Gás Natural (Mm³/dia) Assoc | `gas_assoc` | `gasAssoc` |
| Gás Natural (Mm³/dia) N Assoc | `gas_non_assoc` | `gasNonAssoc` |
| Gás Natural (Mm³/dia) Total | `gas_total` | `gasTotal` |
| Volume Gás Royalties (m³/mês) | `gas_royalties` | `gasRoyalties` |
| Água (bbl/dia) | `water` | `water` |
| Instalação Destino | `installation` | `installation` |
| Tipo Instalação | `installation_type` | `installationType` |
| Tempo de Produção (hs por mês) | `hours` | `hours` |
| Corrente | `stream` | `stream` |
| Grau API | `api` | `api` |
| Data de atualização | `source_files.anp_updated_at` | `anpUpdatedAt` (em `/periods` e `/imports`) |
| (calculado) | | `bsw`, `uptime` |
| (rastreio) | `source_rows`, `source_file_id` | `sourceRows`, `sourceFile` |

## Consultas úteis

```sql
-- Produção total por mês
SELECT period, ROUND(SUM(petroleum)) AS petroleo_bbl_dia, SUM(petroleum > 0) AS produzindo
FROM well_production GROUP BY period ORDER BY period;

-- Poços que pararam de um mês para o outro
SELECT atual.well_id, anterior.petroleum AS antes
FROM well_production atual
JOIN well_production anterior ON anterior.well_id = atual.well_id AND anterior.period = '2026-09'
WHERE atual.period = '2026-10' AND atual.petroleum = 0 AND anterior.petroleum > 0;
```
