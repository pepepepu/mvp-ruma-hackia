# Ruma · Fila de investigação

Saiba qual poço investigar primeiro. Versão React + TypeScript (Vite) do protótipo da Ruma.

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # importação da ANP, cálculo da fila e ajuda
npm run build      # gera dist/
```

## Dados

O Ruma lê a exportação **Produção por Poço** da ANP (painel CDP, ambiente Terra, botão
"Exportar p/ csv"), sem edição: um arquivo por mês, separado por ponto e vírgula, em
Latin-1, com números no formato brasileiro. Vários meses podem ser importados juntos;
um mês repetido substitui o anterior. Tudo fica no IndexedDB do navegador.

- Com **um mês**, a fila usa o tempo parado acima do normal da bacia e o BSW.
- Com **dois meses ou mais**, cada poço ganha um esperado (mês anterior × tendência
  própria e variação dos vizinhos da bacia) e o desvio frente a ele.

## Estrutura

```
src/
  domain/      lógica pura e tipada (sem React)
    anp.ts       leitura do CSV da ANP, junção de meses
    analysis.ts  esperado, desvio, parada, BSW, vizinhos, perda e ordem da fila
    export.ts    exportação da fila no formato da ANP + colunas do Ruma
    format.ts    números, moeda e datas em pt-BR
    help.ts      manual de uso da Ajuda (sem IA)
    fixtures/    amostra real da ANP usada nos testes
  state/       RumaProvider (IndexedDB), useRuma, storage
  components/
    sidebar/     Sidebar retrátil (styled-components + GSAP)
    cards/       Card, StatCard, ChartCard, TableCard, DataTable
    screen/      MainScreenTemplate, ActionButton, estados de vazio e carregamento
    forms/       TextField, SelectField, FileDropzone (vários arquivos, arrastar ou colar)
    viz/         TrendChart, Sparkline, Ring, Meter, BarList, MetricTile, ReasonList
    toast/       ToastProvider + useToast: avisos no canto superior direito
    floating/    botões flutuantes: cálculo da fila e ajuda
    status/      DataStatus: operadora e mês ativos, fixo no topo direito
    FieldCard, QueuePanel, WellDetail, ExportButton, ReportButton
  pages/       uma página por item do menu, todas com o MainScreenTemplate
  theme/       paletas clara e escura, tokens, modo noite
```

## Deploy na Vercel

1. Suba este projeto para um repositório no GitHub.
2. Na Vercel: **Add New → Project → Import** o repositório. O preset Vite é detectado
   (build `npm run build`, saída `dist`). Clique em **Deploy**.
3. Cada push na `main` publica em produção, e cada pull request ganha um link de preview.

Pelo terminal: `npm i -g vercel`, depois `vercel` (preview) e `vercel --prod`.

O `vercel.json` redireciona todas as rotas para o `index.html`, para que links como
`/vizinhos` funcionem ao recarregar a página.
