# Relatório de implementação — Fase 5: Suspensões e Autorização Efectiva

**Data:** 28/12/2026  
**Tipo:** Relatório de implementação.  
**Branch:** `feature/platform-phase-5-access-policy`  
**HEAD:** `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 6 não foi iniciada.

**Classificação:** **IMPLEMENTAÇÃO CONCLUÍDA.**

A conclusão da implementação não autoriza o commit. A Fase 5 deve passar por auditoria independente read-only antes de qualquer decisão de integração.

---

## 1. Estado Git inicial

Checkpoint executado antes de alterar código.

| Item | Valor confirmado |
|------|------------------|
| Branch inicial | `develop` |
| HEAD completo | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `origin/develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| Último commit | `c4c44f6 Implementa a gestão comercial e pagamentos manuais da plataforma.` |
| Working tree | limpa |
| Staged | nenhum |
| Unstaged | nenhum |

A Fase 4 estava commitada. Foi criada a branch `feature/platform-phase-5-access-policy` a partir desse commit. `develop` não foi alterada directamente.

---

## 2. Arquitectura encontrada

Documentos consultados:

- [`docs/reports/schedulerpro-platform-administration-commercial-design.md`](schedulerpro-platform-administration-commercial-design.md), secções 4.5, 6, 7 e 8.
- [`docs/reports/schedulerpro-phase-0-technical-design.md`](schedulerpro-phase-0-technical-design.md), secção B.3, contrato de `CompanyAccessPolicy`.
- Relatórios das Fases 1 a 4, incluindo [`docs/reports/schedulerpro-phase-4-final-read-only-audit.md`](schedulerpro-phase-4-final-read-only-audit.md) e [`docs/reports/schedulerpro-phase-4-corrections-report.md`](schedulerpro-phase-4-corrections-report.md).
- [`docs/tasks/schedulerpro-phase-4-commercial-management.md`](../tasks/schedulerpro-phase-4-commercial-management.md).

Estado encontrado no código:

- `CompanyAccessPolicy` existia desde a Fase 1, com operações e motivos estruturados, mas ainda não estava ligada às rotas, jobs e serviços operacionais.
- `IndependentOperationalBlockService.hasIndependentBlock` devolvia sempre `false`.
- A autorização operacional ainda dependia sobretudo de `Company.isActive`.
- A Fase 3 já tinha pedidos de desactivação e reactivação operacional.
- A Fase 4 já tinha `past_due`, tolerância de três dias civis (`SCHEDULERPRO_CIVIL_TIME_V1`), pagamentos manuais e o lease de 55 segundos do scheduler de estado da assinatura.
- Os modelos `AdminSuspension` e `FinancialException` ainda não existiam.
- As permissões `PLATFORM_COMPANY_SUSPEND`, `PLATFORM_COMPANY_REACTIVATE` e `PLATFORM_FINANCIAL_EXCEPTION` já existiam.

Não foi encontrado no repositório um ficheiro separado com o plano técnico consolidado das Fases 0–8. A ordem das fases continua reflectida na secção 19 do desenho comercial e no relatório da Fase 0.

---

## 3. Ficheiros alterados

### Novos

- `server/src/modules/platform/models/AdminSuspension.model.ts`
- `server/src/modules/platform/models/FinancialException.model.ts`
- `server/src/modules/platform/services/AdminSuspensionService.ts`
- `server/src/modules/platform/services/FinancialExceptionService.ts`
- `server/src/modules/platform/services/assertCompanyAccess.ts`
- `server/src/modules/platform/controllers/PlatformAccessController.ts`
- `server/tests/helpers/entitle-company.ts`
- `server/tests/helpers/assert-company-access-mock.ts`
- `server/tests/integration/platform/phase-5-access-policy.mongo.test.ts`
- `docs/reports/schedulerpro-phase-5-implementation-report.md`

### Alterados no servidor

