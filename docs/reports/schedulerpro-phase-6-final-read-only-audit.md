# Auditoria final independente da Fase 6 — Cancelamento comercial e reentrada

**Data:** 29/12/2026  
**Tipo:** Auditoria técnica independente, completa e exclusivamente read-only.  
**Branch:** `feature/platform-phase-6-cancellation-reentry`  
**HEAD:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, stash, reset, clean, rebase ou checkout. `develop` não foi alterada.  
**Correcções:** nenhuma. Código, testes e documentação pré-existente não foram alterados.

Os relatórios `docs/reports/schedulerpro-phase-6-implementation-report.md` e `docs/reports/schedulerpro-phase-6-read-only-audit.md` foram lidos como contexto. Não foram tratados como prova.

A Fase 7 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

**Recomendação:** **APTA PARA COMMIT COM RESSALVAS DOCUMENTADAS.**

A classificação A não se aplica: a suite completa do servidor falhou nas duas execuções desta auditoria; a aprovação concorrente de reentrada falhou uma vez na suite completa; `PaymentService.submit` não serializa no documento da empresa; e há lacunas de cobertura e de interface. A classificação C também não se aplica: a leitura directa do código e os testes Mongo isolados demonstram cancelamento pelo OWNER, bloqueio no instante `cancelEffectiveAt`, ausência de novo trial e de Founder na reentrada, e uma só assinatura vigente depois da reentrada. Não se observou bypass de período pago para além do cancelamento.

O fluxo autenticado da interface não foi verificado no browser: a API em `http://localhost:3000` e o frontend em `http://localhost:5173` não estavam em execução. Não se usou a base de produção.

---

## 1. Identificação Git

Checkpoint no início da auditoria:

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `feature/platform-phase-6-cancellation-reentry` |
| HEAD completo | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Último commit | `a615ab5 Implementa política de acesso e suspensões comerciais da plataforma.` |
| Staged | nenhum |
| Unstaged | alterações da Fase 6 ainda por commit |
| `develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `origin/develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `develop` vs `origin/develop` | `0 0` |
| Commit base `a615ab58a650c7bd7033f31c4fbd55f280701f0f` | presente; é o próprio HEAD |
| Diferença de commits entre a branch e `develop` | nenhuma; a implementação está só na working tree |

A branch de implementação é a esperada. O HEAD coincide com o relatório de implementação. A diferença em relação a `develop` é a working tree, não um commit novo.

Ficheiros unstaged no início:

