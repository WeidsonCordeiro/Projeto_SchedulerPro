# Pontos de atenção da Fase 6 para etapas posteriores

**Data:** 29/12/2026  
**Tipo:** Registo de ressalvas aceites na integração da Fase 6.  
**Origem:** auditorias e relatórios da Fase 6, 6.1 e 6.1.2.  
**Âmbito:** estes pontos ficam para tratamento posterior. Não fazem parte do commit da Fase 6 como correcções. A Fase 7 não está iniciada por este documento.

A Fase 6, com as correcções 6.1 e 6.1.2, foi integrada com classificação **B — validada com ressalvas**. Os relatórios de origem permanecem a fonte detalhada:

- `docs/reports/schedulerpro-phase-6-implementation-report.md`
- `docs/reports/schedulerpro-phase-6-final-read-only-audit.md`
- `docs/reports/schedulerpro-phase-6.1-concurrency-fixes-report.md`
- `docs/reports/schedulerpro-phase-6.1-final-read-only-audit.md`
- `docs/reports/schedulerpro-phase-6.1.2-integrity-fixes-report.md`

---

## Resolvido antes da integração

| Achado | Estado |
|--------|--------|
| F6-A01 — decisões concorrentes de reentrada | Resolvido na Fase 6.1 |
| F6-A02 — submissão de pagamento concorrente com cancelamento | Resolvido na Fase 6.1 |
| F6-A08 — decisão repetida de reentrada | Resolvido na Fase 6.1; replay HTTP da rejeição coberto na 6.1.2 |
| F6.1-C01 — fingerprint na recuperação de `11000` | Corrigido na Fase 6.1.2 |
| F6.1-C02 — reconciliação de qualquer HTTP 409 | Corrigido na Fase 6.1.2 |
| F6.1-T02 — teste HTTP de rejeição repetida | Coberto na Fase 6.1.2 |

---

## Pontos de atenção para depois

| ID | Ponto | Tratamento posterior |
|----|--------|----------------------|
| F6-A03 | Suites completas historicamente instáveis (timeouts de 5000 ms e CDB-01). A suite da 6.1.2 passou 1759/1759, mas uma execução verde não apaga as falhas anteriores. | Monitorizar. Não aumentar timeouts para mascarar instabilidade. |
| F6-A04 | Depois da reentrada, `GET /billing` omite a assinatura cancelada quando já existe assinatura vigente. | Devolver o histórico cancelado em separado do contrato actual. |
| F6-A05 | Cobertura HTTP incompleta de MANAGER/EMPLOYEE, reentrada de outro tenant e cancelamento público com token real depois do cancelamento comercial. | Completar os testes HTTP. |
| F6-A06 | A interface não tem prova de confirmação do cancelamento, pedido de reentrada, nem aprovação/rejeição. O fluxo autenticado não foi visto no browser. | Testes de página e verificação autenticada no browser. |
| F6-A07 | A efectivação persistida do cancelamento pode gravar estado e auditoria fora da transacção do pedido, no scheduler e no billing sem sessão. | Avaliar auditoria transaccional da efectivação. |
| F6-A09 | `PaymentService.confirm` calcula `confirmedAt` fora do callback e reutiliza-o no retry. | Avaliar a serialização da confirmação na fronteira de `cancelEffectiveAt`. |
| F6-A10 | `FinancialExceptionService.grant` lê `cancelEffectiveAt` fora da transacção. A política continua a impedir que a excepção remova `SUBSCRIPTION_CANCELLED`. | Relê o limite dentro da transacção. |
| F6-A11 | Dívidas herdadas: `PLATFORM_PAYMENT_CONFIRMED` depois do commit; `DELETE /api/companies/:id` sem middleware operacional; lease de 55 s do scheduler (F4-R01); CDB-01. | Tratar cada dívida na sua própria etapa. |
| F6.1-T01 | As corridas `Promise.all` continuaram a observar só uma ordem (`approve=200 reject=409`, `submit=201 cancel=200`). As duas ordens estão cobertas por testes serializados. | Observar a ordem inversa concorrente sem sleeps e sem enfraquecer asserções. |
| F6.1.2-L01 | A recuperação de `11000` no submit não foi observada de forma independente nos logs. A serialização em `Company` torna esse caminho menos frequente na mesma empresa. | Prova específica do caminho de recuperação, se voltar a ser observável. |
| F6.1.2-L02 | O replay sequencial de um pedido já aprovado não reentra no caminho de preço. O 409 de negócio está demonstrado enquanto o pedido continua pendente. | Manter a distinção entre idempotência e reconciliação de erro. |
| F6-IMP-01 | `PAYMENT_SUBMITTED` continua depois do commit, como na Fase 4. | Avaliar auditoria da submissão na mesma transacção. |
| F6-IMP-02 | Os três instantes de `cancelEffectiveAt` foram avaliados na política com `evaluatedAt`. Falta prova HTTP com o relógio real. | Teste HTTP nos três instantes. |
| F6-IMP-03 | Não houve falha injectada a meio da transacção de cancelamento ou reentrada para provar rollback da auditoria. | Teste de rollback. |
| F6-IMP-04 | Documentos antigos sem `founderEligible` continuam elegíveis no primeiro contrato, salvo se já existir assinatura cancelada. | Confirmar o critério em dados legados, se existirem. |
| F6-IMP-05 | Os testes do cliente não foram reexecutados na 6.1.2. Os contratos de sucesso 201/200 mantiveram-se. | Reexecutar a suite do cliente se a interface ou os contratos mudarem. |

---

## Fora de âmbito até nova autorização

- Não iniciar a Fase 7 a partir deste registo.
- Não tratar estes pontos como bloqueio retroactivo da Fase 6 já integrada.
- Não alterar regras comerciais da Fase 6 sem uma etapa própria.