- `server/src/constants/platform.ts`
- `server/src/constants/http-messages.ts`
- `server/src/modules/platform/services/CompanyAccessPolicy.ts`
- `server/src/modules/platform/services/IndependentOperationalBlockService.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/middlewares/auth.middleware.ts`
- `server/src/middlewares/require-operational-company.middleware.ts`
- `server/src/modules/auth/utils/assert-company-active-for-auth.ts`
- `server/src/modules/auth/services/AuthService.ts`
- `server/src/modules/public-booking/services/PublicBookingEligibility.ts`
- `server/src/modules/appointments/services/AppointmentService.ts`
- `server/src/modules/appointments/services/AppointmentExpirationService.ts`
- `server/src/modules/reminders/services/ReminderService.ts`
- `server/src/modules/client-invites/services/ClientInviteService.ts`
- `server/src/modules/companies/repositories/CompanyRepository.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/companies/controllers/CompanyBillingController.ts`

### Alterados no cliente

- `client/src/types/company.ts`
- `client/src/api/endpoints/company.api.ts`
- `client/src/api/endpoints/platform.api.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`

Os restantes ficheiros alterados são testes de regressão, para entitular empresas operacionais ou simular a política nos testes com repositórios mockados.

---

## 4. CompanyAccessPolicy

Ficheiro: `server/src/modules/platform/services/CompanyAccessPolicy.ts`.

A política passou a ser o ponto central da autorização efectiva. `evaluate()` devolve `CompanyAccessDecision` com `allowed`, `operation`, `reason`, `reasons`, `companyId`, `evaluatedAt` e `ownerLimitedAccess`.

Operações preservadas:

- `AUTHENTICATE`
- `OWNER_ADMIN_READ`
- `TENANT_OPERATE`
- `PUBLIC_BOOK`
- `PUBLIC_RESCHEDULE`
- `PUBLIC_CANCEL_EXISTING`
- `CLIENT_INVITE_ACCEPT`
- `REMINDER_SEND`
- `APPOINTMENT_EXPIRE`

A política lê a empresa, a assinatura vigente, a suspensão administrativa activa e a excepção financeira válida. Não usa apenas `Company.isActive` nem apenas `Subscription.status`.

Regras aplicadas:

- O OWNER autentica-se e consulta informação administrativa mesmo com bloqueios comerciais ou operacionais. O e-mail por confirmar continua a impedir o login.
- Staff autenticado fica bloqueado quando a empresa não pode operar.
- `TENANT_OPERATE`, `PUBLIC_BOOK`, `PUBLIC_RESCHEDULE`, `CLIENT_INVITE_ACCEPT` e `REMINDER_SEND` respeitam todos os bloqueios aplicáveis.
- `PUBLIC_CANCEL_EXISTING` permanece permitido com token válido enquanto a empresa existir. Empresa eliminada ou inexistente bloqueia.
- `APPOINTMENT_EXPIRE` continua a ser higiene operacional e só é recusado se a empresa não existir.
- Empresas antigas sem país, aprovação ou assinatura recebem `LEGACY_COMMERCIAL_DATA_MISSING`, sem criação automática de dados comerciais.

O cálculo comercial compara o instante actual com `trialEndsAt`, o período pago e `graceEndsAt`. Um scheduler atrasado não é a fonte de verdade.

- Teste aberto: autorizado, se não houver outro bloqueio.
- Período pago vigente: autorizado, mesmo que o estado persistido esteja atrasado.
- Tolerância de três dias civis: autorizado.
- Teste expirado depois da tolerância, sem período pago: `TRIAL_EXPIRED`.
- Período pago terminado depois da tolerância: `FINANCIAL_SUSPENSION`.
- Excepção financeira válida neutraliza `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION`. Não remove suspensão administrativa, desactivação operacional nem cancelamento. Esta regra foi confirmada na Fase 5.1: a excepção não altera `trialEndsAt`; o desenho comercial trata o pós-teste sem pagamento como situação financeira após a tolerância.