- `client/src/api/endpoints/company.api.ts`
- `client/src/api/endpoints/platform.api.ts`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/types/company.ts`
- `docs/reports/schedulerpro-platform-administration-commercial-design.md`
- `server/src/constants/http-messages.ts`
- `server/src/constants/permissions.ts`
- `server/src/constants/rbac.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/platform/models/Subscription.model.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/services/CompanyAccessPolicy.ts`
- `server/src/modules/platform/services/PaymentService.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/tests/unit/platform/CompanyAccessPolicy.test.ts`
- `server/tests/unit/platform/commercial-permissions.test.ts`

Untracked no início:

- `docs/reports/schedulerpro-phase-6-git-divergence-report.md`
- `docs/reports/schedulerpro-phase-6-implementation-report.md`
- `docs/reports/schedulerpro-phase-6-read-only-audit.md`
- `server/src/modules/companies/controllers/CompanyCommercialLifecycleController.ts`
- `server/src/modules/platform/controllers/PlatformReentryController.ts`
- `server/src/modules/platform/models/ReentryRequest.model.ts`
- `server/src/modules/platform/services/ReentryService.ts`
- `server/src/modules/platform/services/SubscriptionCancellationService.ts`
- `server/src/modules/platform/services/cancellation-date.ts`
- `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`
- `server/tests/unit/platform/cancellation-date.test.ts`

O relatório de implementação lista os ficheiros da Fase 6. Não lista o relatório de divergência Git, que permanece untracked e histórico. Esta auditoria acrescenta apenas este ficheiro.

---

## 2. Resumo executivo

O cancelamento comercial e a reentrada existem no código, não só na documentação. O OWNER pede o cancelamento; ADMIN recebe 403; outro tenant recebe 404. A data efectiva sai dos pagamentos confirmados. Sem período pago vigente, o cancelamento é imediato e o acesso fecha sem scheduler. Com período pago vigente, o acesso mantém-se até `cancelEffectiveAt` e fecha nesse instante. A reentrada cria uma assinatura `past_due` nova, standard, sem trial e sem Founder. A assinatura cancelada permanece.

A confirmação de pagamento e o cancelamento tocam o documento da empresa na mesma transacção. A submissão de pagamento não o faz. A suite completa do servidor não passou nesta auditoria. Os testes Mongo da Fase 6 passaram isolados, incluindo quatro repetições depois da falha concorrente na suite completa.

---

## 3. Cancelamento comercial

Ficheiros lidos: `SubscriptionCancellationService.ts`, `cancellation-date.ts`, `Subscription.model.ts`, `Payment.model.ts`, `PaymentService.ts`, `SubscriptionService.ts`, `CompanyAccessPolicy.ts`, `CompanyCommercialLifecycleController.ts`, rotas, `PlatformAuditService.ts`, `SubscriptionStatusScheduler.ts`, testes unitários e Mongo.

| Verificação | Resultado | Tipo |
|-------------|-----------|------|
| Só o OWNER pede cancelamento | `COMPANY_SUBSCRIPTION_CANCEL` só no OWNER; o serviço também recusa outro role com 403 | comportamento seguro demonstrado |
| Outro tenant recebe 404 | comparação `companyId !== tenantCompanyId` | comportamento seguro demonstrado |
| ADMIN recebe 403 | teste HTTP Mongo | comportamento seguro demonstrado |
| MANAGER e EMPLOYEE recebem 403 | RBAC não lhes dá a permissão; não há teste HTTP | lacuna de cobertura |
| Pedido idempotente | segundo POST devolve a mesma `cancelEffectiveAt` | comportamento seguro demonstrado |
| Só pagamentos confirmados entram no cálculo | `Payment.find` filtra `CONFIRMED` | comportamento seguro demonstrado |
| Pagamento submetido não prolonga | submetido não entra no cálculo; cancelamento de trial com submetido ficou imediato | comportamento seguro demonstrado |
| Períodos em falta, invertidos, sobrepostos ou diferentes de `currentPeriodEnd` | `resolveCancellationEffectiveAt` devolve `ok: false`; o serviço recusa com 409 | comportamento seguro no código; sobreposição só no código, não no teste unitário |
| Renovação antecipada | o unitário usa dois períodos pagos e `cancelEffectiveAt` no fim do último | comportamento seguro demonstrado no unitário; o Mongo só cobre um período pago |
| Cancelamento imediato sem scheduler | trial sem pagamento fica `cancelled` e o acesso operacional fecha | comportamento seguro demonstrado |
| Cancelamento agendado mantém acesso | depois do pagamento confirmado, o acesso operacional continua permitido | comportamento seguro demonstrado |
| Acesso fecha exactamente em `cancelEffectiveAt` | política unitária e Mongo com `evaluatedAt` | comportamento seguro demonstrado; não há HTTP com o relógio real nesse instante |
| Efectivação idempotente | `evaluateAndPersistStatus` devolve se já está `cancelled`; o pedido imediato audita `EFFECTIVE` uma vez | comportamento seguro no código |
| Assinatura antiga preservada | o documento permanece; a reentrada cria outro | comportamento seguro demonstrado |
| `User.isActive` inalterado | teste Mongo do OWNER | comportamento seguro demonstrado |
| Auditoria na mesma transacção do pedido | `PlatformAuditService.record(..., session)` | comportamento seguro no código; o teste confirma os dois eventos, não o rollback |

O cálculo não depende só de `currentPeriodEnd`. A data sai do maior `periodEnd` dos pagamentos confirmados. `currentPeriodEnd` é usado como controlo de consistência: se faltar ou divergir, o pedido é recusado. Pagamento sem `periodStart` ou `periodEnd` também é recusado. Isto é consistente com a regra comercial aprovada.

O scheduler pode persistir `cancelled` via `evaluateAllCurrent`. A política fecha o acesso pela data mesmo que o estado ainda não tenha sido persistido.

A efectivação feita pelo scheduler ou por `GET /billing` escreve o estado e a auditoria sem a transacção do pedido. Se a auditoria falhar depois da escrita do estado, o estado pode ficar `cancelled` sem o evento. O pedido do OWNER audita dentro da transacção.

---

## 4. Concorrência pagamento/cancelamento

`PaymentService.confirm`, `SubscriptionCancellationService.request` e `ReentryService` tocam o documento da empresa com `touchAccessSerialization` dentro de `withCompanyLifecycleTransaction`. As leituras seguintes usam a sessão. O retry de conflito 112 ou `TransientTransactionError` repete a operação inteira, até 4 tentativas. `AppError` e 11000 não são repetidos.

`PaymentService.submit` **não** abre essa transacção e **não** toca o documento da empresa. Lê a assinatura vigente, recusa se `cancelEffectiveAt` já estiver preenchido, e cria o pagamento. Um cancelamento concorrente pode gravar `cancelEffectiveAt` depois dessa leitura e antes do `Payment.create`. O pagamento submetido pode nascer depois do pedido de cancelamento. A confirmação posterior relê a assinatura na transacção e recusa se o estado for `cancelled`, se `cancelEffectiveAt` já tiver passado, ou se o período calculado ultrapassar `cancelEffectiveAt`. O período pago não deve avançar para além do cancelamento. A submissão em si pode, ainda assim, aceitar um pagamento que a regra manda recusar.

Classificação desta corrida: **risco de integridade** na submissão; **comportamento seguro demonstrado** na confirmação sequencial. Não se observou período pago para além de `cancelEffectiveAt` nos testes Mongo.

Outros pontos:

1. Confirmação e cancelamento concorrentes tocam o mesmo documento Company. Os testes cobrem confirmação antes do cancelamento, cancelamento antes da confirmação, e as duas operações em paralelo. O estado final do teste paralelo exige pagamento confirmado com `cancelEffectiveAt` igual ao fim do período, ou pagamento ainda `submitted` e assinatura `cancelled` sem período.
2. O retry da confirmação relê pagamento e assinatura dentro da nova tentativa. `confirmedAt` é calculado **fora** do callback da transacção e reutilizado se houver retry. Perto do instante `cancelEffectiveAt`, o retry pode usar um instante anterior ao conflito. Risco residual de fronteira temporal.
3. A idempotência da Fase 4 mantém-se: confirmação repetida de pagamento já `confirmed` devolve o existente sem reabrir o cálculo.
4. A confirmação não lê nem altera `AdminSuspension`.
5. A excepção financeira continua limitada por `cancelEffectiveAt`, mas essa leitura ocorre **fora** da transacção de grant, como na Fase 5. Um cancelamento concorrente pode gravar a data depois dessa leitura. A política não deixa a excepção remover `SUBSCRIPTION_CANCELLED`.
6. Na suite completa, o teste de aprovação concorrente de reentrada falhou porque nem todas as respostas foram 200. A contagem de assinaturas vigentes não chegou a ser avaliada nessa falha. Isolado, o mesmo ficheiro passou quatro vezes. A aprovação não trata 11000; um conflito de índice único de assinatura vigente pode sair como 500.

Não se aceitou `touchCompany` como prova isolada. A ordem observada na confirmação é: tocar Company, reler Subscription, recusar cancelamento, calcular período, recusar período além de `cancelEffectiveAt`, gravar pagamento e assinatura.

---

## 5. CompanyAccessPolicy

`findForAccess` devolve a assinatura vigente; se não houver, a última cancelada. Empresa sem qualquer assinatura continua `LEGACY_COMMERCIAL_DATA_MISSING`. Empresa cancelada deixa de cair nesse motivo.

| Caso | Resultado |
|------|-----------|
| Assinatura activa ou trial aberto | bloqueio comercial só se não houver cancelamento efectivo |
| `cancelEffectiveAt` no futuro | acesso mantido se não houver outro bloqueio; Mongo e unitário |
| `cancelEffectiveAt` igual ao instante | `SUBSCRIPTION_CANCELLED`; unitário e Mongo com `evaluatedAt` |
| `cancelEffectiveAt` no passado | bloqueio |
| `status = cancelled` | `SUBSCRIPTION_CANCELLED`, não legado |
| Sem Subscription histórica | legado, se também faltarem dados comerciais |
| Cancelada + vigente após reentrada | `findForAccess` devolve a vigente; a política avalia essa assinatura |
| OWNER | `OWNER_ADMIN_READ` continua permitido salvo empresa inexistente ou e-mail não verificado |
| Staff | `AUTHENTICATE` exige ausência de motivos; cancelamento bloqueia |
| `PUBLIC_CANCEL_EXISTING` | permitido salvo `COMPANY_NOT_FOUND`; Mongo da Fase 6 avalia a política, não o HTTP com token |
| `PUBLIC_BOOK` | bloqueado no instante efectivo no teste Mongo |
| `PUBLIC_RESCHEDULE` | o código usa todos os motivos; não há teste Fase 6 específico |
| Excepção financeira | não remove `SUBSCRIPTION_CANCELLED`; o teste concede ou recusa a excepção e volta a avaliar no instante efectivo |
| Suspensão administrativa | independente; permanece depois da reentrada aprovada |

A política não persiste a efectivação. A leitura da data basta para fechar o acesso.

---

## 6. TrialStartService

A guarda actual bloqueia se existir assinatura `cancelled` ou se a vigente tiver `founderEligible === false`. Não bloqueia uma assinatura vigente incompleta do primeiro registo, sem histórico cancelado. A regressão da Fase 2 passou nesta auditoria:  a recuperação da assinatura incompleta voltou a iniciar o trial.

| Caso | Resultado |
|------|-----------|
| Primeiro trial | Fase 2 e Fase 6: uma assinatura `trialing` |
| E-mail repetido após cancelamento | teste Fase 6: continua uma só assinatura cancelada |
| Aprovação repetida após cancelamento | o mesmo teste chama `approve` outra vez |
| Assinatura inicial incompleta | Fase 2 passou na regressão desta auditoria |
| Assinatura activa com `trialStartedAt` | devolve o trial existente |
| Assinatura cancelada | guarda por histórico `cancelled` |
| Reentrada | assinatura nova sem `trialStartedAt`, `founderEligible` falso, e histórico cancelado; `evaluateAndStart` não cria `trialing` |
| Chamada directa, verify-email e approve | cobertos no teste Fase 6 depois do cancelamento |

A guarda usa um critério persistente: existência de assinatura cancelada, ou `founderEligible` falso na vigente. Documentos antigos sem `founderEligible` não são tratados como inelegíveis por esse campo; `undefined === false` é falso. O primeiro contrato antigo continua elegível para o trial incompleto. Depois de um cancelamento real, o histórico `cancelled` basta, mesmo sem o campo.

`TrialStartService` não toca o documento da empresa. Não corre na mesma serialização do cancelamento. No fluxo normal, a assinatura vigente já tem `trialStartedAt` antes de um cancelamento possível, e a chamada repetida devolve o trial existente.

A reentrada não chama `TrialStartService`.

---

## 7. FounderPricingService

`isFounderIneligible` devolve verdadeiro se existir assinatura cancelada ou se a assinatura actual tiver `founderEligible === false`. A confirmação do primeiro pagamento usa essa função com sessão. `hadPreviousPaidContract` permanece no serviço, mas já não é chamado por `PaymentService`.

A reentrada grava `founder: false` e `founderEligible: false`. O teste Mongo de reentrada após trial cancelado, com vagas Founder disponíveis, confirmou o primeiro pagamento a 79,99 EUR, `founder` falso e `usedSlots` 0.

O cancelamento não decrementa `FounderCounter`. Não há caminho de escrita que reponha `founderEligible` para verdadeiro. A confirmação do primeiro pagamento pode gravar `founder` conforme a elegibilidade; na reentrada a elegibilidade é falsa e há histórico cancelado.

Documentos antigos sem `founderEligible` continuam elegíveis no primeiro contrato se não houver assinatura cancelada. Isso preserva a Fase 4. Uma reentrada criada por este código grava o campo a falso.

A concorrência de confirmação Founder da Fase 4 continua coberta pelos testes dessa fase, que passaram na regressão conjunta desta auditoria.

---

## 8. Reentrada

| Verificação | Resultado |
|-------------|-----------|
| Só OWNER pede | permissão `COMPANY_REENTRY_REQUEST` e verificação de role |
| Só administrador com `PLATFORM_REENTRY_REVIEW` decide | rotas de plataforma |
| ADMIN, MANAGER, EMPLOYEE | sem as permissões de tenant; HTTP de reentrada por staff não testado |
| Outro tenant | 404 no serviço; HTTP de reentrada cruzada não testado |
| Pedido idempotente | segundo POST devolve o mesmo id |
| Índice pendente | único parcial `{ companyId: 1 }` com `status: pending` |
| Duas aprovações concorrentes | isolado, uma só assinatura vigente; na suite completa, uma das respostas não foi 200 |
| Aprovação reavalia o estado na transacção | `assertReentryEligible` depois do touch |
| Mesmo `companyId` | a assinatura nova usa a empresa do pedido |
| Assinatura antiga | permanece `cancelled` |
| Preço standard vigente | `agreedAmount` 79,99 e `priceKind` standard no teste |
| Sem trial | `trialStartedAt` ausente |
| Sem Founder | `founder` falso após confirmação |
| Estado inicial | `past_due`, compatível com pagamento manual |
| Aprovação não activa a empresa | o código não altera `isActive` |
| Suspensão administrativa | teste Mongo: continua activa e a política inclui `ADMIN_SUSPENSION` |
| Excepção expirada | a reentrada não reabre excepções; não há teste específico |
| Pedidos operacionais pendentes | a reentrada não os lê nem os altera; não há teste Mongo |
| Rejeição | teste Mongo: estado `rejected`, sem assinatura nova |
| Registo público | a reentrada não cria empresa nem utilizador |

Se o pedido já não está pendente, `decide` devolve o estado actual. Uma rejeição depois de aprovação devolve o pedido aprovado com 200, sem o rejeitar. Não cria segunda assinatura. É um risco de decisão administrativa, não um bypass comercial.

A aprovação concorrente não trata 11000. O índice único de assinatura vigente impede duas vigentes. A resposta HTTP da perdedora pode não ser 200.

---

## 9. Histórico comercial

`GET /billing` exige o mesmo tenant. Depois do cancelamento, o teste Mongo devolve 200, `subscription.status = cancelled`, `cancelledSubscription` preenchida e `currentSubscription` nula. Os pagamentos da empresa continuam a ser listados.

Depois da reentrada, `getBillingForCompany` só procura a cancelada se não houver vigente:

```40:42:server/src/modules/platform/services/PaymentService.ts
    const cancelled = current
      ? null
      : await SubscriptionService.findLatestCancelled(input.companyId);
