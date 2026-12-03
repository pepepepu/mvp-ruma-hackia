# Ruma

Saiba qual poço investigar primeiro. O Ruma lê a **Produção por Poço** publicada pela ANP, normaliza a produção pelo tempo produzido, compara cada poço com a própria curva de declínio e com poços parecidos de outras operadoras, e monta uma fila de investigação ordenada pelo R$ em risco.

| Pasta | O que é |
|---|---|
| [`frontend/`](frontend/README.md) | Interface (React + Vite). Só exibe o que a API devolve. |
| [`backend/`](backend/README.md) | API (TypeScript + Express) com banco SQLite local: guarda a produção, calcula a fila e guarda as decisões. |
| `dadosPublicosPocos/` | CSVs da ANP (nov/2025 a out/2026) carregados no banco quando o backend sobe. |
| `scripts/dev.mjs` | Sobe backend e frontend juntos. |

## Rodar

Requisito: **Node.js 24 ou mais recente**. Não precisa de Docker nem de banco instalado.

```bash
npm run setup   # instala as dependências de backend e frontend
npm run dev     # sobe os dois
```

- Interface: <http://localhost:5173>
- API: <http://localhost:3333>, documentação Swagger em <http://localhost:3333/docs>

Na primeira vez, o backend cria o banco em `backend/data/` e importa os CSVs (cerca de 3 s). Nas próximas, reaproveita o banco.

| Comando (na raiz) | O que faz |
|---|---|
| `npm run setup` | Instala as dependências das duas pastas. |
| `npm run dev` | Sobe backend (com recarga) e frontend. Ctrl+C encerra os dois. |
| `npm test` | Testes do backend e do frontend. |
| `npm run check` | Tipos do backend, build e lint do frontend. |

## Documentação

- [Radar do próximo mês e mapa do risco](backend/docs/radar-e-mapa.md): como o modelo aprende, o acerto medido e de onde vêm as coordenadas.
- [Poços parados](backend/docs/regras-de-negocio.md#11-poços-parados): caça a poços parados com potencial de reativação, o modelo e o dossiê (RN-80 a RN-89).
- [Regras de negócio](backend/docs/regras-de-negocio.md): como os dados são carregados, como a fila é calculada e como as decisões funcionam. **Comece por aqui.**
- [Endpoints](backend/docs/endpoints.md): cada rota da API, com exemplos reais.
- [Modelo de dados](backend/docs/modelo-de-dados.md): tabelas do banco.
- [Frontend](frontend/README.md): de onde vem cada dado da tela, paginação e deploy.

## Como as peças conversam

```text
dadosPublicosPocos/*.csv ──(carga ao subir)──►  backend  ◄──── /api ────  frontend
                                               SQLite                     (navegador)
CSV enviado em "Dados e fontes" ──(POST)─────►  calcula a fila
                                               guarda decisões
```

O navegador guarda só a operadora e o campo escolhidos. Produção, fila, decisões e parâmetros ficam no servidor e valem para toda a equipe.

## Parâmetros da fila

Os limites que definem quem vai para a investigação (hoje vazão por dia produzido 10% abaixo da curva de declínio para "Investigar", 3,5% para "Observar"), o preço do barril (R$ 517), os dias da perda (30), a curva de declínio, a definição de poço parecido e os ajustes finos do cálculo **não ficam fixos no código**: a equipe ajusta tudo em **Análise → Parâmetros**, vê o impacto antes de salvar e pode voltar aos padrões a qualquer momento. A lista completa, com o que cada um muda, está na [seção 10 das regras de negócio](backend/docs/regras-de-negocio.md#10-parâmetros-da-fila).
