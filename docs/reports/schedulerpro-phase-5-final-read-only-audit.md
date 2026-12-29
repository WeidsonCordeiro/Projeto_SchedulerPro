# Auditoria final independente da Fase 5 — Suspensões e Autorização Efectiva

**Data:** 28/12/2026  
**Tipo:** Auditoria técnica independente, completa e exclusivamente read-only.  
**Branch:** `feature/platform-phase-5-access-policy`  
**HEAD:** `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.  
**Correcções:** nenhuma. Código, testes, configuração, dependências e documentação pré-existente não foram alterados.

O relatório de implementação `docs/reports/schedulerpro-phase-5-implementation-report.md` foi usado apenas como referência. Não foi tratado como prova.

A Fase 6 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

**Recomendação:** **APTA PARA COMMIT COM RESSALVAS DOCUMENTADAS.**

A classificação A não se aplica: duas concessões simultâneas de excepção financeira criam duas excepções válidas; a neutralização de `TRIAL_EXPIRED` diverge do contrato da Fase 0; vários testes de rotas simulam a política; o cancelamento público durante bloqueio comercial não foi exercido por HTTP com token real; a suite do cliente voltou a falhar por timeout de 5000 ms; o fluxo autenticado da interface não foi verificado no browser.

A classificação C também não se aplica: a leitura directa do código confirma autorização calculada no instante da operação, bloqueio financeiro independente do lease de 55 segundos, OWNER com consulta limitada, staff sem as permissões do OWNER, suspensão administrativa independente do pagamento e da excepção, cancelamento público condicionado à existência da empresa, e restauro de funcionários limitado a `companyDeactivationSuspended`. A excepção financeira não altera `trialEndsAt`.

---

## 1. Estado Git

Checkpoint no início da auditoria, reconfirmado antes de criar este relatório:

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `feature/platform-phase-5-access-policy` |
| HEAD completo | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `origin/develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| Último commit | `c4c44f6 Implementa a gestão comercial e pagamentos manuais da plataforma.` |
| Staged | nenhum |
| Commit da Fase 5 | inexistente |

O estado inicial corresponde ao esperado. A working tree contém as alterações não commitadas da Fase 5 e o relatório de implementação. Esta auditoria acrescenta apenas este ficheiro.

Ficheiros modificados da Fase 5 (pré-existentes à auditoria): cliente (`company.api.ts`, `platform.api.ts`, `CompanyPage.tsx`, `CompanyPage.test.tsx`, `PlatformHomePage.tsx`, `PlatformHomePage.test.tsx`, `types/company.ts`); servidor (constantes, middlewares de autenticação e operação, política, serviços de agendamento, convites, lembretes, expiração, rotas de plataforma e empresa); testes unitários e de integração listados em `git status`.

Ficheiros novos da Fase 5 (pré-existentes à auditoria): modelos e serviços de suspensão e excepção, `PlatformAccessController.ts`, `assertCompanyAccess.ts`, helpers de teste, `phase-5-access-policy.mongo.test.ts`, relatório de implementação.

A auditoria não alterou código, testes nem documentação existente.

---

## 2. Escopo auditado

Inspecção directa de:

- `CompanyAccessPolicy` e as nove operações aprovadas.
- Excepção financeira, suspensão administrativa e suspensão financeira.
- Integração com a desactivação e reactivação operacional da Fase 3.
- Marcação, reagendamento e cancelamento públicos, convites e tokens.
- Lembretes e expiração de agendamentos.
- Transacções, índices e concorrência MongoDB.
- Interface OWNER e administração.
- Testes unitários, MongoDB e regressão.
- Especificação: `docs/reports/schedulerpro-phase-0-technical-design.md` secção B.3 e `docs/reports/schedulerpro-platform-administration-commercial-design.md` secções 4.5, 4.6, 6, 7 e 8.

Fora de âmbito: Fase 6, correcções, commit, browser autenticado contra a base de produção.

---

## 3. Arquitectura confirmada

A autorização efectiva está centralizada em `CompanyAccessPolicy.evaluate`. A decisão lê a empresa, a assinatura vigente, a suspensão administrativa activa e a excepção financeira válida no instante `evaluatedAt`. `Company.isActive` entra apenas como `OPERATIONAL_DEACTIVATION`. `Subscription.status` entra para trial aberto, cancelamento e ausência de direito; o período pago e a tolerância são comparados com datas.

Rotas operacionais usam `requireOperationalCompany` → `TENANT_OPERATE`. O OWNER consulta empresa, autorização, assinatura, pagamentos e pedidos operacionais sem esse middleware. Staff autenticado é recusado em `AUTHENTICATE` quando existe qualquer motivo de bloqueio.

