# Regras de negócio do backend

Este documento explica **o que o backend faz com os dados da ANP e por quê**, em linguagem que não exige ler código.
Cada regra tem um código (`RN-xx`) para ser citada em conversas, tarefas e revisões. Onde a regra mora no código, o caminho está indicado.

- Endpoints, parâmetros e exemplos: [endpoints.md](endpoints.md)
- Tabelas e colunas do banco: [modelo-de-dados.md](modelo-de-dados.md)
- Como rodar: [../README.md](../README.md)

---

## 1. Para que serve

O Ruma ajuda uma operadora de petróleo em terra a decidir **qual poço investigar primeiro**. Para isso ele precisa da produção mensal de cada poço, que a ANP publica de graça.

O backend é a fonte de verdade do Ruma:

1. guarda a produção por poço em um banco local, que **persiste** entre reinicializações;
2. **carrega sozinho** os CSVs que já temos (nov/2025 a out/2026) ao subir, e aceita novos CSVs enviados pela tela Dados e fontes;
3. **calcula a fila de investigação** (esperado, desvio, perda em R$, situação, motivos);
4. **guarda as decisões** da triagem (visita marcada, visitado, descartado), compartilhadas por toda a equipe;
5. **expõe** tudo por HTTP, com filtros e paginação. O frontend só exibe o que a API devolve.

A única coisa que fica no navegador é a escolha da operadora e do campo de cada pessoa.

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

**RN-10. Quando a carga roda.** Toda vez que o backend sobe (`npm run dev` ou `npm start`), a menos que `SEED_ON_START=false`. Também dá para rodar só a carga com `npm run seed`, ou enviar um CSV pela tela **Dados e fontes** (`POST /api/v1/imports`). As regras abaixo valem igualmente para os três caminhos.

**RN-11. De onde.** Todos os arquivos `.csv` da pasta configurada em `DATA_DIR` (padrão: `dadosPublicosPocos/` na raiz do projeto), em **ordem alfabética do nome**. Com os nomes da ANP, isso equivale à ordem cronológica. Se a pasta não existir, a API sobe mesmo assim, com um aviso no log e o banco como estiver.

**RN-12. Idempotência: o mesmo arquivo não entra duas vezes.** Cada arquivo é identificado pelo **hash SHA-256 do conteúdo**. Se um arquivo com conteúdo idêntico já foi importado, mesmo com outro nome, ele é **ignorado**. Por isso a carga pode rodar a cada reinicialização sem duplicar nada e sem custo: a segunda subida leva milissegundos.

**RN-13. Um mês reimportado substitui o anterior por completo.** Se um arquivo traz um mês que já está no banco (por exemplo, a ANP republicou outubro com correções), **todos** os registros daquele mês são apagados e trocados pelos do arquivo novo. Um poço que estava na versão antiga e não está na nova **sai** do mês. Os outros meses não são tocados.
Mesma regra do frontend: "um mês repetido substitui o anterior".

**RN-14. Dois arquivos do mesmo mês na pasta.** Vale o último na ordem alfabética (RN-11 combinada com RN-13).

**RN-15. Tudo ou nada por arquivo.** Cada arquivo é gravado em **uma transação**. Se algo falhar no meio, nada daquele arquivo fica no banco. Um arquivo inválido não impede os outros de serem importados.

**RN-16. Arquivo substituído fica registrado como substituído.** Se todos os meses de um arquivo forem substituídos por outro, o registro do arquivo antigo **não é apagado**: ele fica marcado como substituído (`superseded_at`) e some de `/api/v1/imports`. Assim, se a versão antiga continuar na pasta `dadosPublicosPocos/`, ela é reconhecida pelo hash e ignorada na próxima carga, sem sobrescrever a versão nova.
*Até a versão anterior, o registro era apagado, e a versão antiga voltava a valer depois de reiniciar o backend. Corrigido na migração 2.*

**RN-17. Linhas sem poço ou sem período válido são ignoradas** e contadas no log da carga. O arquivo é rejeitado só se **nenhuma** linha for válida.

**RN-18. Para recarregar tudo do zero**, apague a pasta `backend/data/` e suba o backend de novo. As decisões também são apagadas.

**RN-19. Remover um mês.** Pela tela Dados e fontes (`DELETE /api/v1/periods/{mês}`), todos os registros do mês saem do banco e a fila é recalculada. O registro do arquivo de origem também sai, para que o mesmo arquivo possa ser enviado de novo depois. Consequência: **se a planilha do mês continuar em `dadosPublicosPocos/`, o mês volta na próxima vez que o backend subir.** Para remover de vez, tire o arquivo da pasta. As decisões não são apagadas.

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

## 7. Fila de investigação

*Código: `src/modules/queue/queue.engine.ts` (cálculo, funções puras) e `queue.service.ts` (cache, filtros, paginação).*

