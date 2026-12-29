# Auditoria independente das correcções da Fase 6.1

**Data:** 29/12/2026  
**Tipo:** Auditoria técnica independente, completa e exclusivamente read-only.  
**Branch:** `feature/platform-phase-6-cancellation-reentry`  
**HEAD:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, stash, reset, clean, rebase ou checkout. `develop` não foi alterada.  
**Correcções:** nenhuma. Código, testes e documentação pré-existente não foram alterados.

O relatório `docs/reports/schedulerpro-phase-6.1-concurrency-fixes-report.md` foi lido como contexto. Não foi tratado como prova.

A Fase 7 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

**Recomendação:** **Apta para commit com ressalvas documentadas.**

A classificação A não se aplica: a primeira suite completa desta auditoria falhou; há lacunas de cobertura nas ordens inversas das corridas e na rejeição repetida; e permanecem os achados F6-A03 a F6-A07 e F6-A09 a F6-A11. A classificação C também não se aplica: o código e os testes Mongo demonstram aprovação concorrente idempotente, uma só assinatura vigente, serialização da submissão com o cancelamento, e recusa de pagamento depois de `cancelEffectiveAt` ou de `status = cancelled`.

O fluxo autenticado da interface não foi verificado no browser. Não se usou a base de produção.

---

## 1. Identificação Git

Checkpoint no início da auditoria:

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `feature/platform-phase-6-cancellation-reentry` |
| HEAD completo | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Último commit | `a615ab5 Implementa política de acesso e suspensões comerciais da plataforma.` |
| Staged | nenhum |
| Unstaged | alterações da Fase 6, incluindo `PaymentService.ts` |
| `develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `origin/develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `develop` vs HEAD | `0 0` |
| `origin/develop` vs `develop` | `0 0` |
| Commit base `a615ab58a650c7bd7033f31c4fbd55f280701f0f` | presente; é o próprio HEAD |

A branch e o HEAD correspondem ao esperado. A implementação e as correcções estão só na working tree.

Untracked no início, além dos relatórios da Fase 6 e do relatório 6.1:

- `server/src/modules/platform/services/ReentryService.ts`
- `server/src/modules/platform/services/SubscriptionCancellationService.ts`
- `server/src/modules/platform/services/cancellation-date.ts`
- `server/src/modules/platform/models/ReentryRequest.model.ts`
- `server/src/modules/platform/controllers/PlatformReentryController.ts`
- `server/src/modules/companies/controllers/CompanyCommercialLifecycleController.ts`
- `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`
- `server/tests/unit/platform/cancellation-date.test.ts`

Não havia divergência Git a documentar. Esta auditoria acrescenta apenas este ficheiro.

---

## 2. Resumo executivo

F6-A01 e F6-A02 foram reavaliados no código real.

A decisão de reentrada serializa no documento `Company`, relê o pedido dentro da transacção e só trata um conflito como sucesso quando o estado persistido coincide com a acção pedida. Uma decisão incompatível devolve 409 e não altera o pedido. Três execuções isoladas da Fase 6 devolveram HTTP 200/200 nas duas aprovações concorrentes, com uma assinatura vigente, a antiga cancelada e um único evento `PLATFORM_REENTRY_APPROVED`.

A submissão de pagamento toca `Company` dentro de `withCompanyLifecycleTransaction`, relê empresa e assinatura com a sessão, executa `evaluateAndPersistStatus` na sessão e recusa `cancelEffectiveAt` ou assinatura cancelada antes de criar o pagamento. A auditoria e a notificação só correm depois de uma criação efectiva.

A suite completa do servidor falhou na primeira execução desta auditoria (CDB-01, dívida herdada) e passou na repetição isolada da suite completa: 145 ficheiros, 1750 testes, exit 0. A suite completa não é declarada uniformemente verde.

---

## 3. Auditoria detalhada F6-A01

### Código

`ReentryService.decide` faz, por esta ordem:

1. Toque de `Company` com `touchAccessSerialization` e a sessão.
2. Leitura do pedido pendente com a sessão.
3. Se o pedido já não está pendente, `resolvePersistedDecision`: a mesma acção devolve o estado gravado; a acção oposta lança 409.
4. Aprovação: elegibilidade, preço standard, `founderEligible: false`, criação da assinatura `past_due`, actualização condicional do pedido, auditoria `PLATFORM_REENTRY_APPROVED` na sessão.
5. Se a actualização condicional falhar depois da criação, a transacção aborta. A assinatura criada pela perdedora não é confirmada.
6. Fora da transacção, `reconcileConcurrentDecision` só aceita `11000` ou HTTP 409 quando o pedido persistido já está no estado pedido. Se o estado persistido for a decisão oposta, lança 409. Se o pedido continuar pendente, o erro original segue, excepto `11000`, que passa a 409.

Um erro que não seja `11000` nem `AppError` 409 não é reconciliado. Conflitos transitórios continuam a ser repetidos por `withCompanyLifecycleTransaction`; se esgotarem, não são convertidos em sucesso.

O índice único parcial de assinatura vigente em `Subscription` permanece. As rotas de aprovação e rejeição continuam a exigir `PLATFORM_REENTRY_REVIEW`. O pedido do OWNER continua isolado por tenant e papel.

### Testes e estado persistido

O teste `não duplica cancelamento nem reentrada em pedidos concorrentes` exige HTTP 200 nas duas aprovações, estado `approved` nas duas respostas, uma assinatura vigente, uma cancelada, duas assinaturas no total, um evento `PLATFORM_REENTRY_APPROVED` e pedido persistido `approved`.

O teste `mantém uma só decisão válida quando aprovação e rejeição concorrem` lê o pedido no Mongo, exige 200 na decisão vencedora e 409 na incompatível, e confirma que uma decisão posterior incompatível devolve 409 sem alterar o estado nem a contagem de assinaturas vigentes.

Três execuções isoladas:

| Execução | Aprovações concorrentes | Aprovação vs rejeição | Resultado |
|----------|-------------------------|------------------------|-----------|
| 1 | 200 e 200 | approve=200, reject=409 | 15/15, exit 0 |
| 2 | 200 e 200 | approve=200, reject=409 | 15/15, exit 0 |
| 3 | 200 e 200 | approve=200, reject=409 | 15/15, exit 0 |

Nas três execuções a aprovação venceu a rejeição. O teste aceita também a ordem inversa. Essa ordem não foi observada nesta auditoria.

A aprovação repetida depois de aprovado está coberta pelo caminho em que o pedido já não está pendente e a acção coincide. A rejeição repetida depois de rejeitada usa o mesmo caminho no código, mas não tem teste HTTP próprio.

**Conclusão F6-A01:** o achado original está resolvido no código e demonstrado para duas aprovações concorrentes e para aprovação contra rejeição. Não se observou segunda assinatura vigente nem segundo evento de aprovação.

---

## 4. Auditoria detalhada F6-A02

### Código

`PaymentService.submit` valida chave, empresa, moeda e método fora da transacção e volta a validar a empresa dentro da transacção. Dentro de `withCompanyLifecycleTransaction`:

1. `CompanyRepository.touchAccessSerialization` com a sessão.
2. Releitura de `Company` com a sessão.
3. `findCurrentByCompanyId` com a sessão.
4. `evaluateAndPersistStatus(..., session)`.
5. Recusa se não houver assinatura vigente ou se `status = cancelled`.
6. Recusa se `cancelEffectiveAt` estiver definido.
7. Idempotência e pagamento pendente lidos com a sessão.
8. Cotação Founder/standard com a sessão.
9. `Payment.create` com a sessão.

Cada retry de `withCompanyLifecycleTransaction` volta a executar o callback, portanto volta a tocar a empresa e a ler a assinatura. O helper não reutiliza leituras da tentativa anterior.

A auditoria `PAYMENT_SUBMITTED` e a notificação só correm se `created === true`, depois do commit. Um replay idempotente dentro da transacção devolve o pagamento existente sem nova auditoria.

Os índices únicos de `idempotencyKey` e de pagamento `submitted` por assinatura permanecem. País, moeda, método, valor e estado submetido mantêm as regras anteriores. `input.amount` continua sem ser usado, como na Fase 4.