A política não importa `SubscriptionStatusScheduler` nem o lease de 55 segundos.

`ownerLimitedAccess` é calculado e devolvido pela política. Rotas e serviços não lêem esse campo. Aplicam a excepção do OWNER escolhendo `AUTHENTICATE` ou `OWNER_ADMIN_READ`. O efeito aprovado existe nas rotas; o campo em si não é o mecanismo de autorização.

---

## 4. CompanyAccessPolicy

Ficheiro: `server/src/modules/platform/services/CompanyAccessPolicy.ts`.

| Operação | Comportamento confirmado |
|----------|--------------------------|
| `AUTHENTICATE` | OWNER bloqueado só por `COMPANY_NOT_FOUND` e `EMAIL_NOT_VERIFIED`. Staff exige ausência de qualquer motivo. Middleware de autenticação verifica utilizador activo, bloqueio e e-mail antes da política. |
| `OWNER_ADMIN_READ` | Mesmas regras do OWNER. O middleware só escolhe esta operação quando `role === OWNER`. |
| `TENANT_OPERATE` | Recusa se existir qualquer motivo. |
| `PUBLIC_BOOK` | Recusa se existir qualquer motivo. Ligada em `PublicBookingEligibility.requireActiveCompany`. |
| `PUBLIC_RESCHEDULE` | Recusa se existir qualquer motivo. Ligada em `AppointmentService.updatePublicByToken` depois de resolver o token. |
| `PUBLIC_CANCEL_EXISTING` | Permitida salvo `COMPANY_NOT_FOUND`. Os restantes motivos permanecem em `reasons`. |
| `CLIENT_INVITE_ACCEPT` | Recusa se existir qualquer motivo. A política corre antes do claim do convite. |
| `REMINDER_SEND` | Recusa se existir qualquer motivo. A política corre antes do claim do lembrete. |
| `APPOINTMENT_EXPIRE` | Permitida salvo `COMPANY_NOT_FOUND`. |

Confirmado:

- A decisão usa `input.evaluatedAt ?? new Date()`.
- A política não depende exclusivamente de `Company.isActive` nem de `Subscription.status`.
- Os motivos acumulam-se. O motivo principal segue `REASON_PRIORITY`, alinhada com a Fase 0.
- OWNER autentica-se e lê autorização e facturação durante bloqueio. Dashboard e operação interna devolvem 403 no teste Mongo da Fase 5.
- Staff não recebe a excepção do OWNER.
- Empresa eliminada: `CompanyRepository.findById` filtra `deletedAt: null`, logo `COMPANY_NOT_FOUND`. As excepções de cancelamento público e expiração não se aplicam.

`commercialBlock` autoriza trial aberto, período pago vigente e tolerância. Depois da tolerância devolve `TRIAL_EXPIRED` se não existir `currentPeriodEnd`, senão `FINANCIAL_SUSPENSION`. No instante exacto de `graceEndsAt` o bloqueio aplica-se (`now < graceEndsAt`).

Ponto de atenção: `OWNER_ADMIN_READ` aplica as regras do OWNER mesmo sem `role === OWNER`. As rotas só usam essa operação para OWNER. Uma chamada interna incorrecta poderia alargar a leitura. Não há evidência de rota tenant a fazê-lo.

---

## 5. Suspensão financeira

A autorização não espera pelo scheduler da Fase 4.

- Vencimento: `currentPeriodEnd ?? trialEndsAt`.
- Tolerância: `graceEndsAt` persistido ou `BillingPeriodService.graceEndsAt`, que chama `addCivilDays(..., 3, timezone)` com `SCHEDULERPRO_CIVIL_TIME_V1` e fuso IANA.
- `GRACE_CALENDAR_DAYS = 3`. Não se usam 72 horas.
- Durante a tolerância, `TENANT_OPERATE` permanece autorizado se não houver outro bloqueio.
- No instante `graceEndsAt`, o bloqueio torna-se efectivo.
- Período pago que cobre o instante actual autoriza mesmo com estado persistido atrasado.
- Regularização: o teste Mongo confirma pagamento na tolerância e depois da suspensão; o bloqueio financeiro desaparece quando o período cobre `now`.
- Coexistência: pagamento e excepção não removem `ADMIN_SUSPENSION`. Pagamento com `isActive: false` remove `FINANCIAL_SUSPENSION` e mantém `OPERATIONAL_DEACTIVATION`.

`SubscriptionService.decideStatus` continua a persistir `past_due` e `graceEndsAt`. A política não depende dessa persistência para bloquear: se o scheduler atrasar, compara o instante actual com as datas.

O lease de 55 segundos permanece no scheduler de estado. A Fase 5 não o usa como fonte de bloqueio.