As regras foram **trazidas do frontend sem nenhuma mudança** (mesmas fórmulas, limites e textos), e os testes de `tests/queue.ts` repetem os cenários que o frontend testava. Os pontos que parecem discutíveis estão em [7.4](#74-pontos-em-aberto) e não foram alterados de propósito.

### 7.1 Quem entra e quem é vizinho

**RN-50. A fila é de uma operadora** (e, opcionalmente, de um campo). Entram os poços dela que produziram petróleo **em algum mês do banco**. O cadastro de cada poço (operadora, campo, bacia) é o do mês mais recente em que ele aparece. O **mês da fila** é o mais recente do banco; o **mês anterior** é o penúltimo.

**RN-51. Vizinhos** de um poço são os poços **de outras operadoras** da mesma bacia que produziram em algum mês. Se forem menos de 3, valem os do mesmo estado. Dos vizinhos saem três referências do mês: mediana do petróleo, do BSW e do tempo produzindo (entre os que produziram no mês). Sai também a **variação dos vizinhos**: a mediana de "petróleo do mês ÷ petróleo do mês anterior", limitada entre 0,7 e 1,3, que só existe com pelo menos 3 vizinhos comparáveis.

### 7.2 Esperado, desvio e perda

**RN-52. Tendência própria.** Com pelo menos 2 meses anteriores com produção (ou seja, 3 meses no banco), é a taxa mensal composta entre o primeiro e o último dos até 6 meses mais recentes com produção, limitada entre 0,85 e 1,10.

**RN-53. Esperado** = petróleo do mês anterior × média dos fatores disponíveis (tendência própria e variação dos vizinhos). Sem nenhum fator, o esperado é o próprio mês anterior. Sem mês anterior com produção, não há esperado.

**RN-54. Desvio** = real ÷ esperado − 1. Exemplo: −0,27 significa 27% abaixo do esperado.

**RN-55. Perda estimada.**

- Com esperado: perda (bbl/dia) = esperado − real, nunca negativa.
- Sem esperado (um único mês, por exemplo): perda = tempo parado além do normal da bacia. É calculada como produção × (meta ÷ tempo produzindo − 1), limitada a 3 vezes a produção. A meta é o tempo produzindo mediano dos vizinhos, limitado entre 50% e 100% (95% se não houver vizinhos).
- Perda em R$/mês = perda bbl/dia × **30** × **R$ 517**, arredondada.

### 7.3 Situação, motivos e ordem

**RN-56. Situação calculada (alerta).**

| Alerta | Quando |
|---|---|
| **Investigar** | parou de produzir (zero no mês, com produção no anterior); **ou** desvio de −10% ou pior; **ou** operou menos de 50% do mês, ficou 20 pontos ou mais abaixo da meta e tem perda |
| **Observar** | desvio entre −3,5% e −10%; **ou** operou 20 pontos ou mais abaixo da meta |
| **Pode esperar** | todos os outros |

**RN-57. Motivos** ("Por que está nessa posição?"): parou de produzir; tempo produzindo baixo; produção abaixo do esperado (a partir de −3,5%); água 15 pontos ou mais acima da mediana dos vizinhos; tendência própria de queda acima de 3% ao mês.

**RN-58. Ordem da fila:** maior perda em R$ primeiro; empate → Investigar, Observar, Pode esperar; depois maior produção; depois código do poço. A **posição** (`rank`) é sempre a da fila completa: buscar ou filtrar não renumera os poços.

**RN-59. Cache.** A produção é lida do banco uma vez e mantida em memória, e cada fila (operadora + campo) também. Tudo é refeito quando a **versão dos dados** muda, ou seja, a cada importação ou remoção de mês, inclusive se feita por outro processo (`npm run seed`). A primeira consulta depois de subir leva cerca de 0,5 s; as seguintes, milissegundos.

### 7.4 Pontos em aberto

Regras herdadas do frontend que merecem decisão do time antes de serem mudadas:

- A ordem é só pela perda, e qualquer diferença gera perda. Por isso um poço "Pode esperar" (1% abaixo do esperado, por exemplo) pode ficar acima de um "Investigar" com perda menor.
- A perda mensal usa sempre 30 dias, e o preço de R$ 517/bbl é fixo no código.
- Decisões não expiram: um poço descartado num mês continua "Descartado" nos meses seguintes, mesmo que piore (ver RN-64).
- O cartão de campo mostra "poços sem alerta" pelo alerta calculado, ignorando decisões, enquanto a contagem "Investigar" considera as decisões.

## 8. Decisões

*Código: `src/modules/decisions/`.*

**RN-60. Uma decisão por poço**, que substitui o alerta calculado na situação exibida (`status`). O alerta calculado continua disponível (`alert`).

**RN-61. Transições permitidas:**

```text
(sem decisão) ──► Visita marcada ──► Visitado
(sem decisão) ──► Descartado
qualquer decisão ──► (reabrir alerta) ──► sem decisão
```

Qualquer outra tentativa responde **409** e pede para reabrir o alerta antes.

**RN-62. Observação** de até 500 caracteres. É **obrigatória** para Descartado e Visitado, e opcional para Visita marcada.

**RN-63. O poço precisa existir no banco** (em qualquer mês). Cada decisão guarda o mês da fila em que foi tomada (`period`) e quando (`decidedAt`).

**RN-64. Decisões não expiram nem dependem do mês:** continuam valendo depois de importar meses novos ou remover meses, até alguém reabrir o alerta.

**RN-65. Migração do navegador.** Antes da integração, as decisões ficavam no navegador de cada pessoa. Na primeira vez que o frontend novo abre, ele envia essas decisões ao servidor (uma "Visitado" vira "Visita marcada" e depois "Visitado"), ignora as que o servidor recusar (poço inexistente ou já decidido) e apaga os dados antigos do navegador.

---

## 9. Observações sobre os dados atuais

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