```

A assinatura vigente nova aparece. A cancelada deixa de vir em `cancelledSubscription`. Os pagamentos antigos continuam na lista da empresa, porque a listagem é por `companyId`. A consulta não altera assinaturas. Empresa sem histórico comercial continua a receber `COMMERCIAL_DATA_MISSING` 409, não 500. Outro tenant recebe 404 no billing.

A UI mostra a assinatura devolvida em `subscription` e o histórico de pagamentos. Não mostra em separado a assinatura cancelada depois da reentrada.

---

## 10. Transacções e auditoria

| Evento | Mesma transacção | Sessão | Duplicação | Operação sem evento |
|--------|------------------|--------|------------|---------------------|
| `PLATFORM_SUBSCRIPTION_CANCEL_REQUESTED` | sim, no pedido do OWNER | sim | pedido idempotente não volta a auditar | falha da auditoria aborta a transacção |
| `PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE` | sim no cancelamento imediato; na efectivação posterior, só se houver sessão | sim quando a efectivação corre com sessão | se o estado já é `cancelled`, não volta a auditar | no scheduler ou no billing sem transacção multi-documento, o estado pode gravar-se e a auditoria falhar a seguir |
| `PLATFORM_REENTRY_REQUESTED` | sim | sim | pedido pendente existente não volta a auditar | falha da auditoria aborta |
| `PLATFORM_REENTRY_APPROVED` | sim | sim | pedido já decidido não volta a criar assinatura nem evento | falha da auditoria aborta |
| `PLATFORM_REENTRY_REJECTED` | sim | sim | igual | falha da auditoria aborta |

Não há teste que injecte falha a meio da transacção para provar o rollback conjunto.

`PLATFORM_PAYMENT_CONFIRMED` continua depois do commit, com `safeAudit` a engolir a falha. Isto é dívida herdada da Fase 4. Não se confunde com os eventos novos da Fase 6, que no pedido, na aprovação e na rejeição são gravados com a sessão.

O retry da transacção aborta a tentativa falhada. Um evento escrito numa tentativa abortada não deve persistir. Não há prova injectada disso nesta auditoria.

---

## 11. Interface

`CompanyPage` mostra a data de cancelamento efectivo, o botão de cancelamento comercial com texto que o distingue da desactivação operacional, confirmação em modal, pedido de reentrada com confirmação, e o estado do último pedido. O formulário de pagamento desaparece se já existir `cancelEffectiveAt` ou se o estado for `cancelled`. O carregamento comercial trata erro; o retry da autorização permanece no fluxo da Fase 5.

`PlatformHomePage` lista reentradas pendentes, permite aprovar e rejeitar com motivo, e mostra a data de cancelamento na tabela de assinaturas. `runAction` recarrega o painel depois da decisão.

Os testes de página só confirmam o botão de cancelamento e o texto de distinção. Não abrem o modal, não pedem reentrada, não aprovam nem rejeitam. Não há validação visual em browser com sessão autenticada.

`listReentry` corre no mesmo `try` do billing. Se essa consulta falhar, o billing também é limpo.

---

## 12. Testes e regressão

`MONGO_URI` foi exportado para `mongodb://127.0.0.1:27017/schedulerpro_vitest_env_placeholder`. Os testes Mongo usam `MongoMemoryReplSet`. Os unitários da política usam mocks. Não se aumentaram timeouts. Não se usou `.only` nem `.skip`.