---

## 6. Excepção financeira

Ficheiros: `FinancialException.model.ts`, `FinancialExceptionService.ts`, rotas em `PlatformRoutes.ts`, `PlatformAccessController.grantException`.

| Requisito | Evidência |
|-----------|-----------|
| Motivo obrigatório | `reason.trim()`; rota `body("reason").isString().trim().notEmpty()`. Teste Mongo: motivo em falta → 400. |
| Permissão global | `requirePlatformAdmin` + `PLATFORM_FINANCIAL_EXCEPTION`. Sem permissão → 403. Cookie tenant → 401. |
| Máximo sete dias | `FINANCIAL_EXCEPTION_MAX_DAYS = 7`; rota `days` inteiro 1–7. Oito dias → 400. |
| Cálculo temporal | `expiresAt = addCivilDays(startsAt, days, timezone)` no fuso da assinatura ou da empresa. |
| Validade | `findValid`: `startsAt <= now` e `expiresAt > now`. Equivale a `startsAt <= now < expiresAt`. Fase 0: válida se `evaluatedAt < expiresAt`. |
| `cancelEffectiveAt` | Recusa o pedido inteiro se `expiresAt > cancelEffectiveAt` (409). Não reduz os dias. Teste Mongo cobre 7 dias com cancelamento a 2 dias. |
| Outros bloqueios | A política só omite `TRIAL_EXPIRED` ou `FINANCIAL_SUSPENSION`. `ADMIN_SUSPENSION` permanece. Teste Mongo: excepção + suspensão administrativa → operação recusada. |
| Repetição sequencial | Segunda concessão enquanto válida → 409 `FINANCIAL_EXCEPTION_EXISTS`. Não é replay idempotente. Nova concessão após expirar exige novo motivo. |
| Efeitos laterais | Não altera `Subscription`, pagamentos nem `Company.isActive`. |

A concessão pode ocorrer mesmo sem bloqueio financeiro vigente. A especificação não o proíbe.

### Questão crítica: `TRIAL_EXPIRED`

O relatório de implementação afirma que a excepção neutraliza `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION`.

Código, `CompanyAccessPolicy.evaluate` linhas 165–180: se o bloco comercial for `TRIAL_EXPIRED` ou `FINANCIAL_SUSPENSION`, uma excepção válida impede a inclusão desse motivo.

Código, `commercialBlock` linhas 247–251: depois da tolerância, ausência de `currentPeriodEnd` produz `TRIAL_EXPIRED`; caso contrário `FINANCIAL_SUSPENSION`.

A concessão **não** altera `trialStartedAt`, `trialEndsAt` nem o estado da assinatura. Não é uma extensão das datas do teste.

Fase 0, B.3:

- Prioridade 10: «Teste expirado sem direito pago vigente.»
- Prioridade 11: «Suspensão financeira sem excepção válida.»
- Excepção: «Só neutraliza o bloqueio financeiro.»
- A expressão «sem excepção válida» está ligada apenas à suspensão financeira.

Desenho comercial:

- Secção 4.6: depois do teste aplica-se a 4.5 — tolerância e, sem regularização, suspensão financeira.
- Secção 6.1: a empresa pode operar quando uma excepção válida neutraliza o bloqueio financeiro.
- Secção 7: o administrador pode autorizar acesso temporário com pagamento por regularizar; «Neutraliza só o bloqueio financeiro abrangido.»

Classificação desta divergência: **divergência de especificação, gravidade média**. Não é extensão indevida do trial. É um alargamento do contrato da Fase 0, coerente com o desenho comercial que trata o primeiro pagamento em falta após o teste como situação financeira. Os testes que passam não resolvem esta tensão: o teste unitário cobre `TRIAL_EXPIRED` sem excepção; não há teste que prove a neutralização de `TRIAL_EXPIRED` por excepção, nem teste que a proíba.

A implementação segue o relatório e o desenho comercial. O contrato técnico da Fase 0 permanece mais estreito. A decisão de produto deve ficar explícita antes de tratar o comportamento como regra fechada.

---

## 7. Suspensão administrativa

Ficheiros: `AdminSuspension.model.ts`, `AdminSuspensionService.ts`, `PlatformAccessController.ts`, `PlatformRoutes.ts`.