Testes: `server/tests/unit/platform/CompanyAccessPolicy.test.ts` e `server/tests/integration/platform/phase-5-access-policy.mongo.test.ts`.

---

## 5. Suspensão financeira

A assinatura passa a `past_due` no vencimento, como na Fase 4. A autorização da Fase 5 não espera pelo scheduler.

`CompanyAccessPolicy.commercialBlock` calcula a tolerância com `graceEndsAt` persistido ou com `BillingPeriodService.graceEndsAt`, que usa `addCivilDays` e `SCHEDULERPRO_CIVIL_TIME_V1`. Não se usam 72 horas.

- Durante os três dias civis, a empresa continua operacional se não existir outro bloqueio.
- No instante `graceEndsAt`, o bloqueio financeiro ou o teste expirado torna-se efectivo.
- A regularização actualiza o período pago. A política deixa de ver o bloqueio financeiro quando o período cobre o instante actual.

O teste Mongo `mantém a operação durante a tolerância e bloqueia depois dela` cobre a janela de graça. O teste unitário `bloqueia teste expirado depois da tolerância` cobre `TRIAL_EXPIRED`.

---

## 6. Excepção financeira

Ficheiros:

- `server/src/modules/platform/models/FinancialException.model.ts`
- `server/src/modules/platform/services/FinancialExceptionService.ts`

Regras implementadas:

- Apenas administrador global com `PLATFORM_FINANCIAL_EXCEPTION`.
- Motivo obrigatório.
- Duração inteira entre 1 e 7 dias, calculada com `addCivilDays` no fuso da assinatura ou da empresa.
- `actorId`, `startsAt` e `expiresAt` persistidos.
- Auditoria `PLATFORM_FINANCIAL_EXCEPTION_GRANTED`.
- Recusa se `expiresAt` ultrapassar `cancelEffectiveAt`.
- Recusa se já existir excepção válida.
- Não altera `Subscription`, pagamentos nem `Company.isActive`.
- Validade: `startsAt <= now < expiresAt`. Uma excepção expirada não prolonga o acesso por atraso do scheduler.
- A Fase 5.1 acrescentou `closedAt` e índice único parcial `{ companyId: 1 }` com `closedAt: null`, para garantir uma única excepção aberta por empresa.

Rotas:

- `GET /api/platform/companies/:companyId/financial-exceptions`
- `POST /api/platform/companies/:companyId/financial-exceptions`

Testes Mongo: criação válida, 8 dias, motivo em falta, administrador sem permissão, excepção expirada com instante actual, coexistência com suspensão administrativa, limite de cancelamento agendado, tentativa de tenant.

---

## 7. Suspensão administrativa

Ficheiros:

- `server/src/modules/platform/models/AdminSuspension.model.ts`
- `server/src/modules/platform/services/AdminSuspensionService.ts`

Regras implementadas:

- Criada apenas por administrador global com `PLATFORM_COMPANY_SUSPEND`.
- Motivo obrigatório.
- `actorId` e `startedAt` persistidos.
- Índice único parcial: uma suspensão activa por empresa (`endedAt: null`).
- Levantamento com `PLATFORM_COMPANY_REACTIVATE`, motivo obrigatório, `endedAt`, `endedBy` e `endReason`.
- Histórico preservado.
- Auditoria `PLATFORM_COMPANY_SUSPENDED` e `PLATFORM_COMPANY_REACTIVATED`.
- Não altera `Company.isActive` nem `User.isActive`.

A suspensão administrativa bloqueia mesmo com assinatura activa, pagamento regularizado, excepção financeira válida ou empresa operacionalmente activa.

Rotas:

- `GET /api/platform/companies/:companyId/admin-suspensions`
- `POST /api/platform/companies/:companyId/admin-suspensions`
- `POST /api/platform/companies/:companyId/admin-suspensions/lift`