| Comando | Exit | Resultado | Duração |
|---------|------|-----------|---------|
| `server`: `npx tsc --noEmit` | 0 | passou | ~43 s |
| `client`: `npx tsc -b --noEmit` | 0 | passou | ~42 s |
| `server`: unitários `cancellation-date`, `CompanyAccessPolicy`, `commercial-permissions` | 0 | 3 ficheiros, 17 testes | 2,68 s |
| `client`: `CompanyPage` + `PlatformHomePage` | 0 | 2 ficheiros, 53 testes | 34,69 s |
| `server`: Mongo Fase 6, primeira execução desta auditoria | 0 | 10 testes | 46,39 s |
| `server`: regressão Mongo Fases 2, 3, 4, 5 e 5.1 | 0 | 6 ficheiros, 94 testes | 129,48 s |
| `server`: `npm test` primeira execução | 1 | 145 ficheiros, 1744 passaram, 1 falhou | 378,23 s |
| `client`: `npm test` primeira execução | 1 | 151 ficheiros, 1726 passaram, 2 falharam | 476,40 s |
| `server`: Mongo Fase 5 isolado | 0 | 12 testes | 57,96 s |
| `client`: `RegisterPage` + `CompanyPage` em paralelo com o Mongo da Fase 5 | 1 | 4 timeouts de 5000 ms | 58,09 s |
| `client`: `RegisterPage` isolado, primeira repetição | 1 | 3 timeouts | 58,03 s |
| `client`: `CompanyPage` isolado | 0 | 41 testes | 23,48 s |
| `client`: `RegisterPage` isolado, segunda repetição | 0 | 12 testes | 20,24 s |
| `server`: `npm test` segunda execução | 1 | 145 ficheiros, 1743 passaram, 2 falharam | 390,29 s |
| `client`: `npm test` segunda execução | 0 | 151 ficheiros, 1728 testes | 458,11 s |
| `server`: Mongo Fase 6 depois da falha da suite | 0 | 10 testes | 36,69 s |
| `server`: Mongo Fase 6, mais três repetições | 0 | 10/10 em cada | 36,50 s; 35,40 s; 36,80 s |
| `client`: `npm run build` | 0 | `tsc -b` e Vite, built in 6,21 s | ~28 s |