- Rotas: `requirePlatformAdmin` e permissões `PLATFORM_COMPANY_READ`, `PLATFORM_COMPANY_SUSPEND`, `PLATFORM_COMPANY_REACTIVATE`.
- Motivo obrigatório na criação e no levantamento.
- Histórico: o levantamento preenche `endedAt`, `endedBy` e `endReason`. Não apaga o documento.
- Índice único parcial `{ companyId: 1 }` com `endedAt: null`.
- `findActive`: `startedAt <= now` e (`endedAt` nulo ou `endedAt > now`). O levantamento grava `endedAt = now`.
- Não altera `Company.isActive` nem `User.isActive`.
- Bloqueia com assinatura activa: o teste Mongo suspende empresa em trial e a operação fica recusada.
- Excepção financeira e pagamento confirmado não removem `ADMIN_SUSPENSION`.
- Independente da desactivação operacional: levantar a suspensão administrativa mantém `OPERATIONAL_DEACTIVATION`.
- `PaymentService` não referencia `AdminSuspension` nem `FinancialException`.

Criação concorrente: o serviço lê e insere na transacção. Sem índice único, duas inserções poderiam coexistir. Com o índice, a demonstração desta auditoria obteve um sucesso e um `WriteConflict` 112; restou uma suspensão activa. `withCompanyLifecycleTransaction` repete o código 112. Se o conflito chegar como 11000, `error.middleware.ts` não o traduz e a resposta pode ser 500. Gravidade baixa: a duplicação activa fica impedida.

Nenhuma operação financeira ou operacional inspeccionada levanta a suspensão administrativa. Só `POST .../admin-suspensions/lift` com `PLATFORM_COMPANY_REACTIVATE`.

A auditoria `PLATFORM_COMPANY_SUSPENDED` / `PLATFORM_COMPANY_REACTIVATED` corre depois do commit. Falha de auditoria é registada e não desfaz a operação. Padrão já usado nas fases anteriores.

---

## 8. Integração com a Fase 3

`IndependentOperationalBlockService.hasIndependentBlock` avalia `TENANT_OPERATE` e trata como independente: `ADMIN_SUSPENSION`, `FINANCIAL_SUSPENSION`, `SUBSCRIPTION_CANCELLED`, `TRIAL_EXPIRED`, `NO_ACTIVE_ENTITLEMENT`, `LEGACY_COMMERCIAL_DATA_MISSING`, `REGISTRATION_PENDING`, `REGISTRATION_REJECTED`. `OPERATIONAL_DEACTIVATION` fica de fora, de propósito.

`CompanyService.applyOperationalReactivation` activa a empresa e só restaura funcionários se não houver bloqueio independente. `UserRepository.restoreUsersSuspendedByCompanyDeactivation` actualiza apenas `companyDeactivationSuspended: true`. Funcionário desactivado individualmente fica com `companyDeactivationSuspended: false` em `UserRepository.deactivate`, logo não é restaurado. A suspensão operacional só marca staff que estava activo.

Cenários:

| Cenário | Comportamento confirmado no código |
|---------|-------------------------------------|
| Desactivação operacional | `isActive: false` → `OPERATIONAL_DEACTIVATION`. Staff activo não-OWNER fica `companyDeactivationSuspended`. |
| Suspensão administrativa | Bloqueio independente. Reactivação operacional não restaura staff. |
| Suspensão financeira | Idem. |
| Vários bloqueios | Todos permanecem em `reasons`. Levantar um não remove os outros. |
| Funcionário individualmente inactivo | Restore não o inclui. |
| Funcionário desactivado durante suspensão da empresa | Restore só corre sem bloqueio independente. |
| `companyDeactivationSuspended` | Único critério de restauro automático. |
| Levantamento de um só bloqueio | Testes Mongo: levantar suspensão administrativa mantém desactivação operacional; pagamento mantém desactivação operacional. |

A reactivação operacional põe `Company.isActive` a verdadeiro mesmo com outro bloqueio. Isso remove só a dimensão operacional. A política continua a recusar `TENANT_OPERATE`.

`hasIndependentBlock` corre depois de `CompanyRepository.activate` e sem a sessão da transacção. A leitura de `isActive` pode ver o valor ainda não commitado; esse motivo é ignorado pelo serviço independente. Os outros bloqueios lêem colecções que esta transacção não altera. Resta um risco pequeno: um bloqueio independente criado entre a verificação e o restore. Gravidade baixa.

O teste da Fase 3 que cobre o restauro continua a fazer spy de `hasIndependentBlock`. Não demonstra a implementação real com bloqueio financeiro ou administrativo.

---

## 9. Operações públicas

Marcação pública: `PublicBookingEligibility.requireActiveCompany` → `PUBLIC_BOOK`. Empresa em falta → 404. Bloqueio → 400.

Reagendamento público: `resolveByPublicToken` e depois `PUBLIC_RESCHEDULE` com o `companyId` do agendamento.

Cancelamento público: `AppointmentService.cancelPublicByToken`:

1. Resolve o token pelo hash (`findByPublicAccessTokenHash`, `deletedAt: null`).
2. Avalia `PUBLIC_CANCEL_EXISTING` com `appointment.companyId`.
3. Empresa eliminada ou inexistente → `COMPANY_NOT_FOUND` → 404.
4. O cancelamento usa o id e o `companyId` do agendamento resolvido pelo token.

O token pertence ao agendamento. O agendamento determina a empresa. Não há `companyId` no pedido de cancelamento público. Um token de outra empresa cancela o agendamento dessa outra empresa, não um agendamento alheio escolhido pelo cliente.

Convite: `ClientInviteService.accept` valida o convite e só depois `CLIENT_INVITE_ACCEPT`, antes do claim. Recusa não consome o convite.

O teste Mongo «permite cancelamento público…» chama apenas `CompanyAccessPolicy.evaluate`. Não envia HTTP com token real durante bloqueio comercial. O código do serviço está ligado; a prova de integração HTTP desta fase está em falta.

---

## 10. Jobs e lembretes

`ReminderService.sendReminder` avalia `REMINDER_SEND` antes de `claimReminder`. Recusa devolve `false` sem consumir o lease, para um ciclo posterior poder enviar após regularização. Com autorização, o claim continua a impedir envio duplicado.

`AppointmentExpirationService.processOverdueForAllCompanies` lista `findAllNotDeleted` (inclui empresas inactivas) e avalia `APPOINTMENT_EXPIRE`. Só `COMPANY_NOT_FOUND` impede a higiene. `cancelOverdueScheduled` actualiza apenas `companyId`, `deletedAt: null`, `status: scheduled`, `startAt < now`. Não altera confirmados nem concluídos.

`APPOINTMENT_EXPIRE` não autoriza marcação, reagendamento, lembrete nem operação interna. Os comentários do serviço ainda falam em «empresas ativas» e o log ainda cita `findAllActiveNotDeleted`. O comportamento já inclui empresas não eliminadas.

A repetição da expiração é idempotente no estado: um `scheduled` já passado a `cancelled` deixa de coincidir com o filtro.

---

## 11. Concorrência MongoDB

Suspensão administrativa: transacção, leitura de activa, inserção, índice único parcial, levantamento condicional `endedAt: null`. A transacção sozinha não bastaria; o índice fecha a duplicação activa.

Excepção financeira: transacção com `findOne` de válida e `create`. Índice existente: `{ companyId: 1, expiresAt: -1 }`, **não único**. Não há índice único parcial de excepção válida.

A afirmação de que a transacção resolve a concorrência não se confirma. Duas transacções que inserem documentos distintos não geram conflito de escrita. Esta auditoria reproduziu o padrão de `FinancialExceptionService.grant` em `MongoMemoryReplSet`, sem alterar o repositório:

- Cinco rondas de duas concessões simultâneas para a mesma empresa.
- Em todas as rondas, ambos os pedidos devolveram `created`.
- Em todas as rondas, `validCount` foi 2.

`findValid` ordena por `expiresAt` descendente e usa a mais longa. Duas concessões no mesmo instante, com os mesmos dias, não duplicam a duração do acesso. A invariante «uma excepção válida por empresa» fica violada. Duas auditorias podem ser gravadas. Um pedido sequencial posterior recebe 409; o par concorrente não.

`withCompanyLifecycleTransaction` repete conflitos 112 e erros transitórios. Não transforma duas inserções bem sucedidas num único documento. Rollback aplica-se a falha dentro da transacção, não a duas transacções que commitam.

Idempotência: levantamento administrativo concorrente — um `findOneAndUpdate` ganha, o outro recebe 409. Concessão repetida sequencial — 409. Concessão concorrente — duas criações.

---

## 12. Segurança multi-tenant

- `companyId` tenant vem da sessão.
- `GET /api/companies/:id/access` exige `COMPANY_BILLING_READ` (só OWNER no RBAC) e compara `params.id` com a sessão. OWNER de outra empresa → 404 no teste Mongo.
- Rotas de plataforma exigem `requirePlatformAdmin`. Cookie tenant na concessão de excepção → 401.
- Tokens públicos resolvem o agendamento pelo hash. O `companyId` sai do agendamento.
- Cookies tenant e plataforma permanecem separados.
- Staff não autentica com empresa bloqueada. OWNER autentica-se e não opera.

`DELETE /api/companies/:id` continua sem `requireOperationalCompany`, como no HEAD da Fase 4. Dívida herdada, não introduzida por esta fase.

---

## 13. Interface

