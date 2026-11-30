# Relatórios operacionais — contrato e cobertura

Revisão do contrato em `AgoraVoce/AV-Backend` `main` (`9cb83f504b1e16d1460907e4436958dcdba4586e`), `src/docs/openapi.yaml`, operação `GET /api/v1/admin/reports`, schema `ClinicReports`. A consulta é restrita a `ADMIN`, recebe `dateFrom` e `dateTo` (datas ISO), usa o mês corrente como padrão e aceita no máximo 367 dias. O front-end envia as duas datas explicitamente.

## Indicadores disponíveis e exibidos

| Campo da API                                              | Apresentação                                | Semântica documentada                                                                 |
| --------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------- |
| `period.dateFrom`, `period.dateTo`, `period.timezone`     | Período e fuso consultados                  | Valores efetivamente devolvidos pelo servidor                                         |
| `summary.totalEntries`                                    | Entradas                                    | Coorte por data de entrada                                                            |
| `summary.completed`                                       | Atendimentos finalizados                    | Contagem na coorte do resumo                                                          |
| `summary.cancelled`                                       | Entradas canceladas                         | Status tal como retornado; não é renomeado como desistência sem definição do contrato |
| `summary.waiting`, `called`, `inProgress`                 | Estado da fila e atendimentos ativos        | Contagens do resumo por entrada                                                       |
| `summary.averageWaitSeconds`, `measuredWaits`             | Espera média e quantidade de amostras       | Segundos até `startedAt`; amostras sem timestamp não participam                       |
| `bySeverity[]`                                            | Entradas por `VERMELHO`, `AMARELO`, `VERDE` | Contagem de entradas agrupada pela gravidade canônica                                 |
| `doctors[].name`, `completed`, `averageAttendanceSeconds` | Finalizações e duração média por médico     | Produtividade por data de finalização; duração nula é exibida como indisponível       |

O cliente valida a estrutura da resposta em runtime e rejeita gravidades fora do conjunto canônico, contagens inválidas ou durações incompatíveis. Duração `0` permanece zero; `null` é apresentado como ausência de amostras. Nenhuma média geral é calculada no navegador a partir das médias individuais.

## Indicadores solicitados sem campo no contrato atual

A resposta `ClinicReports` não tem campos/séries para:

- atendimentos/pacientes agrupados por dia (`byDay`, `daily`, ou equivalente);
- espera média agrupada por gravidade (só existe `summary.averageWaitSeconds` agregado);
- duração média geral (existe apenas `doctors[].averageAttendanceSeconds` por médico);
- distribuição por faixa horária (`byHourRange` ou equivalente);
- entradas/atendimentos agrupados por médico separadamente do campo disponível `doctors[].completed`.

Logo, o front-end não sintetiza essas informações. `summary.cancelled` também não contém uma descrição que permita afirmar que todos os cancelamentos correspondem ao estado de negócio DESISTENTE; a interface conserva o rótulo “Entradas canceladas”. Para cobrir os critérios restantes, o endpoint/DTO precisa ser alinhado no backend e na especificação de produto. Nenhuma alteração foi feita no AV-Backend nem no AV-Documents.

A issue #58 permanece aberta; os indicadores ausentes foram registrados para alinhamento de contrato/produto.

## Verificação

A cobertura Playwright com interceptações locais verifica período de um dia e intervalo, limite de datas, dados completos/parciais, médico sem média, valor zero, estado sem registros, falha/retentativa, respostas concorrentes e sessão/autorização. As interceptações são somente de teste e não representam homologação com API real.

Na revisão de 30/11/2026, `npm run test:local-api -- --workers=1` passou com 116 testes; `npm run test:visual:api -- --workers=1` passou com 82 verificações desktop/mobile; `npm test -- --workers=1` passou com 134 testes. `npm run lint`, `npm run build`, `npm run tokens:check` e `npm run design:lint` também passaram. O build mantém o aviso do Vite para o bundle JavaScript de 503,57 kB, acima do limite de aviso configurado em 500 kB.

`npm run visual:report` gerou 111 capturas. As telas de relatório desktop/mobile tiveram `overflowPx: 0` e nenhuma rolagem interna da tabela. Os 9 alertas da galeria são rolagens internas intencionais em tabelas/listas e abas horizontais de outras telas administrativas e de recepção; nenhum é overflow da página nem pertence a estas telas de relatório.

## OpenSpec e homologação

O checkout do AV-FrontEnd não contém `openspec/` nem a CLI `openspec`; não havia change existente para atualizar ou arquivar, e nenhuma change manual foi criada sem o fluxo de validação do projeto. A suíte visual e os testes de contrato usaram API interceptada e dados sintéticos. Não houve homologação com API real.