`PaymentService.confirm` continua a recusar assinatura cancelada, `cancelEffectiveAt <= confirmedAt` e período além de `cancelEffectiveAt`.

A verificação de cancelamento continua a ocorrer antes da devolução idempotente. Um replay da mesma chave depois do cancelamento continua recusado. Isto preserva a ordem da Fase 6, não a idempotência posterior ao cancelamento.

### Testes

- Submissão antes do cancelamento: 201; depois do pedido, 409; um só pagamento.
- Submissão depois do cancelamento agendado: 409; nenhum `submitted`.
- Submissão depois de `cancelled`: 409; zero pagamentos.
- Submissão e cancelamento concorrentes: cancelamento 200; submissão 201 ou 409; no máximo um pagamento; se 201, confirmação posterior 409 e sem `currentPeriodEnd`.

Três execuções isoladas: `submit=201 cancel=200` nas três. A ordem em que o cancelamento vence e a submissão devolve 409 não foi observada nesta auditoria. O teste aceita essa ordem.

A regressão da Fase 4, isolada, passou 13/13, incluindo idempotência da mesma chave, Pix/BRL, Founder e registo administrativo.

**Conclusão F6-A02:** a janela em que a submissão lia a assinatura e criava o pagamento sem tocar `Company` deixou de existir no código. A serialização usa a mesma estratégia do cancelamento e da confirmação.

---

## 5. Evidência transaccional e de concorrência

Não se aceitou `touchAccessSerialization` isoladamente.

| Operação | Toque antes das leituras críticas | Leituras com sessão | Retry relê o estado |
|----------|-----------------------------------|---------------------|---------------------|
| Aprovação/rejeição de reentrada | sim | pedido, empresa, preço, assinatura | sim, o callback é repetido |
| Submissão de pagamento | sim | empresa, assinatura, pagamentos | sim |
| Cancelamento | sim | assinatura e pagamentos confirmados | sim |
| Confirmação de pagamento | sim, depois de ler a empresa | pagamento, assinatura | sim, excepto `confirmedAt` calculado fora |

Na aprovação, a perdedora que ainda vê o pedido pendente e encontra assinatura vigente recebe 409 de elegibilidade; a reconciliação só devolve sucesso se o pedido já estiver aprovado. Na submissão, a perdedora que encontra `cancelEffectiveAt` recusa antes de criar o pagamento.

Os testes consultam o Mongo depois das corridas. Não se observaram pagamentos duplicados nem duas assinaturas vigentes.

---

## 6. Resultados dos testes

Timeouts não foram aumentados. Testes Mongo usaram MongoMemoryReplSet. Runner: `npm test` em `server/`.

| Comando | Exit | Ficheiros / testes | Duração | Notas |
|---------|------|--------------------|---------|-------|
| `npx tsc --noEmit` | 0 | TypeScript do servidor | 22 s | |
| `npm test -- tests/unit/platform/cancellation-date.test.ts tests/unit/platform/CompanyAccessPolicy.test.ts tests/unit/platform/commercial-permissions.test.ts tests/unit/companies/company-lifecycle-transaction.test.ts` | 0 | 4 / 28 | 1,62 s | |
| `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts --disableConsoleIntercept` | 0 | 1 / 15 | 38,55 s | 1.ª repetição isolada |
| o mesmo comando | 0 | 1 / 15 | 36,48 s | 2.ª repetição |
| o mesmo comando | 0 | 1 / 15 | 38,70 s | 3.ª repetição |
| `npm test --` Mongo fases 2, 3, 4, 4 correcções, 5 e 5.1 | 1 | 6 ficheiros; 93 passed, 1 failed | 120,38 s | timeout 5000 ms em `administrador regista e confirma um pagamento recebido` (5431 ms), sob carga conjunta |
| `npm test -- tests/integration/platform/phase-4-commercial-management.mongo.test.ts` | 0 | 1 / 13 | 38,12 s | repetição isolada do ficheiro que falhou |
| `npm test --` Mongo fases 4 correcções, 5 e 5.1 | 0 | 3 / 31 | 83,72 s | |
| `npm test` suite completa, 1.ª execução | 1 | 145 ficheiros; 1749 passed, 1 failed | 343,73 s | `CDB-01 iter 2`: write conflict não convertido em `AppError`. Esta execução coincidiu com outra suite Mongo no mesmo ambiente. |
| `npm test -- tests/integration/companies/company-delete-booking-concurrency.mongo.test.ts` | 0 | 1 / 13 | 11,10 s | repetição isolada |
| `npm test` suite completa, 2.ª execução, sem outra suite em paralelo | 0 | 145 / 1750 | 313,62 s | |

