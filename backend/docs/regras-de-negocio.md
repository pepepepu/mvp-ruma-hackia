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
3. **calcula a fila de investigação** (vazão por dia produzido, curva de declínio, poços parecidos, R$ em risco, situação, motivos);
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
| **Vazão por dia produzido** | Petróleo ÷ tempo produzindo. É a produção normalizada pelo tempo produzido, usada em todas as comparações da fila (RN-52). |
| **Curva de declínio** | Exponencial q(t) = qi × fator^t ajustada no histórico do poço; dá a vazão esperada (RN-53). |
| **Poço parecido** | Outra operadora, mesma bacia, produzindo no mês ou no anterior, com vazão base entre metade e o dobro da do poço (RN-51). |
| **R$ em risco** | Perda do mês em reais: vazão abaixo da curva mais horas paradas além do normal dos parecidos. Ordena a fila (RN-55). |
| **Poço parado** | Poço que já produziu no banco e está há `idleMonths` meses ou mais sem petróleo (RN-80). Aparece em **Poços parados**. |
| **Vizinho** (de um poço parado) | Poço produzindo no último mês, no mesmo campo ou dentro do raio, com profundidade parecida, de qualquer operadora (RN-82). Não é o mesmo que poço parecido. |
| **Razão de retorno** | Vazão quando o poço volta a produzir ÷ vazão antes de parar. É o que o modelo dos poços parados estima (RN-84). |
| **Tabela de Poços da ANP** | Cadastro de todos os poços perfurados (CDP → Consulta de poços), com situação, coordenadas, profundidade e formação. Fonte das coordenadas do mapa e do cadastro dos poços parados. |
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

*Código: `src/modules/queue/queue.engine.ts` (cálculo, funções puras) e `queue.service.ts` (cache, filtros, paginação). Testes: `tests/engine.ts` (regras em poços sintéticos) e `tests/queue.ts`.*

O método tem quatro ideias, nesta ordem:

1. **Produção normalizada pelo tempo produzido** (RN-52): toda comparação usa bbl **por dia produzido**, para que horas paradas e perda de vazão sejam medidas separadamente.
2. **Curva de declínio explícita** (RN-53): o esperado vem de uma exponencial ajustada no histórico do próprio poço, com parâmetros visíveis.
3. **Definição clara de poço parecido** (RN-51): uma regra única, com critério e faixa devolvidos pela API.
4. **Fila ordenada por R$ em risco** (RN-55, RN-58).

