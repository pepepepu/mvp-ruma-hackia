# Ruma · Backend

API simples em **TypeScript + Express** que guarda a **Produção por Poço da ANP** em um banco **SQLite local**, calcula a **fila de investigação** de cada operadora com **parâmetros ajustáveis** (limites, preço do barril), guarda as **decisões** da triagem e expõe tudo por HTTP para o frontend (`../frontend`).

Ao subir, o backend:

1. cria (ou abre) o banco em `backend/data/ruma.sqlite` e aplica as migrações;
2. **importa os CSVs** da pasta `dadosPublicosPocos/` (nov/2025 a out/2026); os que já foram importados são ignorados;
3. abre a API em <http://localhost:3333>, com a documentação Swagger em <http://localhost:3333/docs>.

| Documento | Conteúdo |
|---|---|
| [docs/regras-de-negocio.md](docs/regras-de-negocio.md) | Glossário, regras de carga, da fila de investigação, das decisões e dos parâmetros (com a tabela de todos eles), e observações sobre os dados. **Comece por aqui.** |
| [docs/endpoints.md](docs/endpoints.md) | Cada rota, com parâmetros, exemplos reais e erros. |
| [docs/modelo-de-dados.md](docs/modelo-de-dados.md) | Tabelas, colunas e a correspondência CSV → banco → API. |
| <http://localhost:3333/docs> | Swagger: documentação interativa, para testar as rotas no navegador. |

---

## Rodar

Requisito: **Node.js 24 ou mais recente** (testado no 26). Não precisa de Docker nem de banco instalado.

```bash
cd backend
npm install
npm run dev
```

A primeira subida importa os 12 arquivos em cerca de 3 segundos (cerca de 75 mil registros). As próximas reaproveitam o banco e sobem na hora.

```text
INFO  Importado 2026_10_producao_Terra.csv: 2026-10 · 6285 poços/mês de 6438 linhas (602 ms)
INFO  API no ar em http://localhost:3333 · documentação em http://localhost:3333/docs
```

Para testar:

```bash
curl http://localhost:3333/health
curl "http://localhost:3333/api/v1/queue?operator=Petrobras&pageSize=5"
curl "http://localhost:3333/api/v1/production?period=latest&operator=Petrobras&sort=petroleum&pageSize=5"
```

Para subir backend e frontend juntos, use `npm run dev` na raiz do repositório (veja o [README da raiz](../README.md)).

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe a API e reinicia quando um arquivo muda. |
| `npm start` | Sobe a API (sem recarga). |
| `npm run seed` | Só roda a carga dos CSVs, sem subir a API. |
| `npm test` | Testes da leitura do CSV, da carga, do cálculo da fila, das decisões e de todas as rotas (banco em memória). |
| `npm run typecheck` | Checagem de tipos do TypeScript. |

### Configuração

Tudo tem padrão; para mudar, copie `.env.example` para `.env`.

| Variável | Padrão | Descrição |
|---|---|---|
| `PORT` | `3333` | Porta HTTP. |
| `DATABASE_PATH` | `data/ruma.sqlite` | Arquivo do banco (relativo a `backend/`). |
| `DATA_DIR` | `../dadosPublicosPocos` | Pasta dos CSVs da carga (relativa a `backend/`). |
| `SEED_ON_START` | `true` | Importar os CSVs ao subir. |
| `CORS_ORIGIN` | `*` | Origens liberadas, separadas por vírgula (ex.: `http://localhost:5173`). |

### Tarefas comuns

- **Adicionar um mês novo:** baixe o CSV da ANP (painel CDP → Produção por Poço → ambiente Terra → "Exportar p/ csv") e envie pela tela **Dados e fontes** do frontend. Para que o mês faça parte da carga inicial de todo mundo, coloque também o arquivo, sem editar, em `dadosPublicosPocos/` e faça commit.
- **A ANP corrigiu um mês já importado:** envie o arquivo novo (ou troque-o na pasta e reinicie). O mês inteiro é substituído (RN-13), e a versão antiga não volta a valer (RN-16).
- **Remover um mês:** pelo ícone de lixeira em Dados e fontes. Se o arquivo continuar em `dadosPublicosPocos/`, o mês volta na próxima subida (RN-19).
- **Recomeçar do zero:** apague `backend/data/` e suba de novo. As decisões também são apagadas.

---

## Arquitetura