A primeira suite completa **não** passou. A segunda passou. Não se declara a suite uniformemente verde.

O cliente não foi alterado nesta correcção. Os contratos de sucesso consumidos pela interface (submissão 201, aprovação 200) mantêm-se. A decisão incompatível passou de 200 com o estado já gravado para 409. Os testes do cliente não foram executados. O browser autenticado não foi executado.

---

## 7. Regressão das Fases 2 a 6

Verificação actual do código e dos testes, sem substituir pela auditoria anterior:

| Comportamento | Evidência actual |
|---------------|------------------|
| Cancelamento imediato sem período pago vigente | `SubscriptionCancellationService` + teste Mongo da Fase 6 |
| Cancelamento agendado até ao fim do período pago | teste `agenda o cancelamento no fim do período pago` |
| Acesso antes, exactamente em, e depois de `cancelEffectiveAt` | `CompanyAccessPolicy` usa `findForAccess` e `cancelEffectiveAt <= evaluatedAt`; teste com os três instantes |
| Pagamentos históricos | billing lista pagamentos da empresa; submit recusado não apaga o pagamento anterior |
| Reentrada com o mesmo `companyId` | aprovação cria assinatura na mesma empresa |
| Assinatura antiga cancelada | testes de reentrada e de aprovação concorrente |
| Nova assinatura standard, sem Founder e sem trial | `priceKind: standard`, `founder: false`, `founderEligible: false`, sem `trialStartedAt` |
| `TrialStartService` sem novo trial após cancelamento | guarda `cancelledHistory` ou `founderEligible === false`; teste Mongo |
| Suspensão administrativa independente | teste de reentrada com suspensão activa |
| Excepção financeira não remove cancelamento | política acrescenta `SUBSCRIPTION_CANCELLED` mesmo com excepção; o grant ainda lê `cancelEffectiveAt` fora da transacção (F6-A10) |
| OWNER consulta histórico | `GET /billing` sem `requireOperationalCompany`; teste após cancelamento |
| Outro tenant | billing cruzado 404 no teste da Fase 6; reentrada cruzada continua sem teste HTTP (F6-A05) |

Mongo das fases 2 e 3 passou na execução conjunta. A Fase 4 passou isolada e na suite completa final. Fases 5 e 5.1 passaram. Fase 6 passou três vezes isolada e na suite completa final.

---

## 8. Estado dos achados F6-A03 a F6-A11

### F6-A03 — Suites completas instáveis

- **Estado:** Mantém-se, com alteração do resultado desta sessão.
- **Ficheiro:** suite completa; `company-delete-booking-concurrency.mongo.test.ts`; timeout 5000 ms.
- **Evidência:** 1.ª suite completa exit 1, CDB-01 iter 2. Isolado, CDB 13/13. 2.ª suite completa exit 0, 1750/1750. Execução conjunta das fases 2–5.1: timeout no registo administrativo de pagamento; isolado, Fase 4 13/13.
- **Gravidade:** média.
- **Tipo:** lacuna de cobertura / instabilidade.
- **Bloqueia o commit:** não, com a ressalva de que a primeira suite completa desta auditoria falhou.

### F6-A04 — Histórico da assinatura cancelada some depois da reentrada

- **Estado:** Mantém-se.
- **Ficheiro:** `PaymentService.getBillingForCompany` linhas 40–42.
- **Evidência:** com assinatura vigente, `cancelled` fica `null`. As correcções 6.1 não alteraram este método.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura / requisito parcial.
- **Bloqueia o commit:** não.

