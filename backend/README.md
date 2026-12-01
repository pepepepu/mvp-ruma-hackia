# Ruma · Backend

API simples em **TypeScript + Express** que guarda a **Produção por Poço da ANP** em um banco **SQLite local** e expõe os dados por HTTP.

Ao subir, o backend:

1. cria (ou abre) o banco em `backend/data/ruma.sqlite` e aplica as migrações;
2. **importa os CSVs** da pasta `dadosPublicosPocos/` (nov/2025 a out/2026); os que já foram importados são ignorados;
3. abre a API em <http://localhost:3333>, com a documentação Swagger em <http://localhost:3333/docs>.

| Documento | Conteúdo |
|---|---|
| [docs/regras-de-negocio.md](docs/regras-de-negocio.md) | Glossário, regras de carga, agregação, métricas e consulta, e observações sobre os dados. **Comece por aqui.** |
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

```
INFO  Importado 2026_10_producao_Terra.csv: 2026-10 · 6285 poços/mês de 6438 linhas (602 ms)
INFO  API no ar em http://localhost:3333 · documentação em http://localhost:3333/docs
```

Para testar:

```bash
curl http://localhost:3333/health
curl "http://localhost:3333/api/v1/production?period=latest&operator=Petrobras&sort=petroleum&pageSize=5"
```

### Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` | Sobe a API e reinicia quando um arquivo muda. |
| `npm start` | Sobe a API (sem recarga). |
| `npm run seed` | Só roda a carga dos CSVs, sem subir a API. |
| `npm test` | Testes de leitura do CSV, da carga e de todas as rotas (banco em memória). |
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

- **Adicionar um mês novo:** baixe o CSV da ANP (painel CDP → Produção por Poço → ambiente Terra → "Exportar p/ csv"), coloque em `dadosPublicosPocos/` sem editar e reinicie o backend (ou rode `npm run seed`).
- **A ANP corrigiu um mês já importado:** troque o arquivo na pasta e reinicie. O mês inteiro é substituído (RN-13).
- **Recomeçar do zero:** apague `backend/data/` e suba de novo.

---

## Arquitetura

```
backend/
├── src/
│   ├── server.ts               ponto de entrada: banco → migrações → carga → HTTP
│   ├── app.ts                  monta o Express (middlewares, rotas, Swagger); sem abrir porta
│   ├── config/env.ts           variáveis de ambiente com padrão e validação
│   ├── database/
│   │   ├── connection.ts       abre o SQLite (WAL, foreign keys) e oferece transaction()
│   │   └── migrations.ts       esquema versionado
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
│   │   ├── imports/            arquivos importados
│   │   └── health/             /health
│   ├── docs/openapi.ts         especificação OpenAPI exibida no Swagger
│   └── shared/                 erros HTTP, validação, middlewares, logger
├── tests/                      node:test; o banco de teste fica em memória
└── docs/                       documentação para o time
```

O caminho de uma requisição: **rota → controller** (valida com zod) **→ repositório** (SQL) **→ JSON**. Qualquer erro sobe para o `errorHandler`, que responde sempre no formato `{ error: { code, message, details? } }`.

### Decisões técnicas

| Decisão | Por quê |
|---|---|
| **SQLite embutido (`node:sqlite`)** | O banco sobe junto com a API, persiste em um arquivo e não exige instalar nada: nem Docker, nem dependência nativa para compilar. Para o volume atual (75 mil linhas), sobra. Se um dia houver vários usuários escrevendo ao mesmo tempo, o caminho natural é o PostgreSQL. Como o SQL está isolado nos repositórios, a troca não espalha mudança pelo código. |
| **TypeScript executado direto pelo Node** | O Node 24+ remove os tipos sozinho, então não há etapa de build nem `dist/`. Por isso o código usa só sintaxe "apagável" (sem `enum` nem `namespace`; `erasableSyntaxOnly` no tsconfig) e importa com a extensão `.ts`. |
| **Seed idempotente por hash** | A carga roda a cada subida sem duplicar e sem custo. |
| **Leitura do CSV portada do frontend** | Mesmas regras de soma, campo principal e números brasileiros, para o backend e o frontend mostrarem os mesmos números. O frontend não foi alterado. |
| **Parâmetros desconhecidos dão 400** | Um erro de digitação não devolve silenciosamente dados sem filtro. |
| **Testes com `node:test` e nomes sem `.test.ts`** | Sem dependência extra, e o Vitest do frontend (na raiz) não tenta rodar os testes do backend. |

---

## O que vem depois

- Levar para o backend o cálculo da **fila de investigação** (esperado, desvio, perda, situação), hoje só no frontend. As regras estão em [docs/regras-de-negocio.md](docs/regras-de-negocio.md#7-o-que-ainda-não-está-no-backend).
- Guardar no banco as **decisões** (visita marcada, visitado, descartado), hoje só no navegador.
- Rota de upload de CSV, para importar sem acesso à pasta do servidor.
- Fazer o frontend consumir a API em vez de ler os CSVs no navegador.