Falhas registadas, sem as esconder:

1. Suite completa do servidor, primeira execução: `phase-5-access-policy.mongo.test.ts` > `regulariza pagamento durante a tolerância e depois da suspensão` — `Test timed out in 5000ms`. Isolado, o ficheiro passou 12/12.
2. Suite completa do cliente, primeira execução: `RegisterPage` > `validates password minimum length` e `CompanyPage` > `updates the company and shows success feedback` — timeouts de 5000 ms. Isolados depois, ambos passaram. A primeira repetição isolada de `RegisterPage` ainda teve timeouts.
3. Suite completa do servidor, segunda execução: `company-delete-booking-concurrency.mongo.test.ts` > `CDB-01 iter 4` — `Write conflict` não convertido em `AppError`. E `phase-6-cancellation-reentry.mongo.test.ts` > `não duplica cancelamento nem reentrada em pedidos concorrentes` — a asserção de que ambas as aprovações devolvem 200 falhou. O output não registou os códigos HTTP reais. Isolado, o ficheiro da Fase 6 passou nas quatro execuções seguintes.

O relatório de implementação declara suites completas com exit 0. Esta auditoria não reproduziu esse resultado na primeira nem na segunda suite completa do servidor.

Não houve teste skipped.

---

## 13. Compatibilidade com fases anteriores