### F6-A05 — Cobertura HTTP incompleta de roles, reentrada cruzada e cancelamento público

- **Estado:** Mantém-se.
- **Ficheiro:** testes da Fase 6; rotas e `CompanyAccessPolicy`.
- **Evidência:** o código continua coerente; os testes novos cobrem concorrência, não MANAGER/EMPLOYEE, reentrada de outro tenant, nem token público.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Bloqueia o commit:** não.

### F6-A06 — Interface sem prova de confirmação, reentrada e decisão

- **Estado:** Mantém-se.
- **Ficheiro:** `CompanyPage.test.tsx`, `PlatformHomePage.test.tsx`.
- **Evidência:** o cliente não foi alterado nas correcções 6.1. A decisão incompatível passou a 409; a UI usa `runAction`, mas isso não foi exercitado nesta auditoria.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Bloqueia o commit:** não.

### F6-A07 — Efectivação fora da transacção do pedido pode gravar estado sem auditoria

- **Estado:** Mantém-se.
- **Ficheiro:** `SubscriptionService.evaluateAndPersistStatus` linhas 183–218.
- **Evidência:** o submit agora chama este método com sessão quando há transacção. Sem sessão, o scheduler e o billing continuam a persistir e auditar sem transacção multi-documento.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade da auditoria.
- **Bloqueia o commit:** não.

### F6-A08 — Decisão repetida de reentrada devolve o estado já decidido

- **Estado:** Resolvido.
- **Ficheiro:** `ReentryService.resolvePersistedDecision` e `reconcileConcurrentDecision`.
- **Evidência:** decisão incompatível lança 409. O teste concorrente de aprovação e rejeição confirma 409 e estado inalterado.
- **Gravidade:** baixa, agora mitigada.
- **Tipo:** o risco original de integridade da decisão.
- **Bloqueia o commit:** não.

### F6-A09 — `confirmedAt` da confirmação é reutilizado no retry

- **Estado:** Mantém-se.
- **Ficheiro:** `PaymentService.confirm` linha 195.
- **Evidência:** `confirmedAt` continua a ser calculado fora do callback. As correcções 6.1 não alteraram `confirm`.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade na fronteira de `cancelEffectiveAt`.
- **Bloqueia o commit:** não.

### F6-A10 — Limite da excepção financeira lido fora da transacção

- **Estado:** Mantém-se.
- **Ficheiro:** `FinancialExceptionService.ts` linhas 80–87.
- **Evidência:** `cancelEffectiveAt` continua a ser lido antes do grant. A política continua a não deixar a excepção remover `SUBSCRIPTION_CANCELLED`.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade herdado.
- **Bloqueia o commit:** não.

### F6-A11 — Dívidas herdadas

- **Estado:** Mantém-se.
- **Evidência:** `PLATFORM_PAYMENT_CONFIRMED` continua depois do commit. `DELETE /api/companies/:id` continua sem middleware operacional. O lease de 55 s do scheduler permanece. CDB-01 voltou a falhar na primeira suite completa.
- **Gravidade:** baixa a média, herdada.
- **Tipo:** dívida técnica.
- **Bloqueia o commit:** não.

---

## 9. Novos achados

### F6.1-T01 — Ordens inversas das corridas não observadas

- **Descrição:** nas três execuções isoladas, a aprovação venceu a rejeição e a submissão venceu o cancelamento. Os testes aceitam a ordem inversa, mas esta auditoria não a observou.
- **Ficheiro:** `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`.
- **Evidência:** HTTP `approve=200 reject=409` e `submit=201 cancel=200` nas três repetições.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Fase de origem:** 6.1.
- **Acção recomendada:** repetir as corridas até observar as duas ordens, ou forçar a ordem em teste sem enfraquecer as asserções.
- **Bloqueia o commit:** não. O código serializa no documento da empresa e o teste exige coerência do estado persistido nas duas ordens.

### F6.1-T02 — Rejeição repetida sem teste HTTP