---

## 8. Integração com a Fase 3

O fluxo de pedidos de desactivação e reactivação operacional foi preservado.

`IndependentOperationalBlockService.hasIndependentBlock` passou a consultar `TENANT_OPERATE` e a tratar como independentes:

- `ADMIN_SUSPENSION`
- `FINANCIAL_SUSPENSION`
- `SUBSCRIPTION_CANCELLED`
- `TRIAL_EXPIRED`
- `NO_ACTIVE_ENTITLEMENT`
- `LEGACY_COMMERCIAL_DATA_MISSING`
- `REGISTRATION_PENDING`
- `REGISTRATION_REJECTED`

`OPERATIONAL_DEACTIVATION` não entra nessa lista, porque é o bloqueio que a reactivação operacional remove.

`CompanyService` continua a restaurar funcionários apenas quando não existe bloqueio independente. Funcionários individualmente inactivos não são reactivados. A reactivação operacional não altera a assinatura, não remove bloqueio financeiro e não remove suspensão administrativa.

O teste Mongo `não remove desactivação operacional ao levantar suspensão administrativa` confirma que o levantamento administrativo não reactiva a empresa. Os testes da Fase 3 foram reexecutados na suite completa do servidor.

---

## 9. Regularização financeira

A confirmação de pagamentos da Fase 4 não foi reescrita. A política lê o período actual depois da confirmação.

Efeitos observados nos testes:

- Pagamento durante a tolerância mantém a operação.
- Pagamento depois da suspensão financeira restaura a autorização financeira.
- Pagamento com suspensão administrativa remove só o bloqueio financeiro.
- Pagamento com desactivação operacional remove só o bloqueio financeiro e não altera `Company.isActive`.
- Não se criam períodos duplicados, não se altera o preço acordado e não se consomem vagas Founder adicionais, porque essas regras continuam em `PaymentService.confirm`.

A regularização financeira não reactiva uma empresa que continua suspensa por outro motivo.

---

## 10. Integração nas rotas

A autorização está no backend.

| Superfície | Operação | Ficheiro |
|------------|----------|----------|
| Login e refresh | `AUTHENTICATE` | `assert-company-active-for-auth.ts`, `AuthService.ts`, `auth.middleware.ts` |
| Middleware operacional | `TENANT_OPERATE` | `require-operational-company.middleware.ts` |
| Notificações do OWNER | `OWNER_ADMIN_READ` | `requireOperationalCompanyOrOwner` |
| Marcação pública | `PUBLIC_BOOK` | `PublicBookingEligibility.requireActiveCompany` |
| Criação interna | `TENANT_OPERATE` | `AppointmentService.assertCompanyBookableForBooking` |
| Reagendamento público | `PUBLIC_RESCHEDULE` | `AppointmentService.updatePublicByToken` |
| Cancelamento público | `PUBLIC_CANCEL_EXISTING` | `AppointmentService.cancelPublicByToken` |
| Aceitação de convite | `CLIENT_INVITE_ACCEPT` | `ClientInviteService.accept`, antes do claim |
| Lembretes | `REMINDER_SEND` | `ReminderService.sendReminder` |
| Expiração | `APPOINTMENT_EXPIRE` | `AppointmentExpirationService`, com `findAllNotDeleted` |

Consulta do OWNER durante bloqueio:

- `GET /api/companies/:id/access`
- `GET /api/companies/:id/billing`
- `GET/POST /api/companies/:id/payments`
- pedidos operacionais da Fase 3

Estas rotas não usam `requireOperationalCompany`. O `companyId` do OWNER é comparado com a sessão; um OWNER de outra empresa recebe 404.

Consulta administrativa:

- `GET /api/platform/companies/:companyId/access`

---

## 11. Segurança multi-tenant