A regressão Mongo conjunta das Fases 2, 3, 4, 5 e 5.1 passou 94/94 nesta auditoria. O primeiro trial, a recuperação da assinatura incompleta, os pagamentos manuais, a política de acesso e as correcções 5.1 mantiveram-se nesses ficheiros.

A confirmação de pagamento passou a tocar a empresa. Os testes da Fase 4 e da Fase 5 que confirmam pagamento passaram na regressão conjunta. Na suite completa, um teste da Fase 5 excedeu 5000 ms e, noutra execução, um teste de concorrência de eliminação de empresa recebeu write conflict.

`DELETE /api/companies/:id` continua sem middleware operacional. Dívida herdada, fora do cancelamento comercial.

O lease de 55 segundos do scheduler permanece. A autorização do cancelamento não depende desse lease.

---

## 14. Achados classificados

### F6-A01 — Aprovação concorrente de reentrada falhou na suite completa

- **Descrição:** duas aprovações simultâneas não devolveram ambas HTTP 200.
- **Ficheiro:** `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` linha 510; `ReentryService.decide`.
- **Evidência:** suite completa do servidor, segunda execução, exit 1. Isolado, 10/10 em quatro execuções. O código da aprovação não trata 11000. O índice único de assinatura vigente impede duas vigentes.
- **Gravidade:** média.
- **Tipo:** risco de integridade na resposta HTTP; lacuna de prova do estado persistido nessa falha.
- **Fase de origem:** 6.
- **Acção recomendada:** tratar conflito de aprovação de forma idempotente e fazer o teste registar os códigos e a contagem de assinaturas.
- **Bloqueia o commit:** não, se a ressalva for aceite. Não se demonstrou segunda assinatura vigente.

### F6-A02 — `PaymentService.submit` não serializa com o cancelamento

- **Descrição:** a submissão lê a assinatura e cria o pagamento sem tocar o documento da empresa.
- **Ficheiro:** `server/src/modules/platform/services/PaymentService.ts` linhas 503–563.
- **Evidência:** leitura do código. A confirmação posterior recusa período além de `cancelEffectiveAt`.
- **Gravidade:** média.
- **Tipo:** risco de integridade.
- **Fase de origem:** 6, sobre o submit da Fase 4.
- **Acção recomendada:** submeter dentro da mesma serialização da empresa, ou reler `cancelEffectiveAt` imediatamente antes de criar o pagamento.
- **Bloqueia o commit:** não. Não se observou período pago além do cancelamento.