- **Descrição:** o código devolve o pedido rejeitado se a mesma rejeição for repetida; não há teste HTTP desse replay.
- **Ficheiro:** `ReentryService.resolvePersistedDecision`; teste `rejeita a reentrada com motivo e não cria assinatura`.
- **Evidência:** leitura do código. O teste rejeita uma vez.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Fase de origem:** 6.1.
- **Acção recomendada:** acrescentar o replay da rejeição.
- **Bloqueia o commit:** não.

### F6.1-C01 — Recuperação de `11000` no submit reconstrói o fingerprint com a assinatura do pagamento encontrado

- **Descrição:** se `Payment.create` falhar com `11000`, o serviço procura o pagamento pela chave e reconstrói o fingerprint com `raced.subscriptionId`. A comparação deixa de usar a assinatura lida nesta tentativa.
- **Ficheiro:** `PaymentService.submit` linhas 654–668.
- **Evidência:** leitura do código. O caminho normal, dentro da transacção, compara o fingerprint com a assinatura actual e recusa chave reutilizada noutra assinatura.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade residual no caminho de corrida.
- **Fase de origem:** 6.1, sobre a recuperação de `11000` da Fase 4.
- **Acção recomendada:** na recuperação, comparar o fingerprint com a assinatura vigente desta tentativa.
- **Bloqueia o commit:** não. O índice único e o caminho transaccional cobrem o caso sequencial; não se observou pagamento indevido nos testes.

### F6.1-C02 — Reconciliação da reentrada aceita qualquer HTTP 409 se o estado persistido coincidir com a acção

- **Descrição:** `reconcileConcurrentDecision` trata qualquer `AppError` 409, não só o conflito de decisão. Se o pedido já estiver no estado pedido, devolve sucesso mesmo que o erro original tenha sido outro 409, por exemplo preço indisponível.
- **Ficheiro:** `ReentryService.reconcileConcurrentDecision` linhas 371–410.
- **Evidência:** leitura do código. Se o pedido continuar pendente, o 409 original é relançado.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade da resposta HTTP.
- **Fase de origem:** 6.1.
- **Acção recomendada:** reconciliar só conflitos de decisão ou `11000`, não todos os 409.
- **Bloqueia o commit:** não. Não converte um pedido pendente em sucesso e não troca aprovação por rejeição.

---

## 10. Riscos residuais

- A primeira suite completa desta auditoria falhou; a segunda passou.
- As corridas observadas tiveram sempre o mesmo vencedor.
- F6-A04 a F6-A07 e F6-A09 a F6-A11 continuam válidos.
- Um pagamento pode ser submetido se a submissão serializar antes do cancelamento; a confirmação posterior deve recusar se o contrato já estiver cancelado.
- `PAYMENT_SUBMITTED` continua depois do commit, como na Fase 4.
- A interface não foi vista em browser autenticado.
- Não há prova injectada de retry 112 apenas no submit; o retry está no helper comum e na corrida Mongo.

---

## 11. Classificação final

**B — VALIDADA COM RESSALVAS.**

As correcções F6-A01 e F6-A02 estão no código, foram lidas directamente e foram exercitadas com testes Mongo que consultam o estado persistido. Não é A: a primeira suite completa falhou, as ordens inversas das corridas não foram observadas, e restam lacunas e dívidas já conhecidas. Não é C: não se demonstrou segunda assinatura vigente, decisão incompatível aplicada, pagamento duplicado, nem período pago além de `cancelEffectiveAt`.

---

## 12. Recomendação de commit ou necessidade de correcções

**Apta para commit com ressalvas documentadas.**

As correcções pedidas podem seguir para decisão de commit somente com estas ressalvas aceites. Esta auditoria não autoriza o commit, a integração em `develop` nem a Fase 7.

Não houve commit, push, merge nem alteração de `develop`. Aguardar autorização explícita.

Estado Git no fim da auditoria, antes de criar este ficheiro: a mesma working tree da secção 1, HEAD `a615ab58a650c7bd7033f31c4fbd55f280701f0f`, `develop` inalterada. O único ficheiro novo desta tarefa é este relatório.
