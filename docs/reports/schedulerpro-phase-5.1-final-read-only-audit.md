# Auditoria final independente da Fase 5.1 — Correcções pós-auditoria

**Data:** 29/12/2026  
**Tipo:** Auditoria técnica independente, completa e exclusivamente read-only.  
**Branch:** `feature/platform-phase-5-access-policy`  
**HEAD:** `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.  
**Correcções:** nenhuma. Código, testes e documentação pré-existente não foram alterados.

Os relatórios `docs/reports/schedulerpro-phase-5-final-read-only-audit.md`, `docs/reports/schedulerpro-phase-5.1-corrections-report.md` e `docs/reports/schedulerpro-phase-5-implementation-report.md` foram lidos como contexto. Não foram tratados como prova.

A Fase 6 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

**Recomendação:** **APTA PARA COMMIT COM RESSALVAS DOCUMENTADAS.**

A classificação A não se aplica: permanecem riscos herdados e lacunas de prova; a primeira execução conjunta dos testes Mongo da Fase 5 e 5.1 falhou por timeout de 5000 ms; o fluxo autenticado da interface não foi verificado no browser.

A classificação C também não se aplica: a leitura directa do código e os testes isolados com MongoDB real demonstram uma única excepção financeira aberta por empresa, mapeamento de 11000 para HTTP 409, neutralização de `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION` pela decisão aprovada, cancelamento público com token real durante bloqueio comercial, e reactivação operacional que não restaura staff enquanto a suspensão administrativa permanece activa.

---

## 1. Data

29/12/2026.

---

## 2. Branch e HEAD

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `feature/platform-phase-5-access-policy` |
| HEAD completo | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| Último commit | `c4c44f6 Implementa a gestão comercial e pagamentos manuais da plataforma.` |
| `develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `origin/develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |

O HEAD coincide com `develop` e `origin/develop`. Esse commit **não** representa a Fase 5 nem a Fase 5.1: a implementação está no working tree, sem commit.

---

## 3. Estado Git

Checkpoint no início da auditoria, reconfirmado antes de criar este relatório:

- Staged: nenhum.
- Commit da Fase 5 ou 5.1: inexistente.
- Working tree: alterações não commitadas da Fase 5 e da Fase 5.1, mais os três relatórios pré-existentes.
- Diferença `HEAD` versus working tree: 66 ficheiros modificados, 1266 inserções e 156 remoções, mais ficheiros novos listados abaixo.

Ficheiros modificados pré-existentes: cliente (`company.api.ts`, `platform.api.ts`, `CompanyPage.tsx`, `CompanyPage.test.tsx`, `PlatformHomePage.tsx`, `PlatformHomePage.test.tsx`, `types/company.ts`); servidor (constantes, middlewares, política, serviços de agendamento, convites, lembretes, expiração, rotas de plataforma e empresa, repositório e serviço de empresa); testes unitários e de integração listados em `git status`.

Ficheiros novos pré-existentes: modelos e serviços de suspensão e excepção, `PlatformAccessController.ts`, `assertCompanyAccess.ts`, helpers de teste, `phase-5-access-policy.mongo.test.ts`, `phase-5.1-corrections.mongo.test.ts`, testes unitários de duplicado, e os três relatórios da Fase 5 / 5.1.

Esta auditoria acrescenta apenas este ficheiro. O build Vite escreveu `client/dist`, ignorado por `client/.gitignore`.

---

## 4. Escopo

Inspecção directa de:

- Integridade concorrente de `FinancialException` (F5-C01).
- Decisão aprovada sobre `TRIAL_EXPIRED` (F5-D01).
- Duplicados de `AdminSuspension` (F5-C02).
- Serialização da reactivação operacional (F5-C03).
- Cancelamento público HTTP (F5-T01).
- Cobertura HTTP da `CompanyAccessPolicy` (F5-T02).
- Reactivação operacional com persistência real (F5-T03).
- Auditoria transaccional (F5-N03).
- Interface `CompanyPage` e `PlatformHomePage`.
- Riscos herdados: `PaymentService.confirm`, `DELETE /api/companies/:id`, lease F4-R01, isolamento multi-tenant.

Fora de âmbito: correcções, commit, Fase 6, base de produção, aumento de timeouts.

---

## 5. Metodologia

1. Confirmação de branch, HEAD, `develop`, `origin/develop` e working tree, sem alterar o estado Git.
2. Leitura dos três relatórios obrigatórios apenas como contexto.
3. Inspecção do código de produção, índices, transacções, rotas e testes.
4. Execução de typecheck, testes dirigidos, testes Mongo isolados, suites completas e build Vite.
5. Os testes Mongo usaram `MongoMemoryReplSet`. `GW3_TEST_MONGO_URI` estava indefinido. `tests/setup.ts` define um URI placeholder quando `MONGO_URI` não existe no ambiente; nesta sessão `MONGO_URI` estava indefinido no shell. A API em `localhost:3000` e o frontend em `localhost:5173` estavam em baixo. Não se arrancou a API contra a base de produção.
6. Timeouts não foram aumentados. Não se usou `.only` nem `.skip`.

---

## 6. Verificações por item F5

### F5-C01 — Integridade concorrente de FinancialException

Ficheiros: `FinancialException.model.ts`, `FinancialExceptionService.ts`.

Confirmado no código:

1. Campo `closedAt` com default `null`.
2. Índice único parcial `{ companyId: 1 }` com `partialFilterExpression: { closedAt: null }`.
3. Índice não único `{ companyId: 1, expiresAt: -1 }` para consulta.
4. `grant` é o único caminho de `FinancialException.create` em `server/src`.
5. Dentro da transacção: toque da empresa com `$currentDate: { updatedAt: true }`; leitura da linha aberta (`closedAt: null`); 409 se ainda válida; fecho da linha expirada com `closedAt = startsAt`; inserção da nova linha com `closedAt: null`; auditoria na mesma sessão.
6. `code === 11000` é mapeado para `FINANCIAL_EXCEPTION_EXISTS` e HTTP 409. `AppError` é relançado. Outros erros são relançados.
7. `findValid` continua a usar `startsAt <= now < expiresAt`. Não filtra `closedAt`. Como o fecho só ocorre quando `expiresAt <= startsAt` da nova concessão, uma linha fechada já não é válida no instante seguinte. Não existe API de encerramento manual.
8. Empresas diferentes têm índices independentes.

O teste `aceita só uma de duas concessões simultâneas e permite nova após expirar`:

- Usa `MongoMemoryReplSet` e `FinancialException.syncIndexes()`.
- Chama `FinancialExceptionService.grant` real, sem mock da operação principal.
- Executa `Promise.allSettled` de duas concessões, cinco rondas.
- Exige um fulfilled e um rejected com `statusCode: 409` e `FINANCIAL_EXCEPTION_EXISTS`.
- Confirma uma única excepção válida e uma única linha `closedAt: null`.
- Concede em paralelo por HTTP a duas empresas: a primeira já com excepção devolve 409; a segunda devolve 201; repetição na segunda devolve 409.
- Expira a linha aberta, concede de novo por HTTP (201) e confirma que o histórico tem mais do que uma linha.

A prova concorrente das cinco rondas está no serviço e na persistência, não no endpoint HTTP. O conflito de domínio 409 está verificado. O conflito HTTP 409 está verificado nos pedidos sequenciais e entre empresas.

A primeira execução conjunta Fase 5 + 5.1 falhou este teste por timeout de 5000 ms, ainda na preparação da empresa. A repetição isolada passou. Ver secção 9.

Não se encontrou caminho alternativo de criação que contorne o índice.

### F5-D01 — TRIAL_EXPIRED

Decisão aprovada: a excepção financeira neutraliza `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION`.

Confirmado no código de `CompanyAccessPolicy.evaluate`: se o bloco comercial é `TRIAL_EXPIRED` ou `FINANCIAL_SUSPENSION`, a razão só entra quando a excepção não é válida. `FinancialExceptionService.grant` não escreve `Subscription` nem `Payment`.

O relatório de implementação documenta a mesma regra.

Testes:

- Unitário mockado: neutraliza `TRIAL_EXPIRED` antes de `expiresAt`; no instante `expiresAt`, `findValid` devolve `null` e o bloqueio volta.
- Unitário mockado: neutraliza `FINANCIAL_SUSPENSION` de contrato pago antes de `expiresAt`. Não cobre o instante exacto nem o instante posterior nesse contrato.
- Mongo real: empresa após o trial; HTTP 201 na concessão; `evaluate` com `expiresAt - 1000` autorizado; no `expiresAt` bloqueado com `TRIAL_EXPIRED`; depois de `expiresAt` bloqueado.

A asserção Mongo de `trialEndsAt` compara duas leituras posteriores à concessão. Não prova, por si, que a concessão não alterou a data. O código de `grant` não altera essa data. `currentPeriodEnd` permanece `null` no cenário de trial.

Não se propõe alteração à decisão funcional: não se demonstrou inconsistência concreta entre o código e a decisão aprovada.

### F5-C02 — AdminSuspension

Ficheiro: `AdminSuspensionService.ts`, `AdminSuspension.model.ts`.

- Índice único parcial `{ companyId: 1 }` com `endedAt: null`.
- `suspend` toca a empresa, recusa se já existe linha `endedAt: null`, insere e audita na mesma sessão.
- `code === 11000` mapeia para `ADMIN_SUSPENSION_EXISTS` e HTTP 409.
- Outros erros são relançados. O teste unitário confirma que o código 50 não vira 409.
- Teste Mongo HTTP: segunda suspensão sequencial devolve 409; duas suspensões HTTP simultâneas devolvem 201 e 409; permanece uma linha `endedAt: null`.

A primeira execução conjunta falhou o teste sequencial/concorrente por timeout de 5000 ms. Os logs posteriores ao timeout mostram 201 seguido de 409. A repetição isolada passou.

### F5-C03 — Serialização da reactivação

Confirmado:

1. `CompanyService.applyOperationalReactivation` corre dentro da transacção de `OperationRequestService.decide`, recebe a sessão, activa a empresa se necessário, chama `CompanyRepository.touchAccessSerialization` e só então `hasIndependentBlock(id, session)`.
2. `touchAccessSerialization` faz `findOneAndUpdate` com `$currentDate: { updatedAt: true }` na sessão.
3. Suspensão, levantamento e concessão tocam o mesmo documento da empresa com o mesmo `$currentDate`, embora por `Company.updateOne` directo e não pelo método do repositório. A chave de serialização é o documento da empresa.
4. `CompanyAccessPolicy.evaluate`, `AdminSuspensionService.findActive`, `FinancialExceptionService.findValid` e `SubscriptionService.findCurrentByCompanyId` aceitam sessão.
5. O restauro só corre se `hasIndependentBlock` for falso. O restauro actualiza apenas `companyDeactivationSuspended: true`.
6. `withCompanyLifecycleTransaction` repete conflitos 112 e erros transitórios; `AppError` não é repetido. O rollback da transacção desfaz escritas da tentativa falhada, incluindo auditoria gravada com a sessão.
7. A reactivação não escreve `Subscription` nem `Payment`.

A transacção MongoDB não serializa, por si, uma mudança só temporal. A suspensão financeira deriva de datas. Não há escrita no instante em que `graceEndsAt` é atingido. A reactivação lê esse estado no instante `new Date()` dentro da sessão. Se o bloqueio financeiro nascer depois dessa leitura e antes do commit, o restauro de staff pode ocorrer com o bloqueio já vigente no instante seguinte. A política continua a recusar `TENANT_OPERATE` e a autenticação de staff nesse instante. O risco é de estado de `isActive` dos funcionários, não de um bypass demonstrado da autorização efectiva.

`PaymentService.confirm` lê a empresa e não a toca. Ver secção 11.

O teste unitário `CompanyService.lifecycle.test.ts` continua a simular `hasIndependentBlock`. A prova com persistência real está no teste Mongo da Fase 5.1.

### F5-T01 — Cancelamento público

Teste Mongo HTTP `cancela por HTTP com token real durante bloqueio comercial e recusa empresa eliminada`:

- Token gerado por `PublicAppointmentTokenProvider.generate()`, hash persistido, pedido `DELETE /api/public/appointments/:token` via `supertest` e `app` real.
- Empresa com período pago e tolerância já terminados.
- Cancelamento devolve 200; o agendamento fica `CANCELLED`.
- Token inválido devolve 404.
- Token inexistente gerado de novo devolve 404.
- Empresa com `deletedAt` preenchido: 404; o agendamento permanece `SCHEDULED`.

`AppointmentService.cancelPublicByToken` usa `PUBLIC_CANCEL_EXISTING`. A política só bloqueia essa operação com `COMPANY_NOT_FOUND`. `PUBLIC_BOOK` e `PUBLIC_RESCHEDULE` continuam sujeitos a todas as razões. O teste da Fase 5 avalia essas operações na política; não as exerce por HTTP no mesmo cenário.

O cancelamento público autorizado não abre marcação nem reagendamento no código da política.

### F5-T02 — Cobertura HTTP da CompanyAccessPolicy

O teste Mongo `bloqueia operação interna e staff, preserva OWNER e recusa convite e lembrete` usa rotas reais:

- `GET /api/dashboard/summary` do OWNER: 403.
- `GET /api/companies/:id/access` do OWNER: 200 e `operationalAllowed: false`.
- Login de staff: 403.
- Staff com cookies emitidos antes do bloqueio: 403 em `/access`.
- `POST /api/public/client-invites/accept`: 403; `usedAt` permanece `null`.
- `ReminderService.processDueReminders`: `sent === 0`; dispatcher não chamado; `reminder24hSentAt` vazio.

O teste de cancelamento cobre empresa eliminada no endpoint público.

`assert-company-access-mock.ts` continua nos testes unitários de autenticação, agendamentos, lembretes e middlewares, e nos testes de rotas com repositórios simulados (disponibilidade, convites, marcações públicas, dashboard, relatórios, isolamento multi-tenant). Esses mocks não substituem a política real nos testes Mongo da Fase 5 e 5.1.

Rotas importantes ainda sem prova HTTP Mongo de bloqueio comercial, nesta auditoria:

- `POST` de marcação pública e reagendamento público.
- Rotas operacionais de clientes, serviços, disponibilidade, utilizadores, relatórios e agendamentos internos, além do dashboard.
- `DELETE /api/companies/:id` durante bloqueio comercial.

A política e o middleware `requireOperationalCompany` estão aplicados nessas rotas operacionais. A ausência é de prova HTTP, não de ausência do gancho no código inspeccionado.

### F5-T03 — Reactivação operacional

O teste Mongo `reactiva só o bloqueio operacional e não restaura staff com bloqueio independente` usa HTTP real, serviços reais e repositórios reais:

- Desactivação operacional aprovada.
- Período pago e tolerância terminados.
- Suspensão administrativa HTTP.
- Excepção financeira HTTP.
- Pedido e aprovação de reactivação.
- Empresa `isActive: true`.
- Staff com `companyDeactivationSuspended` permanece inactivo e com a flag.
- Staff individualmente inactivo, sem a flag, permanece inactivo.
- Política recusa `TENANT_OPERATE` com `ADMIN_SUSPENSION`.
- `Subscription.status` e `currentPeriodEnd` inalterados; contagem de `Payment` e de `FinancialException` inalterada.

Limitação da prova: a excepção concedida neutraliza `FINANCIAL_SUSPENSION`. O bloqueio independente que impede o restauro, neste teste, é a suspensão administrativa. O teste não demonstra o restauro recusado só com bloqueio financeiro e sem excepção. O código de `hasIndependentBlock` inclui `FINANCIAL_SUSPENSION` e `TRIAL_EXPIRED`.

O teste unitário de lifecycle ainda usa o gancho simulado.

### F5-N03 — Auditoria transaccional

`PlatformAuditService.record(input, session?)` usa `PlatformAudit.create([doc], { session })` quando a sessão existe.

Dentro da transacção, com actor, motivo e timestamps:

- Suspender: `PLATFORM_COMPANY_SUSPENDED`.
- Levantar: `PLATFORM_COMPANY_REACTIVATED`.
- Conceder: `PLATFORM_FINANCIAL_EXCEPTION_GRANTED`.

O fecho de uma excepção expirada ocorre na mesma transacção da nova concessão. Não há evento de auditoria próprio para esse fecho. A expiração temporal não escreve linha.

Não há teste que force rollback e confirme a ausência da linha de auditoria. A garantia observada é a da sessão MongoDB: se a transacção abortar, a inserção de auditoria aborta com ela. Um retry de 112 reexecuta a operação numa transacção nova; a tentativa abortada não fica persistida.

O modelo de auditoria não expõe actualização nem eliminação no serviço. Continua append-only no código inspeccionado.

Fluxos que continuam a gravar auditoria depois do commit, ou em `safeAudit` que engole falhas:

- `PaymentService` (confirmação, rejeição, submissão).
- `OperationRequestService` (decisão de pedido operacional, incluindo a reactivação).
- `TrialExtensionService`.
- `PriceBookService`.
- `RegistrationReviewService`.
- `PlatformRegistrationController`.
- `PlatformInitialAdminService`.
- `PlatformAuthService`.
- `PlatformActivationService`.

### Interface

`CompanyPage`:

- `accessLoading` mostra «A consultar a autorização da empresa...».
- Sucesso mostra «Operação interna» e motivos traduzidos.
- Erro de `getAccess` limpa o estado e mostra `ErrorState` com nova tentativa.
- O teste confirma que o erro de comunicação não mostra «Operação interna».
- Não há teste do texto de carregamento.

`PlatformHomePage`:

- Após suspender, levantar ou conceder, o código chama `loadAccessPanel`, que recarrega autorização e históricos.
- Motivos traduzidos em `ACCESS_REASON_LABELS`.
- `runAction` mostra erro de comunicação.
- O teste cobre só o fluxo de suspender: motivo traduzido e histórico recarregado. Levantamento e concessão não têm teste equivalente.

Os testes de página passaram. O browser autenticado não foi validado: API e frontend locais não estavam em execução.

---

## 7. Ficheiros inspeccionados

Servidor:

- `server/src/modules/platform/models/FinancialException.model.ts`
- `server/src/modules/platform/models/AdminSuspension.model.ts`
- `server/src/modules/platform/models/PlatformAudit.model.ts`
- `server/src/modules/platform/services/FinancialExceptionService.ts`
- `server/src/modules/platform/services/AdminSuspensionService.ts`
- `server/src/modules/platform/services/CompanyAccessPolicy.ts`
- `server/src/modules/platform/services/IndependentOperationalBlockService.ts`
- `server/src/modules/platform/services/PlatformAuditService.ts`
- `server/src/modules/platform/services/assertCompanyAccess.ts`
- `server/src/modules/platform/services/PaymentService.ts`
- `server/src/modules/platform/services/OperationRequestService.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/controllers/PlatformAccessController.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/scheduler/SubscriptionStatusScheduler.ts`
- `server/src/modules/companies/services/CompanyService.ts`
- `server/src/modules/companies/services/company-lifecycle-transaction.ts`
- `server/src/modules/companies/repositories/CompanyRepository.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/companies/controllers/CompanyBillingController.ts`
- `server/src/modules/users/repositories/UserRepository.ts`
- `server/src/modules/appointments/services/AppointmentService.ts`
- `server/src/modules/appointments/services/AppointmentExpirationService.ts`
- `server/src/modules/public-booking/services/PublicBookingEligibility.ts`
- `server/src/middlewares/auth.middleware.ts`
- `server/src/middlewares/require-operational-company.middleware.ts`
- `server/src/middlewares/require-platform-admin.middleware.ts`
- `server/src/modules/auth/utils/assert-company-active-for-auth.ts`
- `server/src/constants/cookie.ts`
- `server/src/constants/http-messages.ts`

Testes:

- `server/tests/integration/platform/phase-5.1-corrections.mongo.test.ts`
- `server/tests/integration/platform/phase-5-access-policy.mongo.test.ts`
- `server/tests/unit/platform/CompanyAccessPolicy.test.ts`
- `server/tests/unit/platform/AdminSuspensionService.duplicate.test.ts`
- `server/tests/unit/platform/FinancialExceptionService.duplicate.test.ts`
- `server/tests/unit/companies/CompanyService.lifecycle.test.ts`
- `server/tests/helpers/assert-company-access-mock.ts`
- `server/tests/setup.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`

Relatórios lidos e não alterados:

- `docs/reports/schedulerpro-phase-5-final-read-only-audit.md`
- `docs/reports/schedulerpro-phase-5.1-corrections-report.md`
- `docs/reports/schedulerpro-phase-5-implementation-report.md`

---

## 8. Testes executados

Base MongoDB: `MongoMemoryReplSet` nos testes Mongo. Sem base de produção. Sem aumento de timeout. Sem `.only` nem `.skip`.

| Comando | Directório |
|---------|------------|
| `npx tsc --noEmit` | `server` |
| `npx tsc -b --noEmit` | `client` |
| `npm test -- tests/unit/platform/CompanyAccessPolicy.test.ts tests/unit/platform/AdminSuspensionService.duplicate.test.ts tests/unit/platform/FinancialExceptionService.duplicate.test.ts tests/unit/companies/CompanyService.lifecycle.test.ts` | `server` |
| `npm test -- src/pages/company/CompanyPage.test.tsx src/pages/platform/PlatformHomePage.test.tsx` | `client` |
| `npm test -- tests/integration/platform/phase-5-access-policy.mongo.test.ts tests/integration/platform/phase-5.1-corrections.mongo.test.ts` | `server` |
| `npm test -- tests/integration/platform/phase-5.1-corrections.mongo.test.ts` | `server` |
| `npm test -- tests/integration/platform/phase-5-access-policy.mongo.test.ts` | `server` |
| `npm test` | `server` |
| `npm test` | `client` |
| `npm run build` | `client` |

---

## 9. Resultados exactos

| Comando | Exit | Ficheiros | Testes | Falhas | Ignorados | Duração |
|---------|------|-----------|--------|--------|-----------|---------|
| Typecheck servidor | 0 | — | — | 0 | — | ~49 s |
| Typecheck cliente | 0 | — | — | 0 | — | ~48 s |
| Unitários política, duplicados e lifecycle | 0 | 4 | 18 aprovados | 0 | 0 | 11,98 s |
| `CompanyPage` e `PlatformHomePage` | 0 | 2 | 52 aprovados | 0 | 0 | 40,69 s |
| Mongo Fase 5 + 5.1, primeira execução conjunta | 1 | 1 falhou, 1 passou | 16 aprovados, 2 falhados | 2 timeouts 5000 ms | 0 | 56,77 s |
| Mongo Fase 5.1 isolado | 0 | 1 | 6 aprovados | 0 | 0 | 33,15 s |
| Mongo Fase 5 isolado | 0 | 1 | 12 aprovados | 0 | 0 | 48,26 s |
| Suite completa servidor | 0 | 143 | 1730 aprovados | 0 | 0 | 361,50 s |
| Suite completa cliente | 0 | 151 | 1727 aprovados | 0 | 0 | 425,91 s |
| Build Vite | 0 | — | — | 0 | — | 9,68 s de bundle; comando ~41 s |

Falhas intermitentes da execução conjunta:

1. `aceita só uma de duas concessões simultâneas e permite nova após expirar` — `Test timed out in 5000ms` em `phase-5.1-corrections.mongo.test.ts:267`, durante `startTrialCompany`.
2. `mapeia suspensão administrativa duplicada para 409` — `Test timed out in 5000ms` em `phase-5.1-corrections.mongo.test.ts:357`, durante `startTrialCompany`. Os logs posteriores mostram HTTP 201 e 409.

A repetição isolada da Fase 5.1 passou 6/6, incluindo a concorrência. A suite completa do servidor, executada a seguir e sem carga paralela do cliente, passou 1730/1730, incluindo estes testes. Os timeouts não foram aumentados.

---

## 10. Defeitos encontrados

Não se encontrou defeito de integridade que permita duas excepções financeiras abertas, duas suspensões administrativas activas, ou cancelamento público de empresa eliminada, no código e nos testes isolados desta sessão.

Achados que não bloqueiam o núcleo, mas impedem A:

| ID | Gravidade | Descrição |
|----|-----------|-----------|
| F5.1-T04 | média | O teste Mongo de reactivação concede excepção financeira; não demonstra o restauro recusado só com bloqueio financeiro. |
| F5.1-T05 | baixa | Contrato pago: o unitário cobre só o instante anterior a `expiresAt`. Não há teste Mongo dos três instantes nesse contrato. O relatório de correcções afirma essa cobertura Mongo. |
| F5.1-T06 | baixa | A asserção Mongo de `trialEndsAt` compara duas leituras posteriores à concessão. |
| F5.1-T07 | baixa | Os testes Mongo da Fase 5.1 importam `PlatformAudit` e não afirmam actor, motivo, sessão ou rollback. |
| F5.1-T08 | média | Dois testes Mongo da Fase 5.1 excederam 5000 ms na execução conjunta. Isolados e na suite completa passaram. |
| F5.1-U03 | baixa | `PlatformHomePage` recarrega o painel após levantar e conceder; só o suspender está testado. |
| F5.1-N04 | baixa | O fecho da excepção expirada não gera evento de auditoria próprio. |

Nenhum destes achados foi corrigido nesta tarefa.

---

## 11. Riscos herdados

**PaymentService.confirm.** A confirmação actualiza `Payment` e `Subscription` na transacção e não toca o documento da empresa. Um pagamento concorrente com a reactivação não cria um bloqueio financeiro novo; remove-o. O risco observado é conservador: a reactivação pode ler a assinatura ainda bloqueada, não restaurar staff, e o pagamento confirmar a seguir. Staff permanece suspenso até nova reactivação. Não se demonstrou bypass de autorização. `hadPreviousPaidContract` continua fora da sessão (F4-R02). A auditoria do pagamento continua depois do commit.

**DELETE /api/companies/:id.** A rota exige autenticação, password concluída e `COMPANY_DELETE`. Não usa `requireOperationalCompany`. O OWNER autenticado pode eliminar a empresa durante bloqueio comercial, se não houver agendamentos abertos. A eliminação lógica faz a política passar a `COMPANY_NOT_FOUND`. Dívida da Fase 4, ainda presente.

**F4-R01 — lease do scheduler.** `LEASE_MS = 55_000`. Sem renovação durante `evaluateAllCurrent`. Sem fencing token na libertação além do `owner` da instância. Duas instâncias podem executar trabalho concorrente se a avaliação exceder 55 segundos. A `CompanyAccessPolicy` não importa o scheduler nem o lease. O bloqueio financeiro continua a ser calculado por datas no instante da operação.

**Multi-tenant.** `companyId` do tenant vem de `req.user.companyId`, preenchido a partir do utilizador autenticado. `GET /api/companies/:id/access` recusa `id` diferente da sessão com 404. Cookies de tenant: `accessToken` / `refreshToken`. Cookies de plataforma: `platformAccessToken` / `platformRefreshToken`. Rotas de plataforma exigem `RequirePlatformAdminMiddleware`. A autorização é calculada em `evaluatedAt` / `new Date()`. O teste da Fase 5 impede o OWNER de outra empresa de ler a autorização.

**Janela temporal da reactivação.** Ver F5-C03. A serialização por toque da empresa cobre escritas concorrentes de suspensão, levantamento e concessão. Não cobre o nascimento só temporal do bloqueio financeiro.

**Mocks de política.** Permanecem nos testes com repositórios simulados.

**Auditoria restante.** Os fluxos listados em F5-N03 continuam fora da transacção de negócio.

---

## 12. Limitações da auditoria

- Não se alterou código, testes nem relatórios anteriores.
- Não se verificou o browser autenticado: `localhost:3000` e `localhost:5173` estavam em baixo; não se arrancou a API.
- A prova concorrente das cinco rondas de excepção está no serviço, não no HTTP.
- Não se injectou falha a meio da transacção para observar o rollback da auditoria.
- Não se executou carga com duas instâncias do scheduler.
- A primeira execução Mongo conjunta coincidiu com typecheck e testes de página já terminados; mesmo assim dois testes de 5000 ms falharam. A causa exacta da contenção não foi instrumentada.
- `dotenv` carrega `server/.env` quando os módulos da aplicação são importados. Os testes Mongo desta auditoria ligam-se explicitamente ao URI do `MongoMemoryReplSet`. Não se leu nem se citou o conteúdo de `.env`.

---

## 13. Classificação A/B/C

**B — VALIDADA COM RESSALVAS.**

O núcleo das correcções da Fase 5.1 está no código e foi exercido com MongoDB real quando os testes correram dentro do limite de 5000 ms. As ressalvas que impedem A são: riscos herdados de pagamento, eliminação de empresa e lease; janela temporal da reactivação; lacunas de prova T04–T07 e U03; timeout intermitente T08; interface autenticada não verificada no browser; afirmação excessiva do relatório de correcções sobre o contrato pago.

Não há evidência suficiente para C: a unicidade da excepção aberta está no índice e no teste concorrente isolado; o 409 administrativo está no teste HTTP isolado; a decisão `TRIAL_EXPIRED` está implementada; o cancelamento público com token real passou; a reactivação não restaurou staff com suspensão administrativa activa.

A classificação não se baseia apenas nas suites completas terem passado.

---

## 14. Recomendação

**APTA PARA COMMIT COM RESSALVAS DOCUMENTADAS.**

O commit, se vier a ser autorizado, deve deixar registados F5.1-T04, F5.1-T05, F5.1-T08, a janela temporal da reactivação, `PaymentService.confirm` sem toque da empresa, `DELETE /api/companies/:id` sem middleware operacional, F4-R01 e a ausência de verificação autenticada no browser. Esta auditoria não autoriza o commit por si só. A Fase 6 permanece fora de âmbito.

---

## 15. Correcções pendentes

Nenhuma correcção foi feita. Lista objectiva, se uma fase seguinte for autorizada:

1. Teste Mongo de reactivação com bloqueio financeiro real, sem excepção e sem suspensão administrativa.
2. Teste Mongo dos instantes antes, em e depois de `expiresAt` num contrato pago com excepção.
3. Asserção de `trialEndsAt`, `currentPeriodEnd`, `Subscription.status` e `Payment` antes e depois da concessão.
4. Teste de auditoria transaccional: linha presente após commit; ausente após rollback.
5. Testes HTTP de marcação e reagendamento públicos durante bloqueio comercial.
6. Testes de `PlatformHomePage` após levantar suspensão e conceder excepção.
7. Rever o limite de 5000 ms dos testes Mongo da Fase 5.1, sem o aumentar nesta auditoria; os timeouts desta sessão foram registados.
8. Decidir se `PaymentService.confirm` deve tocar a empresa para serializar com a reactivação.
9. Decidir se `DELETE /api/companies/:id` deve passar pelo middleware operacional.
10. F4-R01 permanece dívida herdada.

Nenhuma correcção foi feita. Nenhum commit, push ou merge foi executado. `develop` permanece em `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`. A Fase 6 não foi iniciada.