### F6-A03 — Suites completas instáveis nesta auditoria

- **Descrição:** a suite do servidor falhou duas vezes; a do cliente falhou uma vez por timeout e passou na repetição.
- **Ficheiro:** suites completas; timeouts de 5000 ms; CDB-01; aprovação concorrente da Fase 6.
- **Evidência:** secção 12.
- **Gravidade:** média.
- **Tipo:** lacuna de cobertura / instabilidade.
- **Fase de origem:** herdada e Fase 6.
- **Acção recomendada:** repetir a suite completa em ambiente menos carregado e investigar a aprovação concorrente com os códigos HTTP.
- **Bloqueia o commit:** não, com a ressalva de que esta auditoria não obteve suite completa do servidor com exit 0.

### F6-A04 — Histórico da assinatura cancelada some depois da reentrada

- **Descrição:** com assinatura vigente nova, `cancelledSubscription` fica nulo.
- **Ficheiro:** `PaymentService.getBillingForCompany` linhas 40–42.
- **Evidência:** leitura do código. O teste de billing cobre só o estado cancelado, antes da reentrada.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura / requisito parcial.
- **Fase de origem:** 6.
- **Acção recomendada:** devolver também a última assinatura cancelada quando já existe contrato novo.
- **Bloqueia o commit:** não. Os pagamentos antigos continuam listados.

### F6-A05 — Cobertura HTTP incompleta de roles, reentrada cruzada e cancelamento público

- **Descrição:** MANAGER e EMPLOYEE não têm teste HTTP de cancelamento ou reentrada; outro tenant não tem teste HTTP de reentrada; `PUBLIC_CANCEL_EXISTING` e `PUBLIC_RESCHEDULE` após cancelamento comercial foram avaliados na política, não com token HTTP.
- **Ficheiro:** testes da Fase 6; `CompanyAccessPolicy.decide`.
- **Evidência:** o código das rotas e da política está coerente; falta prova HTTP.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Fase de origem:** 6.
- **Acção recomendada:** acrescentar esses casos HTTP.
- **Bloqueia o commit:** não.

### F6-A06 — Interface sem prova de confirmação, reentrada e decisão

- **Descrição:** os testes de página não exercitam o modal, o pedido de reentrada, nem aprovar/rejeitar.
- **Ficheiro:** `CompanyPage.test.tsx`, `PlatformHomePage.test.tsx`.
- **Evidência:** a única asserção nova da CompanyPage procura o botão e o texto de distinção.
- **Gravidade:** baixa.
- **Tipo:** lacuna de cobertura.
- **Fase de origem:** 6.
- **Acção recomendada:** testes de confirmação e de decisão; browser autenticado quando a API estiver disponível.
- **Bloqueia o commit:** não.

### F6-A07 — Efectivação fora da transacção do pedido pode gravar estado sem auditoria

- **Descrição:** scheduler e `GET /billing` podem persistir `cancelled` e só depois auditar, sem transacção multi-documento.
- **Ficheiro:** `SubscriptionService.evaluateAndPersistStatus` linhas 183–218.
- **Evidência:** leitura do código. O acesso não depende desta persistência.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade da auditoria.
- **Fase de origem:** 6.
- **Acção recomendada:** persistir a efectivação e o evento na mesma transacção.
- **Bloqueia o commit:** não.

### F6-A08 — Decisão repetida de reentrada devolve o estado já decidido

- **Descrição:** rejeitar um pedido já aprovado devolve o aprovado com 200.
- **Ficheiro:** `ReentryService.decide` linhas 208–214.
- **Evidência:** leitura do código.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade da decisão.
- **Fase de origem:** 6.
- **Acção recomendada:** recusar decisão incompatível com o estado já gravado.
- **Bloqueia o commit:** não.

### F6-A09 — `confirmedAt` da confirmação é reutilizado no retry

- **Descrição:** o instante de confirmação é calculado fora da transacção.
- **Ficheiro:** `PaymentService.confirm` linha 195.
- **Evidência:** leitura do código.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade na fronteira de `cancelEffectiveAt`.
- **Fase de origem:** 4, agora relevante para a Fase 6.
- **Acção recomendada:** calcular o instante dentro de cada tentativa.
- **Bloqueia o commit:** não.

### F6-A10 — Limite da excepção financeira lido fora da transacção

- **Descrição:** `cancelEffectiveAt` é lido antes do grant.
- **Ficheiro:** `FinancialExceptionService.ts` linhas 73–87.
- **Evidência:** leitura do código. A política não deixa a excepção remover o cancelamento.
- **Gravidade:** baixa.
- **Tipo:** risco de integridade herdado, agora alcançável porque a Fase 6 grava `cancelEffectiveAt`.
- **Fase de origem:** 5.
- **Acção recomendada:** reler a assinatura dentro da transacção do grant.
- **Bloqueia o commit:** não.