```text
backend/
├── src/
│   ├── server.ts               ponto de entrada: banco → migrações → carga → HTTP
│   ├── app.ts                  monta o Express (middlewares, rotas, Swagger); sem abrir porta
│   ├── config/env.ts           variáveis de ambiente com padrão e validação
│   ├── database/
│   │   ├── connection.ts       abre o SQLite (WAL, foreign keys) e oferece transaction()
│   │   ├── migrations.ts       esquema versionado
│   │   └── data-version.ts     versão dos dados, que invalida o cache da fila
│   ├── seed/
│   │   ├── anp-csv.ts          leitura do CSV da ANP (funções puras)
│   │   ├── importer.ts         grava no banco: idempotência, substituição de mês, transação
│   │   └── cli.ts              `npm run seed`
│   ├── modules/                um módulo por assunto
│   │   ├── production/         produção, poços, meses e operadoras
│   │   │   ├── production.routes.ts      URL → controller
│   │   │   ├── production.controller.ts  valida entrada e responde (sem SQL)
│   │   │   ├── production.schemas.ts     validação dos parâmetros (zod)
│   │   │   ├── production.repository.ts  SQL e conversão para o formato da API
│   │   │   ├── production.metrics.ts     BSW, tempo produzindo
│   │   │   └── production.types.ts       formatos de resposta
│   │   ├── queue/              fila de investigação
│   │   │   ├── queue.engine.ts   cálculo (funções puras): vazão normalizada, curva de declínio, poços parecidos, R$ em risco, alerta, ordem
│   │   │   ├── queue.dataset.ts  lê a produção do banco no formato do cálculo
│   │   │   ├── queue.service.ts  cache, decisões sobrepostas, filtros e paginação
│   │   │   ├── queue.csv.ts      exportação em CSV
│   │   │   └── queue.routes.ts / .schemas.ts / .types.ts
│   │   ├── decisions/          decisões: repositório, regras de transição (service) e rotas
│   │   ├── parameters/         parâmetros da fila
│   │   │   ├── parameters.definitions.ts  fonte única: rótulo, explicação, padrão e faixa de cada parâmetro
│   │   │   ├── parameters.service.ts      validação, regras entre parâmetros, conversão para o cálculo
│   │   │   └── parameters.repository.ts / .routes.ts
│   │   ├── imports/            arquivos importados, envio de CSV e remoção de mês
│   │   └── health/             /health
│   ├── docs/openapi.ts         especificação OpenAPI exibida no Swagger
│   └── shared/                 erros HTTP, validação, middlewares, logger
├── tests/                      node:test; o banco de teste fica em memória
│   └── fixtures/               amostra real da ANP (set/2026)
└── docs/                       documentação para o time
```

O caminho de uma requisição: **rota → controller** (valida com zod) **→ serviço** (regras de negócio, quando há) **→ repositório** (SQL) **→ JSON**. Qualquer erro sobe para o `errorHandler`, que responde sempre no formato `{ error: { code, message, details? } }`.

### Decisões técnicas

| Decisão | Por quê |
|---|---|
| **SQLite embutido (`node:sqlite`)** | O banco sobe junto com a API, persiste em um arquivo e não exige instalar nada: nem Docker, nem dependência nativa para compilar. Para o volume atual (75 mil linhas), sobra. Se um dia houver vários usuários escrevendo ao mesmo tempo, o caminho natural é o PostgreSQL. Como o SQL está isolado nos repositórios, a troca não espalha mudança pelo código. |
| **TypeScript executado direto pelo Node** | O Node 24+ remove os tipos sozinho, então não há etapa de build nem `dist/`. Por isso o código usa só sintaxe "apagável" (sem `enum` nem `namespace`; `erasableSyntaxOnly` no tsconfig) e importa com a extensão `.ts`. |
| **Seed idempotente por hash** | A carga roda a cada subida sem duplicar e sem custo. |
| **Leitura do CSV e cálculo da fila portados do frontend, sem mudar regra** | A integração não altera nenhum número que o time já conhecia. Os testes de `tests/queue.ts` repetem os cenários que o frontend testava. Mudanças de regra (ver RN em aberto, seção 7.4) ficam para uma decisão separada. |
| **Fila calculada no servidor e paginada** | O frontend precisava carregar a base inteira (75 mil registros) porque cada poço é comparado com vizinhos de outras operadoras. Agora ele pede só a página que mostra (cerca de 15 KB). |
| **Cache em memória invalidado por versão** | Calcular a fila leva cerca de 0,5 s na primeira vez; depois, milissegundos. A versão fica no banco (`app_meta`), então até a carga por outro processo invalida o cache. |
| **Decisões no servidor** | Ficam compartilhadas pela equipe e permitem filtrar por situação no servidor (sem isso, o filtro "Visita marcada" teria que rodar no navegador sobre a fila inteira). |
| **Parâmetros desconhecidos dão 400** | Um erro de digitação não devolve silenciosamente dados sem filtro. |
| **Testes com `node:test` e nomes sem `.test.ts`** | Sem dependência extra, e o Vitest do frontend não tenta rodar os testes do backend. |

---

## O que vem depois

- Decidir os pontos em aberto da fila ([seção 7.4 das regras](docs/regras-de-negocio.md#74-pontos-em-aberto)): piso de ruído no R$ em risco, curva hiperbólica para poços novos, poço ausente do arquivo tratado como parado, decisões que expiram com o mês.
- Histórico de alterações de parâmetros (hoje só a data da última).
- Autenticação: hoje qualquer pessoa com acesso à API pode decidir, importar e remover meses.
- Publicar o backend (hoje só roda localmente) e apontar o frontend da Vercel para ele (`VITE_API_URL`).