`CompanyPage`: cartão «Autorização da empresa», visível com `canManageBilling` (OWNER). Mostra operação autorizada ou bloqueada, motivo principal e bloqueios com etiquetas em português. Tipos `CompanyAccessStatus` correspondem à resposta de `getAccess`. Falha de `getAccess` é engolida (`setAccessStatus(null)`), sem mensagem. O cartão simplesmente não aparece.

`PlatformHomePage`: cartão «Suspensões e excepções». Consulta, suspensão, levantamento e concessão respeitam as permissões no cliente. A autorização real permanece no backend. O resumo administrativo mostra códigos crus (`ADMIN_SUSPENSION`, etc.). O histórico só actualiza em «Consultar autorização»; suspender, levantar ou conceder não refresca a lista. Pode mostrar estado anterior até nova consulta.

Não houve alteração da interface nesta auditoria.

Browser: `http://localhost:5173/login` respondeu 200. `http://localhost:3000` respondeu 000. A API não estava em execução. O fluxo autenticado do OWNER e do administrador não foi exercido. Não se arrancou a API contra a base configurada no ambiente local. Esta limitação fica registada. Não se inventam resultados de browser.

---

## 14. Testes

Comandos sem aumento de timeout, sem `.only` e sem `.skip`. Sem base de produção. MongoDB de teste: `MongoMemoryReplSet`.

| Execução | Resultado real desta auditoria |
|----------|--------------------------------|
| Suite completa do servidor | 140 ficheiros, 1718 testes, **1 falha**, 1717 aprovados, 405,17 s, exit 1. Timeout de 5000 ms em `phase-3-operational-management.mongo.test.ts` («utilizador sem permissão não consulta as notificações operacionais de outro tenant»). |
| O mesmo ficheiro da Fase 3 isolado | 25/25, 57,33 s. |
| Suite completa do cliente | 151 ficheiros, 1725 testes, **1 falha**, 1724 aprovados, 522,03 s, exit 1. Timeout de 5000 ms em `RegisterPage` («calls register with the selected IANA timezone in the payload», 6882 ms). |
| `RegisterPage`, `CompanyPage` e `PlatformHomePage` isolados | 62/62, 34,84 s. |

O relatório de implementação declarou servidor 140/1718 aprovados e cliente 151/1725 com falhas intermitentes. Esta auditoria **não reproduziu** a suite completa do servidor toda verde. Reproduziu o padrão de timeout do cliente. Os timeouts não foram aumentados.

Testes que demonstram MongoDB real: `phase-5-access-policy.mongo.test.ts` (12 casos: trial, OWNER, tolerância, excepção expirada, regras da excepção, suspensão administrativa versus pagamento, empresa antiga, reactivação, regularização, limite de cancelamento, isolamento). Não há caso de duas concessões simultâneas. Não há HTTP de cancelamento público com token durante bloqueio comercial.

Testes que simulam: `CompanyAccessPolicy.test.ts` mocka repositório, assinatura, suspensão e excepção. `createAssertCompanyAccessMock` replica o bloqueio antigo por `isActive` nas rotas mockadas. Esses testes não provam a política comercial real. `CompanyService.lifecycle.test.ts` e o teste da Fase 3 fazem mock ou spy de `hasIndependentBlock`.

O caso público da Fase 5 prova a matriz de operações da política, não o percurso HTTP do token.

---

## 15. Problemas encontrados

### Defeitos funcionais

Nenhum defeito funcional crítico foi demonstrado no percurso principal: bloqueio financeiro por datas, OWNER limitado, staff bloqueado, cancelamento público condicionado à empresa existente, restauro de staff restrito.

### Falhas de segurança

Nenhuma falha de isolamento multi-tenant foi demonstrada nas rotas inspeccionadas.

### Problemas de concorrência

**F5-C01 — Duas excepções financeiras válidas em concessões simultâneas**  
- Gravidade: alta.  
- Ficheiro e função: `FinancialExceptionService.grant`; `FinancialException.model.ts` (índice não único).  
- Evidência: cinco rondas em replica set de memória; em todas, dois `created` e `validCount === 2`. O modelo só indexa `{ companyId: 1, expiresAt: -1 }`.  
- Regra afectada: uma autorização financeira temporária de cada vez; recusa se já existir excepção válida; auditoria de cada concessão.  
- Reprodução: dois `POST` simultâneos de concessão para a mesma empresa, ambos com motivo e dias válidos.  
- Impacto: duas linhas válidas e duas auditorias. A duração do acesso segue o `expiresAt` mais tardio, portanto duas concessões de 7 dias no mesmo instante não somam 14 dias. A invariante de unicidade falha.  
- Recomendação: índice único parcial ou documento de guarda por empresa, e teste Mongo de concorrência. Não basta a transacção.

