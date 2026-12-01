# Regras de negócio do backend

Este documento explica **o que o backend faz com os dados da ANP e por quê**, em linguagem que não exige ler código.
Cada regra tem um código (`RN-xx`) para ser citada em conversas, tarefas e revisões. Onde a regra mora no código, o caminho está indicado.

- Endpoints, parâmetros e exemplos: [endpoints.md](endpoints.md)
- Tabelas e colunas do banco: [modelo-de-dados.md](modelo-de-dados.md)
- Como rodar: [../README.md](../README.md)

---

## 1. Para que serve

O Ruma ajuda uma operadora de petróleo em terra a decidir **qual poço investigar primeiro**. Para isso ele precisa da produção mensal de cada poço, que a ANP publica de graça.

Hoje o frontend lê os CSVs da ANP direto no navegador. O backend é o primeiro passo para tirar esse dado do navegador:

1. guarda a produção por poço em um banco local, que **persiste** entre reinicializações;
2. **carrega sozinho** os CSVs que já temos (nov/2025 a out/2026) ao subir;
3. **expõe** esses dados por HTTP, com filtros, paginação e resumos.

O backend **ainda não calcula a fila de investigação** (esperado, desvio, perda em R$, situação). Essas regras continuam no frontend e estão resumidas na [seção 7](#7-o-que-ainda-não-está-no-backend) para referência.

---

## 2. Glossário

| Termo | Significado |
|---|---|
| **ANP** | Agência Nacional do Petróleo, Gás Natural e Biocombustíveis. Publica a produção de cada poço do Brasil. |
| **CDP** | Painel de Dados Públicos da ANP, de onde vem a exportação "Produção por Poço". |
| **Ambiente Terra** | Poços em terra (onshore). Os arquivos que temos são só desse ambiente. |
| **Poço** | Identificado pelo **Nome Poço ANP** (ex.: `7-CER-36D-BA`). É a chave do poço em todo o sistema. |
| **Operadora** | Empresa responsável pelo poço (coluna "Operador"). Ex.: Petrobras, 3R Potiguar, PetroRecôncavo. |
| **Campo** | Área de produção onde o poço está (ex.: `RIACHO OURICURI`). |
| **Bacia** | Bacia sedimentar (ex.: Recôncavo, Potiguar). Poços da mesma bacia têm geologia parecida e servem de comparação. |
| **Período** ou **mês** | Mês de referência da produção, sempre no formato `AAAA-MM` (ex.: `2026-10`). |
| **Petróleo** | Óleo + condensado. É a medida principal de produção. |
| **bbl/dia** | Barris por dia. **Todos os volumes são médias diárias do mês**, não totais do mês. |
| **Mm³/dia** | Mil metros cúbicos por dia (unidade do gás na ANP). |
| **BSW** | *Basic Sediment and Water*: fração de água no fluido produzido. BSW de 0,95 significa que 95% do que sai do poço é água. |
| **Tempo produzindo** (*uptime*) | Fração do mês em que o poço produziu: horas produzidas ÷ horas do mês. |
| **Carga** ou **seed** | Leitura dos CSVs da pasta `dadosPublicosPocos/` para dentro do banco. |

---

## 3. Origem dos dados

**RN-01. Fonte única.** A única fonte é a exportação **Produção por Poço** da ANP (painel CDP, ambiente Terra, botão "Exportar p/ csv"), **sem edição**. É o mesmo arquivo que o frontend aceita.

**RN-02. Um arquivo por mês.** Cada CSV traz um mês, e os nomes seguem o padrão da ANP (`AAAA_MM_producao_Terra.csv`). O mês de cada linha, porém, é lido da **coluna "Período"**, nunca do nome do arquivo. Um arquivo renomeado continua correto.

**RN-03. Formato aceito.** Colunas separadas por ponto e vírgula (vírgula também é aceita). Texto em Latin-1 (o que a ANP gera) ou UTF-8. Números no formato brasileiro (`1.234,5`; a ANP também escreve `,0793` para 0,0793).
*Código: `src/seed/anp-csv.ts`.*

**RN-04. Colunas obrigatórias.** `Nome Poço ANP`, `Operador`, `Campo`, `Período` e `Petróleo (bbl/dia)` (ou, na falta dela, `Óleo (bbl/dia)`). Sem alguma delas, o arquivo é **rejeitado inteiro** e o log diz quais colunas faltam. Acentos, maiúsculas e espaços extras no cabeçalho são ignorados na comparação.

**RN-05. Colunas guardadas.** Estado, Bacia, Nome Poço ANP, Nome Poço Operador, Campo, Operador, Número do Contrato, Período, Óleo, Condensado, Petróleo, Gás associado, Gás não associado, Gás total, Volume Gás Royalties, Água, Instalação Destino, Tipo Instalação, Tempo de Produção, Corrente, Grau API e Data de atualização.
**Não são guardadas** as colunas de composição do gás e de frações de destilados (`% em Volumes ...`, `Fração de Destilados ...`, `Densidade GLP ...`, `PCS ...`) nem "Período da Carga". Elas não são usadas pelo Ruma.

---

## 4. Carga dos dados (seed)

*Código: `src/seed/importer.ts`.*

**RN-10. Quando a carga roda.** Toda vez que o backend sobe (`npm run dev` ou `npm start`), a menos que `SEED_ON_START=false`. Também dá para rodar só a carga com `npm run seed`.

**RN-11. De onde.** Todos os arquivos `.csv` da pasta configurada em `DATA_DIR` (padrão: `dadosPublicosPocos/` na raiz do projeto), em **ordem alfabética do nome**. Com os nomes da ANP, isso equivale à ordem cronológica. Se a pasta não existir, a API sobe mesmo assim, com um aviso no log e o banco como estiver.

**RN-12. Idempotência: o mesmo arquivo não entra duas vezes.** Cada arquivo é identificado pelo **hash SHA-256 do conteúdo**. Se um arquivo com conteúdo idêntico já foi importado, mesmo com outro nome, ele é **ignorado**. Por isso a carga pode rodar a cada reinicialização sem duplicar nada e sem custo: a segunda subida leva milissegundos.

**RN-13. Um mês reimportado substitui o anterior por completo.** Se um arquivo traz um mês que já está no banco (por exemplo, a ANP republicou outubro com correções), **todos** os registros daquele mês são apagados e trocados pelos do arquivo novo. Um poço que estava na versão antiga e não está na nova **sai** do mês. Os outros meses não são tocados.
Mesma regra do frontend: "um mês repetido substitui o anterior".

**RN-14. Dois arquivos do mesmo mês na pasta.** Vale o último na ordem alfabética (RN-11 combinada com RN-13).

**RN-15. Tudo ou nada por arquivo.** Cada arquivo é gravado em **uma transação**. Se algo falhar no meio, nada daquele arquivo fica no banco. Um arquivo inválido não impede os outros de serem importados.

**RN-16. Arquivos órfãos são removidos.** Se todos os meses de um arquivo forem substituídos por outro, o registro do arquivo antigo é apagado, e `/api/v1/imports` mostra só arquivos que ainda têm dados no banco.

**RN-17. Linhas sem poço ou sem período válido são ignoradas** e contadas no log da carga. O arquivo é rejeitado só se **nenhuma** linha for válida.

**RN-18. Para recarregar tudo do zero**, apague a pasta `backend/data/` e suba o backend de novo.

---

## 5. Como cada linha vira um registro

*Código: `src/seed/anp-csv.ts`.*

O banco guarda **um registro por poço e por mês**. A ANP, porém, às vezes publica **mais de uma linha para o mesmo poço no mesmo mês**, quando o poço produz para mais de um campo. Nos dados atuais isso acontece com cerca de 120 poços por mês.

**RN-20. Volumes somados.** Óleo, condensado, petróleo, gás (associado, não associado, total, royalties) e água das linhas repetidas são **somados**.

**RN-21. Horas não se somam: vale a maior.** O poço é um só, e ele não pode ter produzido 1.400 horas em um mês de 744. Por isso o tempo de produção do registro é o **maior** valor entre as linhas.

**RN-22. Campo principal.** O campo do registro (`field`) é aquele em que o poço **mais produziu petróleo** naquele mês. A lista completa fica em `fields`, do principal para o menor. Em empate, ou com produção zero em todos, vence o campo que aparece primeiro no arquivo. O filtro `field` da API procura nos dois: no campo principal e na lista.

**RN-23. Dados cadastrais.** Estado, bacia, operadora, contrato, instalação, corrente e grau API vêm da **primeira linha** do poço naquele mês.

**RN-24. Cadastro por mês, não por poço.** Esses dados são guardados **em cada mês**, do jeito que a ANP publicou. Assim, se um poço mudar de operadora (cessão de contrato), cada mês mostra a operadora daquele mês. O endpoint de detalhe do poço usa o cadastro do **mês mais recente**. Nos dados atuais nenhum poço mudou de operadora no período.

**RN-25. Petróleo sem a coluna Petróleo.** Se o arquivo não tiver a coluna `Petróleo (bbl/dia)`, o petróleo é calculado como óleo + condensado.

**RN-26. Rastreabilidade.** Cada registro guarda quantas linhas do CSV foram somadas (`sourceRows`) e de qual arquivo veio (`sourceFile`).

---

## 6. Métricas e consultas

### 6.1 Métricas calculadas na leitura

Estas métricas **não ficam gravadas**: são calculadas a cada resposta, com as mesmas fórmulas do frontend.
*Código: `src/modules/production/production.metrics.ts`.*

**RN-30. BSW** = água ÷ (petróleo + água). Se o poço não produziu fluido nenhum, o BSW é `null` (e não zero, porque não há o que medir).

**RN-31. Tempo produzindo (`uptime`)** = horas produzidas ÷ (dias do mês × 24), limitado entre 0 e 1. Os dias são os **reais** do mês: fevereiro de 2026 tem 672 h, outubro tem 744 h. O limite existe porque há registros com mais horas que o mês tem (até 765 h em mês de 744 h).

**RN-32. Totais de um mês ou de uma operadora** são a **soma das médias diárias** dos poços. O resultado é a produção diária média do conjunto, ainda em bbl/dia. O BSW de um total é calculado sobre os volumes somados, e não como média dos BSWs dos poços.

**RN-33. Poço produzindo** é o poço com petróleo > 0 no mês (filtro `producing=true` e contagem `producingWells`).

### 6.2 Regras de consulta

*Código: `src/modules/production/production.schemas.ts` e `production.repository.ts`.*

**RN-40. Filtros de texto exatos, sem diferenciar maiúsculas.** `operator=petrobras` encontra "Petrobras", mas `operator=petro` **não** encontra nada. Acentos **contam**: `basin=Reconcavo` não encontra "Recôncavo". Use os valores exatos de `/api/v1/operators` ou de um registro.

**RN-41. Mês mais recente.** Em `period`, o valor especial `latest` é trocado pelo mês mais recente do banco. A resposta informa qual mês foi usado em `meta.period`. Com o banco vazio, a resposta vem vazia.

**RN-42. Mês único ou intervalo, nunca os dois.** `period` não pode ser combinado com `from`/`to`, e `from` não pode ser maior que `to`. Sem nenhum dos três, a consulta pega **todos os meses**.

**RN-43. Paginação.** Padrão de 50 itens por página, máximo de 500. A primeira página é a 1.

**RN-44. Ordenação estável.** Padrão: mês mais recente primeiro. Qualquer ordenação escolhida recebe dois desempates fixos (mês decrescente e depois código do poço), para que um mesmo item nunca apareça em duas páginas.

**RN-45. Parâmetros desconhecidos são recusados** com erro 400, e não ignorados. Assim um erro de digitação (`opertor=`) não devolve silenciosamente os dados sem filtro.

---

## 7. O que ainda não está no backend

As regras abaixo existem **só no frontend** (`src/domain/analysis.ts`) e estão aqui para que todos saibam o que vem depois. Para levá-las ao backend, basta usar o histórico que a API já expõe.

| Regra do frontend | Resumo |
|---|---|
| Vizinhos | Poços **de outras operadoras** na mesma bacia; se houver menos de 3, os do mesmo estado. |
| Esperado | Petróleo do mês anterior × média de dois fatores: a tendência do próprio poço (últimos até 6 meses, de 0,85 a 1,10 ao mês) e a variação mediana dos vizinhos (de 0,7 a 1,3). |
| Situação | **Investigar**: o poço parou, ou ficou 10% ou mais abaixo do esperado, ou operou menos de 50% do mês com perda. **Observar**: ficou 3,5% ou mais abaixo, ou operou 20 pontos percentuais abaixo do normal da bacia. **Pode esperar**: o resto. |
| Perda | (esperado − real) bbl/dia × 30 × **R$ 517**/bbl. Com um único mês importado, a perda é o tempo parado além do normal da bacia. |
| Decisões | Visita marcada, Visitado e Descartado, com observação. Hoje ficam só no navegador (IndexedDB). |

---

## 8. Observações sobre os dados atuais

Fatos medidos nos 12 arquivos de `dadosPublicosPocos/` (nov/2025 a out/2026). Ajudam a não tirar conclusões erradas.

| | |
|---|---|
| Registros (poço × mês) | 74.857 |
| Poços distintos | 8.385 |
| Operadoras | 36 a 37 por mês |
| Bacias / estados / campos | 12 / 9 / 239 |
| Poços produzindo por mês | de 5.320 a 5.991 |

- **Nov/2025 e dez/2025 listam cerca de 2.000 poços fechados** (0 hora e 0 de produção). A partir de jan/2026 a ANP quase não lista mais esses poços (cerca de 100 por mês). Por isso o total de poços "cai" de 7,7 mil para 5,7 mil, mas **a quantidade de poços produzindo não muda**. Para comparar meses, use `producingWells`, e não `wells`.
- **Um poço que some do arquivo de um mês não significa necessariamente que parou**: pode só não ter sido listado. Um poço que aparece com produção 0 e horas 0 está, de fato, parado naquele mês.
- **Existem registros com mais horas que o mês tem** (até 765 h). O `uptime` é limitado a 100% (RN-31). As horas originais são mantidas em `hours`.
- A ANP publica com **cerca de 2 meses de atraso**. Por isso, em dezembro de 2026, o mês mais recente é outubro de 2026.
