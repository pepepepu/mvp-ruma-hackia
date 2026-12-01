# Ruma · Frontend

Saiba qual poço investigar primeiro. Interface React + TypeScript (Vite) do Ruma.

Os dados vêm da **API do Ruma** (`../backend`): a produção da ANP, a fila de investigação já calculada e as decisões da equipe. O frontend não calcula a fila nem guarda dados de produção; ele só exibe o que a API devolve, página por página.

## Rodar localmente

O backend precisa estar no ar. O jeito mais simples é subir os dois juntos pela raiz do repositório:

```bash
# na raiz do repositório
npm run setup      # instala backend e frontend
npm run dev        # API em :3333, interface em http://localhost:5173
```

Só o frontend (com o backend já rodando em outro terminal):

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # prévia do CSV da ANP, cliente da API e ajuda
npm run build      # gera dist/
```

Em desenvolvimento, o Vite repassa toda chamada `/api` para `http://localhost:3333` (veja `vite.config.ts`). Para usar outro endereço, copie `.env.example` para `.env.local` e ajuste `VITE_API_PROXY`. Se o backend estiver fora do ar, as telas mostram um aviso com o botão "Tentar de novo".

## De onde vem cada dado

| O que aparece | De onde vem |
|---|---|
| Fila, situação, perda, motivos | `GET /api/v1/queue` (paginado no servidor, com busca e filtros) |
| Indicadores do topo, cartões de campo, relatórios, contador do menu | `GET /api/v1/queue/summary` (carregado uma vez no estado global) |
| Detalhe do poço | `GET /api/v1/queue/wells/{id}` |
| Vizinhos | `GET /api/v1/wells/{id}/neighbors` (paginado) |
| Visita marcada, visitado, descartado | `PUT` e `DELETE /api/v1/decisions/{id}`, compartilhadas pela equipe |
| Meses, importação e remoção | `GET /api/v1/periods`, `POST /api/v1/imports`, `DELETE /api/v1/periods/{mês}` |
| Exportar CSV | `GET /api/v1/queue/export.csv` |
| Operadora e campo escolhidos | Só neste navegador (IndexedDB) |

A documentação completa da API está em `../backend/docs/endpoints.md` e, com o backend no ar, em <http://localhost:3333/docs>.

Na importação, o CSV é lido no navegador só para conferir o formato e mostrar a prévia (meses, poços, operadoras). O arquivo é então enviado sem alteração para o servidor, que é quem grava.

Na primeira vez que esta versão abre num navegador que tinha dados da versão anterior (base e decisões no IndexedDB), as decisões são enviadas ao servidor e os dados locais são apagados.

## Estrutura

```text
src/
  api/         comunicação com o backend
    client.ts    fetch com URL base, erros da API (ApiError) e aviso de backend fora do ar
    ruma.ts      uma função por rota; nenhum componente chama fetch direto
    types.ts     formatos de resposta (espelham o backend)
    useApiData.ts  hook de busca com cancelamento, paginação (usePage) e busca com atraso (useDebounced)
  domain/      lógica pura (sem React)
    anp.ts       leitura do CSV da ANP, para a prévia da importação
    analysis.ts  parâmetros da fila exibidos no painel "Como a fila é calculada"
    format.ts    números, moeda e datas em pt-BR
    help.ts      manual de uso da Ajuda (sem IA)
    types.ts     situações, motivos e escolha de operadora
    fixtures/    amostra real da ANP usada nos testes
  state/       RumaProvider: operadora escolhida, resumo da fila, poço selecionado, decisões
  components/
    sidebar/     Sidebar retrátil (styled-components + GSAP)
    cards/       Card, StatCard, ChartCard, TableCard, DataTable (paginação local ou no servidor)
    screen/      MainScreenTemplate, ActionButton, estados de vazio, carregamento e erro
    forms/       TextField, SelectField, FileDropzone (vários arquivos, arrastar ou colar)
    viz/         TrendChart, Sparkline, Ring, Meter, BarList, MetricTile, ReasonList
    toast/       ToastProvider + useToast: avisos no canto superior direito
    floating/    botões flutuantes: cálculo da fila e ajuda
    status/      DataStatus: operadora e mês ativos, fixo no topo direito
    FieldCard, QueuePanel, WellDetail, ExportButton, ReportButton
  pages/       uma página por item do menu, todas com o MainScreenTemplate
  theme/       paletas clara e escura, tokens, modo noite
```

### Paginação e filtros

As tabelas grandes (fila, poços, intervenções, vizinhos) pedem ao servidor só a página visível. Busca, filtro de campo e filtro de situação viram parâmetros da requisição; mudar um filtro volta para a página 1. A busca espera 300 ms sem digitação antes de consultar. Uma requisição antiga que chega atrasada é descartada, então a tela nunca mostra o resultado de um filtro que já mudou. A posição de cada poço (`#`) é sempre a da fila completa, mesmo com filtro.

## Deploy na Vercel

Este frontend fica na pasta `frontend/` do repositório. No projeto da Vercel:

1. Em **Settings → General → Root Directory**, use `frontend`. O preset Vite é detectado (build `npm run build`, saída `dist`).
2. Em **Settings → Environment Variables**, defina `VITE_API_URL` com o endereço público do backend (ex.: `https://api.exemplo.com`). Sem backend publicado, o site abre, mas mostra o aviso de servidor fora do ar.
3. No backend, libere a origem do site em `CORS_ORIGIN`.

O `vercel.json` redireciona todas as rotas para o `index.html`, para que links como `/vizinhos` funcionem ao recarregar a página.