**F5-C02 — Conflito de suspensão administrativa pode devolver 500**  
- Gravidade: baixa.  
- Ficheiro e função: `AdminSuspensionService.suspend`; `error.middleware.ts`.  
- Evidência: índice único parcial impede duas activas (demonstração: uma activa). O middleware não trata 11000.  
- Regra afectada: recusa de suspensão duplicada com conflito de negócio.  
- Reprodução: duas suspensões simultâneas; se o Mongo devolver 11000 em vez de 112, a API pode responder 500.  
- Impacto: erro interno em vez de 409. A duplicação activa não fica persistida.  
- Recomendação: mapear 11000 para `ADMIN_SUSPENSION_EXISTS`.

**F5-C03 — `hasIndependentBlock` fora da sessão de reactivação**  
- Gravidade: baixa.  
- Ficheiro e função: `CompanyService.applyOperationalReactivation`.  
- Evidência: a chamada não recebe `session`.  
- Regra afectada: não restaurar staff enquanto subsistir bloqueio independente.  
- Reprodução: criar suspensão administrativa ou financeira entre a verificação e o restore.  
- Impacto: janela curta; o restore continua limitado a `companyDeactivationSuspended`.  
- Recomendação: avaliar o bloqueio independente na mesma sessão, depois do commit da activação operacional, ou repetir a verificação.

### Divergências com a especificação

**F5-D01 — Excepção financeira neutraliza `TRIAL_EXPIRED`**  
- Gravidade: média.  
- Ficheiro e função: `CompanyAccessPolicy.evaluate` e `commercialBlock`.  
- Evidência: linhas 165–180 e 247–251; relatório de implementação secção 4; Fase 0 B.3 («Só neutraliza o bloqueio financeiro»; prioridade 10 sem «sem excepção válida»); desenho comercial 4.6 e 7.  
- Regra afectada: contrato da política na Fase 0 versus regra comercial de pagamento em falta após o teste.  
- Reprodução: empresa após `trialEndsAt` e após tolerância, sem `currentPeriodEnd`, com excepção válida; `TENANT_OPERATE` fica autorizado se não houver outro bloqueio. `trialEndsAt` permanece igual.  
- Impacto: acesso temporário após o teste sem alterar as datas do trial. Quem ler só a Fase 0 espera bloqueio `TRIAL_EXPIRED` mesmo com excepção.  
- Recomendação: decidir e documentar a regra. Se a Fase 0 prevalecer, a excepção não deve omitir `TRIAL_EXPIRED`. Se o desenho comercial prevalecer, actualizar o contrato da política e acrescentar teste.

### Lacunas de teste

**F5-T01 — Cancelamento público durante bloqueio comercial sem HTTP de token**  
- Gravidade: média.  
- Ficheiro: `phase-5-access-policy.mongo.test.ts`, caso «permite cancelamento público…».  
- Evidência: o caso só chama `evaluate`.  
- Regra afectada: token válido cancela o agendamento existente durante bloqueio comercial; empresa eliminada não beneficia.  
- Reprodução: não executada por HTTP nesta auditoria. O código de `cancelPublicByToken` está ligado.  
- Impacto: a integração token + política + empresa eliminada não está demonstrada pelo teste da fase.  
- Recomendação: teste Mongo HTTP com token real, empresa bloqueada e empresa eliminada.

**F5-T02 — Rotas mockadas não exercem a política real**  
- Gravidade: média.  
- Ficheiro: `server/tests/helpers/assert-company-access-mock.ts`.  
- Evidência: o mock bloqueia só por `isActive`, excepto OWNER, cancelamento público e expiração.  
- Regra afectada: autorização efectiva nas rotas.  
- Impacto: regressão de rotas pode passar com a política comercial desligada nesses ficheiros. A prova real está nos testes Mongo da Fase 5 e na leitura do código.  
- Recomendação: manter os mocks só onde o repositório já é mock; acrescentar casos HTTP Mongo para as operações públicas e jobs.

**F5-T03 — Restauro de staff da Fase 3 continua com spy**  
- Gravidade: baixa.  
- Ficheiro: `phase-3-operational-management.mongo.test.ts`.  
- Evidência: `vi.spyOn(..., "hasIndependentBlock").mockResolvedValue(true)`.  
- Impacto: a implementação real de `hasIndependentBlock` não é o que esse teste observa.  
- Recomendação: um caso Mongo com bloqueio financeiro ou administrativo real.

### Interface

**F5-U01 — Falha ao ler a autorização do OWNER é silenciosa**  
- Gravidade: baixa.  
- Ficheiro: `CompanyPage.tsx`, carga de `getAccess`.  
- Evidência: `catch { setAccessStatus(null); }`.  
- Impacto: o OWNER pode não ver o motivo do bloqueio se o pedido falhar.  
- Recomendação: mostrar erro de leitura da autorização.