### F6-A11 — Dívidas herdadas

- `PLATFORM_PAYMENT_CONFIRMED` depois do commit.
- `DELETE /api/companies/:id` sem middleware operacional.
- Lease de 55 segundos do scheduler, F4-R01.
- **Bloqueiam o commit:** não.

---

## 15. Riscos residuais

- A suite completa do servidor não passou nesta auditoria.
- A aprovação concorrente pode falhar a resposta HTTP mesmo quando o índice impede duas assinaturas vigentes.
- Um pagamento pode ser submetido numa corrida com o cancelamento; a confirmação deve recusá-lo se prolongar o contrato.
- A efectivação persistida pode atrasar; o acesso fecha na data.
- Documentos antigos sem `founderEligible` continuam elegíveis no primeiro contrato.
- A interface não foi vista em browser autenticado.
- Não há prova de rollback injectado da auditoria da Fase 6.

---

## 16. Ficheiros implicados

Produção: serviços de cancelamento, reentrada, trial, pagamento, assinatura e política; modelos `Subscription` e `ReentryRequest`; rotas e permissões; `CompanyPage` e `PlatformHomePage`.

Testes: unitários da data, da política e das permissões; Mongo da Fase 6; regressão Mongo das fases anteriores; suites completas.

Documentação lida: relatório de implementação, auditoria inicial, desenho comercial. Esta auditoria não os alterou.

---

## 17. Critérios de aceitação

| Critério | Avaliação |
|----------|-----------|
| OWNER cancela; staff 403; outro tenant 404 | cumprido no código; ADMIN e outro tenant com prova HTTP; MANAGER/EMPLOYEE só no RBAC |
| Cancelamento imediato sem scheduler | cumprido e testado |
| Cancelamento agendado preserva acesso até à data | cumprido e testado |
| Bloqueio exactamente na data | cumprido na política com `evaluatedAt` |
| Pagamento não prolonga além do cancelamento | cumprido na confirmação; submit tem corrida residual |
| Integridade pagamento + cancelamento concorrente | testes Mongo isolados passaram; suite completa não foi limpa |
| Histórico do OWNER depois do cancelamento | cumprido |
| Sem apagar dados e sem alterar `User.isActive` | cumprido no teste de cancelamento |
| Pedido de reentrada do OWNER | cumprido |
| Admin aprova ou rejeita | cumprido |
| Mesmo `companyId`; assinatura nova; antiga preservada | cumprido |
| Sem trial e sem Founder | cumprido |
| Suspensão administrativa independente | cumprido |
| Política reconhece cancelamento | cumprido |
| Trial bloqueado com histórico comercial | cumprido; primeiro trial preservado |
| Auditoria transaccional dos eventos novos | cumprido no código do pedido e da decisão |
| Prova HTTP/Mongo | parcial; ver lacunas |
| Regressão das fases anteriores | Mongo conjunto 94/94; suites completas instáveis nesta auditoria |
| Relatório de implementação | existe; as suites desta auditoria divergem das que o relatório declara |

---

## 18. Classificação final

**B — VALIDADA COM RESSALVAS.**

O núcleo do cancelamento e da reentrada está implementado e foi observado no código e nos testes Mongo isolados. Não é A: a suite completa do servidor falhou nesta auditoria, a aprovação concorrente falhou uma vez, e permanecem riscos de serialização, cobertura e interface. Não é C: não se demonstrou bypass de trial, de Founder, de tenant, nem período pago para além do cancelamento.

---

## 19. Recomendação de commit ou necessidade de correcções

A Fase 6 pode seguir para commit **somente com as ressalvas desta auditoria aceites**. Não se recomenda classificar a suite completa do servidor como verde: nesta auditoria ela falhou duas vezes.

Correcções úteis antes da integração, sem serem tratadas aqui:

1. Tornar a aprovação concorrente idempotente na resposta HTTP e registar o estado persistido no teste.
2. Serializar `PaymentService.submit` com o cancelamento.
3. Devolver a assinatura cancelada no billing depois da reentrada.
4. Completar testes HTTP de roles, tenant e cancelamento público, e testes de interface da confirmação e da decisão.

Não houve commit, push, merge nem integração em `develop`. A Fase 7 não foi iniciada. Aguardar aprovação explícita.

Estado Git no fim da auditoria, antes de criar este ficheiro: a mesma working tree da secção 1, HEAD `a615ab58a650c7bd7033f31c4fbd55f280701f0f`, `develop` inalterada. O único ficheiro novo desta tarefa é este relatório.