- O `companyId` das operações tenant continua a vir da sessão.
- `CompanyBillingController.getAccess` recusa `params.id` diferente de `req.user.companyId`.
- Tokens públicos continuam a ser resolvidos pelo agendamento; o cancelamento público valida a empresa desse agendamento.
- Administradores globais usam `requirePlatformAdmin` e as permissões da plataforma.
- Um cookie tenant não cria excepção financeira: a rota devolve 401.
- OWNER e ADMIN de empresa não recebem permissões administrativas globais.
- A separação de cookies da Fase 1 foi preservada.

---

## 12. Concorrência

- Suspensão administrativa: transacção de ciclo de vida e índice único parcial para uma suspensão activa.
- Levantamento: `findOneAndUpdate` condicional com `endedAt: null`.
- Excepção financeira: transacção e recusa se já existir excepção válida.
- Pagamentos: mecanismos da Fase 4, incluindo actualização condicional e Founder atómico.
- A política lê o instante actual. Execuções repetidas do scheduler não prolongam tolerância nem excepção.

Não foi introduzido Redis nem fila.

O lease de 55 segundos do scheduler de estado da assinatura permanece dívida técnica da Fase 4 (`F4-R01`). A Fase 5 não o usa como fonte de bloqueio financeiro. Não se assume que o lease é seguro para execuções longas.

A Fase 5.1 fechou a corrida das concessões simultâneas com índice único parcial e mapeamento de 11000 para HTTP 409. Ver `docs/reports/schedulerpro-phase-5.1-corrections-report.md`.

---

## 13. Testes MongoDB

Ficheiro: `server/tests/integration/platform/phase-5-access-policy.mongo.test.ts`.

Usa `MongoMemoryReplSet`. Casos:

1. Trial autorizado e OWNER consulta durante bloqueio financeiro.
2. Tolerância de três dias civis e bloqueio no fim da tolerância.
3. Excepção expirada não prolonga o acesso.
4. Excepção acima de sete dias, sem motivo e sem permissão.
5. Suspensão administrativa sobrevive à excepção e ao pagamento.
6. Cancelamento público permitido; marcação, reagendamento, convite e lembrete bloqueados; expiração permitida.
7. Empresa antiga bloqueada sem criar assinatura.
8. Levantamento administrativo não remove desactivação operacional.
9. Pagamento com desactivação operacional.
10. Pagamento na tolerância e depois da suspensão.
11. Excepção recusada quando ultrapassa `cancelEffectiveAt`; tenant não concede excepção.
12. OWNER de outra empresa não lê a autorização.

Resultado isolado depois do último caso: **12/12**.

---

## 14. Testes de regressão

Comandos executados sem aumentar timeouts e sem `.only` ou `.skip`.

| Suite | Resultado |
|-------|-----------|
| Typecheck do servidor `npx tsc --noEmit` | exit 0 |
| Typecheck do cliente `npx tsc -b --noEmit` | exit 0 |
| Suite completa do servidor | **140 ficheiros, 1718 testes, 1718 aprovados**, 360,82 s, exit 0 |
| Suite completa do cliente, primeira execução | 151 ficheiros, 1725 testes, 1 falha por timeout de 5000 ms em `RegisterPage` |
| `RegisterPage`, `CompanyPage` e `PlatformHomePage` isolados | 62/62 |
| Suite completa do cliente, segunda execução | 151 ficheiros, 1725 testes, 2 falhas: timeout de `CompanyPage` e `AvailabilityPage` |
| `CompanyPage` e `AvailabilityPage` isolados | 62/62 |

A autenticação tenant, a autenticação global, o registo, o trial, os pagamentos, o Founder, os pedidos operacionais, o cancelamento público e o isolamento multi-tenant foram reexecutados na suite completa do servidor, que passou.

A suite do cliente continua sensível a timeouts de 5000 ms sob carga paralela. Os timeouts não foram aumentados.

---

## 15. Interface

OWNER, em `CompanyPage`:

- cartão `Autorização da empresa`;
- operação interna autorizada ou bloqueada;
- motivo principal e bloqueios activos em linguagem compreensível;
- instrução de regularização financeira e aviso de que outros bloqueios se mantêm;
- a situação comercial continua no cartão de assinatura e pagamentos já existente;
- os pedidos operacionais da Fase 3 mantêm-se.

Administração, em `PlatformHomePage`:

- consulta da autorização;
- suspensão e levantamento com motivo;
- concessão de excepção com motivo e dias;
- histórico de suspensões e excepções, com datas e estado actual.

Não foram introduzidas alterações visuais fora deste âmbito.

Verificação no browser: o frontend em `http://localhost:5173/login` abriu. A API em `http://localhost:3000` não estava em execução. O fluxo autenticado do OWNER e do administrador global não foi exercido no browser. Não se usou a base de produção para essa verificação.

---

## 16. Notificações e auditoria

Auditoria da plataforma:

- `PLATFORM_COMPANY_SUSPENDED`
- `PLATFORM_COMPANY_REACTIVATED`
- `PLATFORM_FINANCIAL_EXCEPTION_GRANTED`

Na implementação inicial, a auditoria corria depois do commit. A Fase 5.1 passou a gravar a auditoria de suspensão, levantamento e excepção na mesma transacção da alteração de negócio.

Não foram criadas notificações novas da Fase 7. A suspensão não apaga convites. Os lembretes deixam de ser enviados quando `REMINDER_SEND` não está autorizado. Execuções repetidas de lembretes continuam protegidas pelo claim existente.

---

## 17. Riscos e limitações

- Lease de 55 segundos do scheduler de estado da assinatura, herdado da Fase 4. A autorização financeira não depende dele.
- `hadPreviousPaidContract` continua a ser chamado sem sessão na confirmação de pagamento (`F4-R02`).
- Confirmação concorrente de pagamento pode devolver 409 ao perdedor (`F4-R04`).
- A corrida das excepções financeiras foi corrigida na Fase 5.1.
- A suite do cliente continua com flakes de timeout de 5000 ms.
- O fluxo autenticado da nova interface não foi verificado no browser nesta sessão.
- Empresas de teste antigas sem dados comerciais ficam bloqueadas para operação, como aprovado. Os testes operacionais passaram a entitular essas empresas.

---

## 18. Decisões adiadas para fases futuras

- Fase 6: cancelamento comercial, reentrada e nova aprovação.
- Fase 7: calendário completo de notificações.
- Fase 8: integração, concorrência e regressão finais.
- Gateway, webhooks, débito recorrente e cobrança automática continuam fora do âmbito aprovado.
- Procedimento administrativo para reutilizar empresas antigas sem dados comerciais.
- Renovação e fencing do lease do scheduler.

---

## 19. Estado Git final

| Item | Valor |
|------|--------|
| Branch | `feature/platform-phase-5-access-policy` |
| HEAD | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `origin/develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| Commit | não houve |
| Push | não houve |
| Merge | não houve |

A working tree contém as alterações da Fase 5 por commit. `develop` permanece no commit da Fase 4.

---

## 20. Recomendação para auditoria independente

Recomenda-se auditoria independente read-only da Fase 5 antes de qualquer commit, push ou merge.

A auditoria deve confirmar, no código e nos testes:

- que a autorização efectiva não depende só de `Company.isActive` ou de `Subscription.status`;
- que a tolerância usa três dias civis e o instante actual;
- que a excepção de sete dias não remove outros bloqueios e não sobrevive a `expiresAt`;
- que a suspensão administrativa é independente;
- que a regularização financeira não reactiva empresas com outro bloqueio;
- que o cancelamento público existente continua permitido e que empresas eliminadas não usam essa excepção;
- que o OWNER consulta e regulariza durante a suspensão;
- que o lease de 55 segundos não é usado como fonte de bloqueio.

A Fase 6 não deve começar nesta branch sem nova autorização.
