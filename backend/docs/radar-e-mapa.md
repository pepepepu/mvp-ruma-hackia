# Radar do próximo mês e mapa do risco

## Radar do próximo mês

**O que responde:** entre os poços que hoje **não** estão em Investigar, quais têm mais chance de entrar em Investigar no mês seguinte.

**Como aprende.** Para cada mês do banco (a partir do 4º), o backend calcula a fila daquele mês com os parâmetros atuais, como se fosse o mês mais recente, e guarda 17 sinais de cada poço candidato: desvio da vazão, tempo produzindo frente aos parecidos, queda de horas, água e sua variação, variação da vazão nos dois últimos meses, declínio da curva, instabilidade, se está em Observar, confiança baixa, meses com pouca operação, tamanho do poço, histórico de alertas e perda relativa. A resposta é se o poço estava em Investigar no mês seguinte. Um modelo de regressão logística (sem dependências, em `src/modules/radar/radar.model.ts`) aprende o peso de cada sinal.

**Como é testado.** O modelo é treinado sem o penúltimo mês, prevê esse mês e é conferido com o último mês do banco. Com os dados de nov/2025 a out/2026, testado em set/2026 → out/2026:

| | Acerto entre os 10% mais bem pontuados |
|---|---|
| Radar | 28% |
| Poços que já estavam em Observar | 15% |
| Escolha ao acaso | 12% |

A área sob a curva ROC foi 0,69, e o radar já apontava 24% dos poços que entraram em Investigar entre os seus 10% primeiros.

**Estimativa de cada poço.** A pontuação vira chance pela taxa real de acerto, no teste, dos poços com pontuação parecida (10 faixas). Nível **alta** = 10% mais bem pontuados no teste; **média** = 25%.

**Custo.** O cálculo leva cerca de 20 s, roda logo depois de a API subir e fica em cache até mudar a produção ou os parâmetros.

## Mapa do risco

As coordenadas vêm da **Tabela de Poços Perfurados** da ANP (CDP → Consulta de poços → Exportar p/ csv), colunas `LATITUDE_BASE_DD` e `LONGITUDE_BASE_DD`. O arquivo pode ficar em `dadosPublicosPocos/` (a carga reconhece pelo cabeçalho e não o confunde com a produção) ou ser enviado pela própria tela do mapa (`POST /api/v1/locations`). A tabela inteira fica em `well_registry` (situação, formação, profundidade, campo, operadora), que também alimenta os [Poços parados](regras-de-negocio.md#11-poços-parados). O nome do poço é comparado sem traços nem zeros à esquerda (`1-ABV-1D-RN` = `1ABV 0001D RN`). Poço sem coordenada vai para o centro do seu campo; se o campo não tiver nenhuma, fica fora do mapa.

## Rotas

| Rota | O que devolve |
|---|---|
| `GET /api/v1/radar?operator=&field=&level=&page=&pageSize=` | Poços candidatos da operadora ordenados pela chance, com os 3 sinais que mais pesaram e a avaliação do modelo em `meta.evaluation`. |
| `GET /api/v1/radar/wells/{id}` | A chance de um poço (`data` nulo se ele já está em Investigar). |
| `GET /api/v1/map?operator=&field=` | Poços com latitude, longitude, situação, R$ em risco, chance do radar e o histórico mês a mês (situação e R$ em risco) para a linha do tempo. |
| `POST /api/v1/locations?fileName=` | Corpo = CSV da tabela de poços. Substitui as coordenadas. |