> **Os números desta seção são os padrões.** Limites, faixas, preço do barril e dias da perda podem ser ajustados pela equipe na tela **Parâmetros** ([seção 10](#10-parâmetros-da-fila)). Os nomes entre crases (ex.: `investigateDrop`) são as chaves desses parâmetros.

### 7.1 Quem entra e quem é parecido

**RN-50. A fila é de uma operadora** (e, opcionalmente, de um campo). Entram os poços dela que produziram petróleo **em algum mês do banco**. O cadastro de cada poço (operadora, campo, bacia) é o do mês mais recente em que ele aparece. O **mês da fila** é o mais recente do banco. O **mês anterior** é o penúltimo, **mas só se for o mês de calendário imediatamente anterior**. Se houver um buraco (ex.: out/2026 e depois jan/2027, sem nov e dez), não há mês anterior: o poço é medido só pelas horas paradas (`expectedSource = current`) até o mês faltante ser importado. Comparar com um mês distante trataria 3 meses como 1 e superestimaria o declínio.

**RN-51. Poço parecido.** Um poço é parecido com o poço da fila quando atende **a todas** estas condições:

| Condição | Por quê |
|---|---|
| é de **outra operadora** | a referência não pode ter os mesmos problemas operacionais do poço |
| está na **mesma bacia** | geologia e fluido parecidos |
| **produziu no mês da fila ou no anterior** | um poço fechado há meses não diz nada sobre o mês |
| tem **vazão base** entre a do poço ÷ 2 e × 2 (`similarBand`) | poço de porte parecido; um poço de 5 bbl/dia não é referência para um de 500 |

A **vazão base** de um poço é a vazão por dia produzido (RN-52) no **último mês válido antes do mês da fila**. Assim, a queda do próprio mês não muda quem é parecido. Sem mês válido anterior, vale a do mês da fila.

Se a regra encontra menos de **3** poços (`minPeers`), ela é alargada em etapas, e a API diz qual etapa valeu em `peers.criterion`:

| `criterion` | Quem entra |
|---|---|
| `basin-band` | mesma bacia + faixa de vazão (a regra completa) |
| `basin` | mesma bacia, qualquer vazão (poucos na faixa) |
| `state-band` | mesmo estado + faixa de vazão (poucos de outras operadoras na bacia) |
| `state` | mesmo estado, qualquer vazão |

Nos dados reais (out/2026, 6.772 poços), 93% dos poços usam a regra completa (`basin-band`), 1% `state-band`, 4% `basin` e 1,5% `state`.

Dos parecidos saem, no mês da fila e entre os que produziram nele, as medianas de **tempo produzindo**, **BSW**, **petróleo** e **vazão por dia produzido**, e a **variação dos parecidos**: a mediana de "vazão do mês ÷ vazão do mês anterior", limitada entre 0,7 e 1,3 e calculada só com pelo menos 3 pares válidos. A tela **Poços parecidos** (`/wells/{id}/neighbors`) lista exatamente esses poços, do mais próximo ao mais distante em vazão base.

### 7.2 Vazão, curva de declínio e esperado

**RN-52. Produção normalizada pelo tempo produzido.** A ANP publica a média diária do mês **corrido**. Um poço que produziu 100 bbl/dia em metade do mês aparece com 50. Por isso:

```text
vazão por dia produzido = petróleo (bbl/dia) ÷ tempo produzindo (fração do mês, RN-31)
```

- Sem horas informadas e com produção (2 a 8 poços por mês), considera-se o mês inteiro.
- Um mês é **válido** para a curva quando o poço produziu e operou pelo menos **25%** do mês (`rateMinUptime`). Abaixo disso, poucas horas viram uma vazão instável. O mês sai do ajuste e não gera desvio, mas as horas paradas continuam contando na perda (RN-55).

**RN-53. Curva de declínio.** É uma **exponencial (Arps, b = 0)** ajustada por mínimos quadrados em ln(vazão) × mês, nos **6** meses válidos mais recentes antes do mês da fila (`trendWindow`), **a partir do pico** quando o poço é jovem ou teve um salto (abaixo):

```text
q(t) = qi × fator^t        declínio mensal = 1 − fator
```

- O eixo do tempo é o **mês de calendário**, não a posição na lista: meses faltando no histórico não distorcem o fator mensal.
- Precisa de pelo menos **3** meses válidos (`curveMinMonths`). Se o mínimo configurado for maior que a janela, vale a janela.
- O fator é limitado entre **0,85** (queda de 15% ao mês) e **1** (`ownFactorMin`/`ownFactorMax`). Se o ajuste passar do limite, o fator é limitado e a curva é reajustada para passar pelo meio dos pontos (`curve.clamped = true`).
- **Por padrão, a curva nunca projeta alta.** Um poço que subiu depois de uma intervenção não fica "abaixo do esperado" só porque a reta extrapolaria a subida. Nos dados reais (out/2026), permitir alta de 10% ao mês levava "Investigar" de 1.841 para 2.286 poços, quase todos por extrapolar uma subida.
- A API devolve a curva inteira em `curve`: `qi`, `factor`, `decline`, meses usados (`from`, `to`, `months`) e o valor em cada mês até o da fila (`points`).

**Idade e início de produção.** O **início de produção** é o primeiro mês válido com petróleo > 0. A **idade** é o número de meses de produção até o mês da fila, **contando os dois extremos** (começou em jul/26, mês da fila out/26: 4 meses; é a conta do texto "4 meses de produção"). Poço que já produzia no **primeiro mês do banco** tem início anterior e idade **desconhecida** (`age = null`): conta como maduro, senão todo poço do banco pareceria novo. O banco atual cobre 12 meses, então só poços que começaram a produzir depois de nov/2025 têm idade conhecida (e todos eles têm menos de 12 meses).

**Do pico em diante (poço jovem e salto).** Dentro dos meses válidos da janela, o **pico** é o mês de maior vazão por dia produzido, sem contar o mês da fila.

- **Poço jovem** (idade < 12 meses, `youngMonths`): os meses antes do pico são a **subida inicial** e saem do ajuste. A curva começa no pico (`peakPeriod`, `fitRestart = young`).
- **Salto** (qualquer poço): se a vazão subir mais que 30% (`jumpThreshold`) de um mês válido para o seguinte (retomada ou intervenção), o ajuste começa no **salto mais recente** da janela, ou no pico depois dele (`fitRestart = jump`).
- **Poço maduro sem salto**: continua como antes, nos últimos 6 meses válidos.
- O ajuste precisa de **pelo menos 3 meses a partir do pico, inclusive** (`curveMinMonths`).

**Curva própria ou curva-tipo.** A curva própria só vale com **idade ≥ 6 meses** (`newMonths`) **e** os 3 pontos acima. Caso contrário, e em poço jovem ou com salto, o esperado vem da **curva-tipo dos parecidos com a mesma idade**:

1. **Candidatos:** poços da mesma bacia (da mesma operadora também, menos o próprio poço) com início de produção conhecido. Cada um é visto na mesma idade do poço avaliado: o pico dele é o mês de maior vazão nos primeiros (idade − 1) meses de produção. Só entra se tiver vazão válida **k meses depois do próprio pico**, onde k = meses do pico do poço avaliado até o mês da fila. A faixa de vazão (RN-51) não se aplica: a normalização pelo pico já tira a escala.
2. **Normalização:** r(k) = vazão k meses depois do pico ÷ vazão do pico.
3. **Curva-tipo:** mediana de r(k) entre os candidatos, para cada k.
4. **Vazão esperada** = pico do poço × mediana de r(k atual). `expectedSource = typical`; a API devolve a curva-tipo em `typical`.
5. Com menos de 3 candidatos (`minPeers`) na bacia, vale o estado. Se ainda faltar, **não há referência**: o R$ em risco não é calculado pela curva e o poço fica **"Sem referência"** (RN-56).
6. Poço **maduro** com salto e poucos meses depois dele, mas idade desconhecida, não tem como achar "mesma idade": cai no `previous`, com confiança baixa.

**Vazão esperada** do mês da fila (`expectedRate`), e de onde ela vem (`expectedSource`):

| `expectedSource` | Quando | Vazão esperada |
|---|---|---|
| `curve` | produziu no mês anterior e tem curva | o último ponto da curva |
| `typical` | produziu no mês anterior; poço novo (idade < 6) ou jovem/com salto sem 3 meses a partir do pico | pico do poço × mediana de r(k) dos parecidos com a mesma idade |
| `previous` | produziu no mês anterior, poço maduro, mas tem menos de 3 meses válidos | vazão do último mês válido × variação dos parecidos (ou × 1, sem ela) |
| `current` | não produziu no mês anterior (poço novo, retomado ou um só mês no banco) | a própria vazão do mês: só as horas paradas são medidas |

Sem produção no mês anterior não há comparação de vazão. Assim, um poço parado há meses não ganha uma perda "eterna" por uma curva antiga.

**RN-54. Desvio** = vazão real ÷ vazão esperada − 1, quando a origem é `curve`, `typical` ou `previous`. Exemplo: −0,27 significa vazão por dia produzido 27% abaixo da curva. Não há desvio quando o poço operou menos que `rateMinUptime` ou quando a origem é `current`.

### 7.3 R$ em risco, situação, motivos e ordem

**RN-55. R$ em risco.** É a perda do mês, separada em duas parcelas em bbl/dia:

```text
perda por vazão        = máx(0, vazão esperada × tempo operado − petróleo)    (rateLossBbl)
perda por horas paradas = vazão esperada × máx(0, meta − tempo operado)       (downtimeLossBbl)
R$ em risco            = (perda por vazão + perda por horas paradas) × 30 dias × R$ 517
```

- A **meta** de operação (`targetUptime`) é o tempo produzindo mediano dos parecidos, limitado entre 50% (`uptimeInvestigate`) e 100%. Sem parecidos, vale 95% (`uptimeTarget`).
- Com origem `current`, a perda por horas paradas é limitada a 3 vezes a produção do mês (`downtimeCap`).
- `expected` (petróleo esperado, média do mês corrido) = petróleo real + perda. É o número do CSV e do relatório.
- Um poço que parou (petróleo 0, produzindo no mês anterior) tem perda = vazão esperada × meta.

**RN-56. Situação calculada (alerta).**

| Alerta | Quando |
|---|---|
| **Investigar** | parou de produzir (zero no mês, com produção no anterior); **ou** desvio de vazão de −10% ou pior; **ou** operou menos de 50% do mês, ficou 20 pontos ou mais abaixo da meta e tem perda |
| **Observar** | desvio de vazão entre −3,5% e −10%; **ou** operou 20 pontos ou mais abaixo da meta |
| **Pode esperar** | todos os outros |
| **Sem referência** | poço novo ou com poucos meses após o pico, sem 3 poços parecidos com a mesma idade para a curva-tipo (RN-53) e que não parou de produzir. Sem R$ em risco; vai para o fim da fila e **não conta** em "Para investigar" |

Com **confiança baixa** (RN-66), o máximo é **Observar**, a menos que a vazão esteja **30% ou mais abaixo da curva-tipo** dos parecidos (`typeCurveDrop`). Poço que **parou de produzir** continua em Investigar: é um fato, não depende da curva.

**RN-57. Motivos** ("Por que está nessa posição?"): parou de produzir; tempo produzindo baixo frente aos parecidos; vazão por dia produzido abaixo da curva (a partir de −3,5%); água 15 pontos ou mais acima da mediana dos parecidos; curva com declínio acima de 3% ao mês; e, com confiança baixa, o motivo da confiança (RN-66).

**RN-58. Ordem da fila:** maior **R$ em risco ajustado** primeiro (R$ em risco × peso da confiança, RN-66; a tela sempre mostra o R$ em risco inteiro); empate → Investigar, Observar, Pode esperar; depois maior produção; depois código do poço. Poços "Sem referência" ficam no fim. A **posição** (`rank`) é sempre a da fila completa: buscar ou filtrar não renumera os poços.

**RN-59. Cache.** A produção é lida do banco uma vez e mantida em memória, e cada fila (operadora + campo) também. Tudo é refeito quando a **versão dos dados** muda (a cada importação ou remoção de mês, inclusive se feita por outro processo com `npm run seed`) ou quando os parâmetros mudam. Calcular uma fila leva de 10 ms a 350 ms (3R Potiguar e PetroRecôncavo, as maiores); as consultas seguintes levam milissegundos.

**RN-66. Confiança.** `confianca` é `baixa` quando:

| `motivo_confianca` | Quando |
|---|---|
| `Poço novo (X meses de produção)` | idade < 6 meses (`newMonths`) |
| `Curva-tipo de N poços parecidos` | o esperado vem da curva-tipo |
| `Ajuste com poucos meses` | ajuste próprio com exatamente o mínimo de pontos (3), em poço jovem ou com salto; ou poço sem referência por poucos meses após o pico |

Senão é `normal`, e `motivo_confianca` é `null`. Efeito: peso **0,5** (`confidenceWeight`) no R$ em risco **só para ordenar** (`adjustedLoss`), e situação máxima Observar (RN-56). Um ajuste de 3 pontos em poço **maduro sem salto** não é marcado: esse caminho não muda em relação ao método anterior.

### 7.4 Pontos em aberto

- **A ordem é só pelo R$ em risco**, e qualquer diferença gera valor. Um poço "Pode esperar" com 3% de queda de vazão num poço grande pode ficar acima de um "Investigar" pequeno. É intencional (a fila prioriza dinheiro), mas vale discutir um piso de ruído.
- **Poços novos** declinam mais rápido que uma exponencial (o declínio costuma ser hiperbólico, b > 0). Por isso, até 6 meses de produção o esperado vem da curva-tipo dos parecidos com a mesma idade (RN-53), e não de uma exponencial própria.
- **Salto de vazão em poço maduro.** Com o limiar de 30%, 2.802 dos 5.379 poços de idade desconhecida (52%) têm um salto nos últimos 6 meses válidos em out/2026, porque a vazão por dia produzido oscila bastante de um mês para o outro. A curva deles passa a partir do salto. Com 100%, são 1.130 poços; com 200%, 541. O limiar é o parâmetro `jumpThreshold`.
- **A curva-tipo depende do banco.** Com 12 meses, só poços que começaram a produzir depois de nov/2025 servem de candidatos. Importar mais meses melhora a referência e a idade dos poços.
- Uma queda que **persiste** continua gerando R$ em risco nos meses seguintes, até a janela da curva absorvê-la. Antes, o esperado partia do mês anterior e "esquecia" a queda em um mês.
- No Amazonas, a única outra operadora é a Eneva, com poços de gás e pouco óleo. Os poços da Petrobras ali caem para o critério `state` (qualquer vazão), e a meta de operação vai para o piso de 50%.
- Um poço que **some do arquivo** da ANP conta como "parou de produzir", mas 36% dos que somem voltam produzindo no mês seguinte. Hoje isso não é ajustável.
- Poços só de gás (sem petróleo em nenhum mês) ficam fora da fila, e o gás não entra no R$ em risco.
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

---

## 10. Parâmetros da fila

*Código: `src/modules/parameters/`. Tela: **Análise → Parâmetros**. API: `/api/v1/parameters`.*

**RN-70. Um conjunto de parâmetros para toda a equipe.** Os parâmetros ficam no servidor e valem para todo mundo. Não há um conjunto por pessoa, por operadora ou por campo.

**RN-71. Padrões.** Sem nada salvo, valem os padrões da tabela abaixo. O banco guarda **só o que difere do padrão**, e salvar um valor igual ao padrão apaga o ajuste.
*Com a curva de declínio, a vazão normalizada e os poços parecidos (seção 7), a fila deixou de ser idêntica à do frontend original. Em out/2026, nos 6.772 poços de 37 operadoras: Investigar 2.377 → 1.841, Observar 856 → 642, R$ em risco total R$ 225 mi → R$ 179 mi por mês.*

**RN-72. Validação.** Cada valor tem uma faixa (tabela abaixo); os inteiros não aceitam decimais; parâmetros desconhecidos são recusados. Também há duas regras entre parâmetros:

- a queda para observar precisa ser **menor** que a queda para investigar;
- o tempo mínimo de operação precisa ser **menor** que a meta de operação sem poços parecidos;
- os meses mínimos para a curva **não podem passar** da janela da curva.

Essas regras só recusam o que a **alteração em curso** provoca. Um conjunto salvo antes de uma regra existir não trava o salvamento de parâmetros sem relação com ele.

Um valor inválido é recusado inteiro (400), e nada é gravado.

**RN-73. Efeito imediato.** Ao salvar, a fila é recalculada para toda a equipe: situações, perdas, relatórios, exportação e textos de ajuda. As decisões já registradas não mudam; só o alerta calculado por baixo delas.

**RN-74. Simular antes de salvar.** A tela mostra, para a operadora escolhida, quantos poços ficariam em cada situação e quanto mudaria a perda com os valores digitados (`POST /api/v1/parameters/simulate`). Nada é gravado na simulação.

**RN-75. "Restaurar padrões" não grava sozinho.** Na tela, o botão só preenche o formulário com os padrões; é preciso salvar. A API também tem `DELETE /api/v1/parameters`, que volta tudo ao padrão de uma vez.

**RN-76. O que cada grupo muda:**

- **Quem vai para a investigação:** muda a situação dos poços (e, por consequência, a ordem dos empates e as contagens).
- **Valor da perda:** muda só os valores em R$. Como todos os poços são multiplicados pelo mesmo preço e pelos mesmos dias, **a ordem da fila e as situações não mudam**.
- **Avançado · cálculo:** muda a curva de declínio, quem é poço parecido, a meta de operação e os motivos.
- **Avançado · destaques nas telas:** muda só cores na interface (nada no cálculo).
- **Poços parados:** muda só a tela Poços parados (quem é parado, quem é vizinho, o desconto sem histórico). A fila de investigação não muda.

### Todos os parâmetros

#### Quem vai para a investigação

| Parâmetro | Chave | Padrão | Faixa aceita | O que faz |
|---|---|---|---|---|
| Queda para investigar | `investigateDrop` | 10 % | 1 a 90 | Vazão por dia produzido este percentual ou mais abaixo da curva leva o poço para "Investigar". |
| Queda para observar | `observeDrop` | 3,5 % | 0,5 a 89 | Vazão a partir deste percentual abaixo da curva (e menos que a queda para investigar) leva o poço para "Observar". |
| Tempo mínimo de operação | `uptimeInvestigate` | 50 % | 5 a 95 | Poço que produziu menos que isso do mês, ficou abaixo do normal dos parecidos e tem perda vai para "Investigar". Também é o piso da meta de operação. |
| Distância do normal dos parecidos | `uptimeGap` | 20 pontos | 1 a 80 | Pontos percentuais abaixo do tempo de operação típico dos poços parecidos para o poço entrar em alerta ("Observar", ou "Investigar" junto com o tempo mínimo). |

#### Valor da perda

| Parâmetro | Chave | Padrão | Faixa aceita | O que faz |
|---|---|---|---|---|
| Preço do barril | `barrelPrice` | 517 R$/bbl | 1 a 5000 | Converte a perda em barris por dia em R$ em risco. Não muda a ordem da fila nem quem é investigado: todos os poços são multiplicados pelo mesmo preço. |
| Dias por mês na perda | `lossDays` | 30 dias | 1 a 31 (inteiro) | Quantos dias a perda diária é multiplicada para virar perda mensal. Também não muda a ordem da fila. |
| Referência do preço | `barrelPriceNote` | Premissa do pitch: Brent US$ 91,49 × R$ 5,65. | até 200 caracteres | De onde vem o preço (cotação, câmbio, data). Aparece no painel "Como a fila é calculada" e na ajuda. |

#### Avançado · cálculo

| Parâmetro | Chave | Padrão | Faixa aceita | O que faz |
|---|---|---|---|---|
| Meta de operação sem poços parecidos | `uptimeTarget` | 95 % | 10 a 100 | Tempo de operação usado como normal quando o poço não tem poços parecidos para comparar. |
| Teto da perda por tempo parado | `downtimeCap` | 3 × | 0,5 a 20 | Sem produção no mês anterior, a perda por horas paradas não passa deste múltiplo da produção do poço. |
| Margem de água (BSW) | `waterMargin` | 15 pontos | 1 a 100 | Pontos percentuais de água acima da mediana dos parecidos para mostrar o motivo "água". Não muda a situação nem a perda. |
| Mínimo de poços parecidos | `minPeers` | 3 poços | 1 a 50 (inteiro) | Com menos parecidos na faixa de vazão, a comparação usa a bacia inteira; com menos de outras operadoras na bacia, o estado (RN-51). Também é o mínimo de pares para a variação dos parecidos. |
| Faixa de vazão do poço parecido | `similarBand` | 2 × | 1,1 a 10 | Parecido tem vazão base entre a do poço ÷ este número e × este número (2 = da metade ao dobro). |
| Variação dos parecidos: mínimo | `peerFactorMin` | 0,7 fator | 0,1 a 1 | Sem curva, o esperado é o último mês válido × variação dos parecidos. Menor variação aceita (0,7 = queda de 30%). |
| Variação dos parecidos: máximo | `peerFactorMax` | 1,3 fator | 1 a 3 | Maior variação aceita (1,3 = alta de 30%). |
| Curva de declínio: fator mínimo | `ownFactorMin` | 0,85 fator | 0,1 a 1 | Menor fator mensal da curva (0,85 = queda de 15% ao mês). |
| Curva de declínio: fator máximo | `ownFactorMax` | 1 fator | 1 a 3 | Maior fator mensal da curva. 1 = a curva nunca projeta alta. |
| Janela da curva de declínio | `trendWindow` | 6 meses | 2 a 24 (inteiro) | Meses válidos mais recentes que entram no ajuste da curva. |
| Meses mínimos para a curva | `curveMinMonths` | 3 meses | 2 a 24 (inteiro) | Meses válidos mínimos no ajuste (em poço jovem, a partir do pico). Com menos, não há curva própria (RN-53). Ajuste com exatamente este mínimo tem confiança baixa (RN-66). |
| Idade do poço jovem | `youngMonths` | 12 meses | 2 a 60 (inteiro) | Poço com menos meses de produção: curva ajustada só do pico em diante (RN-53). |
| Idade do poço novo | `newMonths` | 6 meses | 1 a 60 (inteiro) | Poço com menos meses de produção: sem curva própria, usa a curva-tipo dos parecidos e tem confiança baixa. Não pode passar da idade do poço jovem. |
| Salto de vazão que reinicia a curva | `jumpThreshold` | 30 % | 5 a 500 | Alta de vazão acima disso entre dois meses válidos seguidos reinicia o ajuste no salto (RN-53). |
| Peso do R$ em risco com confiança baixa | `confidenceWeight` | 0,5 fator | 0 a 1 | Multiplica o R$ em risco só para ordenar a fila (RN-58). |
| Queda da curva-tipo para investigar | `typeCurveDrop` | 30 % | 1 a 90 | Com confiança baixa, só vai para Investigar com vazão este tanto abaixo da curva-tipo (RN-56). |
| Operação mínima para medir a vazão | `rateMinUptime` | 25 % | 1 a 100 | Meses com operação abaixo disso ficam fora da curva e não geram desvio de vazão. |
| Declínio mensal para o motivo "curva" | `trendAlert` | 3 % | 0,1 a 50 | Curva com queda a partir deste percentual ao mês aparece como motivo. Não muda a situação. |

#### Poços parados

| Parâmetro | Chave | Padrão | Faixa aceita | O que faz |
|---|---|---|---|---|
| Meses sem produzir para contar como parado | `idleMonths` | 2 meses | 1 a 11 (inteiro) | Poço que já produziu e está há pelo menos este tanto de meses seguidos sem petróleo entra em Poços parados (RN-80). |
| Raio do vizinho | `idleRadiusKm` | 3 km | 0,5 a 10 | Vizinho está no mesmo campo ou a até esta distância (RN-82). |
| Faixa de profundidade do vizinho | `idleDepthBand` | 30 % | 5 a 100 | Vizinho tem profundidade até este percentual acima ou abaixo da do poço parado (RN-82). |
| Desconto da estimativa sem histórico | `idleRegistryDiscount` | 50 % | 0 a 90 | Desconto sobre a vazão dos vizinhos na camada "só cadastro" (RN-87). |

Também usam `minPeers` (mínimo de vizinhos para confiança alta e para a camada "só cadastro"), `rateMinUptime` (mês válido para medir a vazão) e `barrelPrice` (receita por ano).

#### Avançado · destaques nas telas

| Parâmetro | Chave | Padrão | Faixa aceita | O que faz |
|---|---|---|---|---|
| Barra de operação em destaque abaixo de | `uptimeBarLow` | 75 % | 1 a 100 | Na fila e no detalhe do poço, o tempo de operação fica âmbar abaixo deste percentual do mês. |
| Campo em destaque abaixo de | `fieldHealthyLow` | 80 % | 1 a 100 | No cartão do campo, o anel "sem alerta" fica âmbar quando menos que este percentual dos poços está em "Pode esperar". |
| Variação abaixo dos parecidos em destaque | `variationGap` | 5 pontos | 0 a 100 | No detalhe do poço, a "Variação no mês" fica âmbar quando o poço variou este tanto de pontos abaixo dos vizinhos. |

---

## 11. Poços parados

*Código: `src/modules/idle/` (`idle.engine.ts` são funções puras; `idle.model.ts`, o modelo; `idle.service.ts`, cache e consultas; `idle.dossier.ts`, o dossiê). Tela: **Inteligência → Poços parados**. API: `/api/v1/idle`. Testes: `tests/idle.ts`.*

Caça a poços parados com potencial: poços fechados cujos vizinhos de características parecidas continuam produzindo, com o potencial de reativação estimado. Serve à operadora (o que reativar primeiro) e a quem avalia a compra de um campo (o potencial que não aparece na produção atual).

**RN-80. Quem é parado.** Na camada **"com histórico"**, entra o poço que produziu petróleo em algum mês do banco e está há `idleMonths` (padrão 2) meses de calendário ou mais sem petróleo, contados do último mês com produção até o mês mais recente do banco. Um mês só sem produção costuma ser intervenção rápida e não conta. Poço que entregou gás no mês mais recente está produzindo e não entra.

**RN-81. O cadastro tira da caça.** Se o poço está na Tabela de Poços da ANP com situação arrasado, abandonado permanentemente, aguardando abandono definitivo, abandonado por logística exploratória, devolvido, injetando, produzindo e injetando, captação ou descarte de água, ou se é poço seco ou de injeção, ele não entra. Poço que não está na tabela entra, com a confiança rebaixada (RN-85).

**RN-82. Vizinho.** É vizinho de um poço parado o poço que:

| Condição | Por quê |
|---|---|
| produziu petróleo no mês mais recente do banco | é a prova de que o reservatório em volta continua entregando |
| está no **mesmo campo** ou a até `idleRadiusKm` (padrão 3 km) | proximidade; poço sem coordenada só vale pelo campo |
| tem profundidade até `idleDepthBand` (padrão 30%) acima ou abaixo | mesma zona produtora; sem profundidade de um dos dois, o filtro não se aplica |
| é de **qualquer operadora, inclusive a mesma** | aqui o vizinho da mesma operadora é a melhor referência |

A **formação geológica** não é filtro: só 14% dos poços fechados a têm preenchida. Vizinho da mesma formação vem primeiro na lista e aumenta a confiança. Valem os 20 vizinhos mais parecidos: mesma formação primeiro, depois do mais perto ao mais longe. Coordenadas, profundidade (`PROFUNDIDADE_SONDADOR_M`; na falta, medida ou vertical) e formação (`GEOLOGIA_FORMACAO_FINAL`) vêm da Tabela de Poços da ANP.

**RN-83. Vazão antes de parar** é a vazão por dia produzido do último mês válido (operou pelo menos `rateMinUptime`) até 2 meses antes da parada. Sem mês válido recente, vale a maior média do mês corrido entre os meses com produção até 2 meses antes da parada, **sem normalizar pelas horas**: um teste de 4 horas com 1,1 bbl/dia viraria 200 bbl por dia produzido. Um mês válido mais antigo só serve de teto, porque o poço pode ter caído muito desde então (196 bbl/d em nov e 2 a 4 bbl/d nos meses antes de parar). Nesse caso a confiança cai um nível.

**RN-84. Estimativa: modelo ou referência, quem errar menos.**

- **O que se estima:** a razão de retorno, log(vazão na volta ÷ vazão antes de parar). A vazão provável é a vazão antes de parar × a razão estimada.
- **Base de treino:** os casos reais do banco de poço que ficou `idleMonths` meses ou mais parado e voltou a produzir, com vazão de antes medida em mês válido (RN-83). A vazão na volta é a do mês da volta ou, se ele operou pouco demais, a do mês seguinte.
- **Modelo:** regressão pela mediana com regularização (mínimos quadrados reponderados, `src/modules/idle/idle.model.ts`, sem dependências), com 11 sinais: meses parado, vazão antes, tendência da vazão, BSW e sua subida, operação no último mês e sua queda, variação dos vizinhos no período, vazão dos vizinhos frente à do poço, número de vizinhos e meses produzidos. A mediana, e não a média, porque a razão tem caudas longas.
- **Referência:** a mediana das razões de retorno da base ("o poço típico volta com X% da vazão de antes").
- **Teste:** treina com as voltas até 3 meses antes do fim do banco e confere nas voltas dos últimos 3 meses. Quem tiver o menor erro típico (mediana do erro) estima. A tela mostra os dois erros e avisa quando a referência ganhou. Com menos de 30 casos de treino ou 20 de teste, usa a referência.
- **Faixa:** pessimista e otimista são a provável × os percentis 20 e 80 dos erros fora da amostra (validação cruzada em 5 partes para o modelo; os próprios casos para a referência). Espera-se que cerca de 6 em cada 10 voltas caiam dentro dela.
- **Receita por ano** = vazão × 365 × fração do tempo operando × `barrelPrice`. A vazão é por dia produzido; a fração é a média do tempo operado pelos poços produzindo no mês de referência (89% em out/2026), porque nenhum poço opera o ano inteiro sem parar. O custo da intervenção não entra: o Ruma não tem esse dado.

*Com os dados de nov/2025 a out/2026: 332 casos (207 de treino, 125 de teste). O modelo errou 44% e a referência 39%, então **a referência estima**: na mediana, o poço volta com 99% da vazão de antes. A faixa vai de 0,65× a 2,12× a provável e acertou 61% das voltas do teste. Nos testes de desenvolvimento, mínimos quadrados comuns erraram mais que a regressão pela mediana, porque a média se deixa puxar pelas voltas extremas. Com mais meses no banco, o modelo é treinado e testado de novo a cada importação e passa a estimar se ganhar.*

**RN-85. Confiança e ordem.** Na camada "com histórico", a confiança começa **alta** com pelo menos `minPeers` vizinhos medidos, **média** com 1 ou 2 e **baixa** sem nenhum. Sobe um nível com vizinho produzindo (vazão medida) na mesma formação. Desce um nível sem cadastro na ANP e outro com vazão de antes incerta (RN-83). A lista é ordenada pela receita provável × peso da confiança (alta 1, média 0,75, baixa 0,5).

**RN-86. Sinais da parada são hipóteses.** A partir dos meses antes da parada, o Ruma aponta: água subindo (BSW 5 pontos acima de 2 a 4 meses antes) ou muita água (BSW ≥ 90%); horas caindo (operação ≤ 50% ou queda de 20 pontos); vazão caindo (15% ou mais em poucos meses); parada coletiva (3 ou mais poços da mesma operadora e campo pararam no mesmo mês, o que sugere causa de superfície); histórico curto. Todos são apresentados como hipótese a confirmar em campo, nunca como diagnóstico.

**RN-87. Camada "só cadastro".** Poço com situação fechado, abandonado temporariamente (com ou sem monitoramento), parado aguardando intervenção ou em intervenção na Tabela de Poços da ANP, em terra, reclassificado como produtor de petróleo, com campo informado, e **sem produção em nenhum mês do banco**. A estimativa é a vazão dos vizinhos de 25% a 75% (pessimista, provável, otimista) × (1 − `idleRegistryDiscount`), e só existe com pelo menos `minPeers` vizinhos medidos. A confiança é sempre baixa. Essa camada fica numa aba separada e fora do ranking principal e da soma do potencial.

*Em out/2026: 520 poços na camada "com histórico" e 5.368 na "só cadastro", somando todas as operadoras.*

**RN-88. Decisões dos poços parados** ficam na mesma tabela das decisões da fila, com `kind = 'idle'`, e são independentes delas (um poço pode estar "Visita marcada" na fila e "Avaliar reativação" aqui).

```text
(sem decisão) ──► Avaliar reativação ──► Reativação proposta
(sem decisão) ──► Reativação proposta
(sem decisão) ──► Descartado (motivo obrigatório)
qualquer decisão ──► (reabrir) ──► sem decisão
```

O poço precisa existir na produção ou na Tabela de Poços. Descartados somem da lista e das somas, mas podem ser vistos pelo filtro "Descartados".

**RN-89. Dossiê de reativação.** Para um poço ou para um escopo (operadora, campo ou bacia), o backend monta os fatos: números calculados, vizinhos, sinais (como hipóteses), origem da estimativa e erro medido. Com IA configurada (`LLM_*`), o LLM redige o texto a partir só desses fatos, em tom **operacional** no modo "Minha operadora" (o que checar antes da intervenção) ou **de negócio** no modo "Por campo ou bacia" (potencial escondido, argumento na negociação). Sem IA, ou se o provedor falhar, sai um texto padrão com os mesmos números. O texto fica em cache pelo hash dos fatos. No dossiê do escopo, a soma do potencial é só da camada "com histórico"; a "só cadastro" vem à parte. Na fila, o poço que também está em Poços parados ganha o selo "Parado", com link para a outra lista.