**F5-U02 — Histórico administrativo pode ficar desactualizado**  
- Gravidade: baixa.  
- Ficheiro: `PlatformHomePage.tsx`.  
- Evidência: suspender, levantar e conceder não voltam a carregar históricos; o resumo usa códigos crus.  
- Impacto: o administrador pode ver lista anterior até nova consulta.  
- Recomendação: refrescar após cada acção e traduzir os motivos.

### Dívida técnica da própria fase

**F5-N01 — `ownerLimitedAccess` não é lido pelas rotas**  
- Gravidade: baixa.  
- Evidência: o campo só aparece em `CompanyAccessPolicy.ts`.  
- Impacto: nenhum no percurso actual, porque as rotas escolhem a operação. O contrato da Fase 0 inclui o campo.  
- Recomendação: usar o campo ou documentar que a operação é o mecanismo efectivo.

**F5-N02 — Comentários desactualizados na expiração**  
- Gravidade: baixa.  
- Ficheiro: `AppointmentExpirationService.ts`.  
- Evidência: comentário «empresas ativas» e contexto `findAllActiveNotDeleted`; o código chama `findAllNotDeleted`.  
- Recomendação: alinhar o comentário ao comportamento.

**F5-N03 — Auditoria depois do commit**  
- Gravidade: baixa.  
- Ficheiros: `AdminSuspensionService.safeAudit`, `FinancialExceptionService.safeAudit`.  
- Impacto: operação persistida sem linha de auditoria se o registo falhar. Padrão anterior.  
- Recomendação: manter o risco documentado.

---

## 16. Riscos herdados

- **F4-R01:** lease de 55 segundos do scheduler de estado, sem renovação nem fencing. A Fase 5 não o usa como fonte de autorização.
- **F4-R02:** `hadPreviousPaidContract` fora da sessão na confirmação de pagamento.
- **F4-R03:** `registerByAdministrator` em duas transacções.
- **F4-R04:** confirmação concorrente de pagamento pode devolver 409 ao perdedor.
- **F4-R05:** cotação Founder versus confirmação.
- `DELETE /api/companies/:id` sem middleware operacional, já no HEAD da Fase 4.
- Timeouts de 5000 ms no cliente sob carga paralela, incluindo F2-18 / `RegisterPage`.
- Empresas antigas sem dados comerciais ficam bloqueadas para operação, como aprovado.

---

## 17. Divergências da especificação

1. **F5-D01:** a excepção omite `TRIAL_EXPIRED`. Fase 0 mais estreita; desenho comercial trata o pós-teste sem pagamento como suspensão financeira após tolerância. Não altera datas do trial.
2. Relatório de implementação apresenta essa neutralização como regra fechada. A Fase 0 não a formula assim.
3. Fase 0: excepção válida se `evaluatedAt < expiresAt`. Implementação: `startsAt <= now < expiresAt`. Compatível quando `startsAt` é o instante da concessão.
4. Pedido de 7 dias que ultrapassa `cancelEffectiveAt` é recusado por inteiro, em vez de ser limitado à data efectiva. Cumpre «não pode ultrapassar»; o administrador pode repetir com menos dias.
5. Concessão repetida sequencial devolve 409, não o mesmo documento. A especificação pede nova justificação para nova autorização, não replay.

Não se classificou como defeito a autorização do OWNER por escolha de operação, nem a higiene de expiração durante bloqueio comercial: ambas estão no contrato aprovado.

---

## 18. Classificação final

**B — VALIDADA COM RESSALVAS.**

A implementação cumpre o núcleo da Fase 5 no código inspeccionado. As ressalvas que impedem A são: concorrência demonstrada das excepções financeiras; divergência `TRIAL_EXPIRED`; testes de rotas e de cancelamento público incompletos; suites completas desta auditoria com um timeout cada; interface autenticada não verificada no browser.

Não há evidência suficiente para C: não se demonstrou bypass de suspensão administrativa, restauro indevido de staff, cancelamento público de empresa eliminada, nem dependência do lease de 55 segundos para o bloqueio financeiro.

---

## 19. Recomendação

**APTA PARA COMMIT COM RESSALVAS DOCUMENTADAS.**

O commit, se vier a ser autorizado, deve deixar registados F5-C01, F5-D01, F5-T01, F5-T02, os timeouts das suites e a ausência de verificação autenticada no browser. Esta auditoria não autoriza o commit por si só. A Fase 6 permanece fora de âmbito.

Nenhuma correcção foi feita. Nenhum commit, push ou merge foi executado. `develop` permanece em `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`.
