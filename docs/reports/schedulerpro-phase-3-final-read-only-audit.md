# Auditoria final independente da Fase 3 — Gestão operacional

**Data:** 23/12/2026  
**Tipo:** Auditoria read-only. Sem correcções de código, testes ou configuração.  
**Branch:** `feature/platform-phase-3-operational-management`  
**HEAD:** `dd1f5d191a8f4a368c293215727c1750bb3ee6d3`  
**Git write:** não executado.

A Fase 4 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

A classificação A não se aplica. Os fluxos críticos da Fase 3 estão coerentes com o código e com os testes de integração, mas permanecem limitações materiais: a reactivação ainda não avalia bloqueios independentes persistidos; os fluxos autenticados não foram exercidos no browser; a desactivação HTTP de funcionário continua bloqueada com a empresa inactiva; e as suites já falharam por timeout, F2-18 e CDB-02 em execuções anteriores, apesar da execução actual ter passado.

---

## 1. Resumo executivo

A correcção controlada tratou os achados F3-A01 a F3-A13 no âmbito da Fase 3. A leitura directa do código confirma:

- o ciclo de pedidos operacionais (OWNER pede, administrador decide, pendente não altera `isActive`);
- a excepção estreita de notificações para o OWNER com empresa inactiva;
- a revalidação transaccional antes de aprovar;
- a distinção de actor na auditoria;
- a fila administrativa com motivo e assinatura;
- o tratamento de erros do dashboard.

Os testes Mongo da Fase 3 exercem rotas reais e persistência real. Os testes de interface usam API mockada. Os testes do gancho `hasIndependentBlock=true` usam `spy` e não demonstram bloqueios persistidos.

Nesta auditoria, typecheck e suites completas passaram. Isso não basta para A.

**Recomendação:** apta para decisão de commit, com as ressalvas desta auditoria conhecidas. A decisão de commit, push, merge ou Fase 4 pertence ao utilizador.

---

## 2. Estado Git

Checkpoint no início da auditoria:

| Item | Valor confirmado |
|------|------------------|
| Branch | `feature/platform-phase-3-operational-management` |
| HEAD | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `origin/develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| Último commit | `dd1f5d1 Implementa o registo, a aprovação e o início do trial da Fase 2.` |
| Commit da Fase 3 | nenhum |
| Staged | nenhum |

A working tree contém o trabalho não commitado das Fases 3 e da correcção. As Fases 1 e 2 já estão em `develop`/`HEAD`.

Ficheiros modificados rastreados: 38, incluindo cliente, servidor e testes listados em `git status`.

Ficheiros untracked no início:

- `docs/tasks/schedulerpro-phase-3-operational-management.md`
- `server/src/modules/companies/controllers/CompanyOperationRequestController.ts`
- `server/src/modules/companies/validators/operation-request.validator.ts`
- `server/src/modules/platform/controllers/PlatformOperationRequestController.ts`
- `server/src/modules/platform/models/OperationRequest.model.ts`
- `server/src/modules/platform/services/IndependentOperationalBlockService.ts`
- `server/src/modules/platform/services/OperationRequestService.ts`
- `server/src/modules/platform/services/OperationalNotificationService.ts`
- `server/src/modules/platform/validators/operation-request-decision.validator.ts`
- `server/tests/integration/platform/phase-3-operational-management.mongo.test.ts`

Existe `stash@{0}: On develop: wip-fe-audit-wave`. Não foi aplicado nem alterado.

O estado coincide com o esperado. A única alteração desta auditoria é este relatório.

---

## 3. Fontes consultadas e documentos em falta

Consultados:

- `docs/reports/schedulerpro-platform-administration-commercial-design.md` — especificação comercial, secções 5, 6, 12 e 19.
- `docs/reports/schedulerpro-phase-0-technical-design.md`
- `docs/tasks/schedulerpro-phase-1-foundations-corrections.md`
- `docs/tasks/schedulerpro-phase-2-registration-approval-trial.md`
- `docs/tasks/schedulerpro-phase-3-operational-management.md`
- Código e testes das Fases 1, 2 e 3 citados abaixo.

Em falta:

- O plano técnico consolidado de 21/12/2026 não existe como ficheiro próprio. A especificação e a Fase 0 já o declaram. A ordem das fases foi lida na secção 19 da especificação.

Não foi inventado conteúdo para o plano em falta.

---

## 4. Verificação dos achados F3-A01 a F3-A13

### F3-A01 — Bloqueios independentes

**Estado:** documentado; dependência da Fase 5.  
**Evidência:** `IndependentOperationalBlockService.hasIndependentBlock` devolve sempre `false`. Não há modelo de suspensão financeira, suspensão administrativa ou cancelamento. `CompanyAccessPolicy` existe em `server/src/modules/platform/services/CompanyAccessPolicy.ts` e não é importada por rotas nem por `OperationRequestService`.  
**Ficheiros:** `IndependentOperationalBlockService.ts`, `CompanyService.applyOperationalReactivation`.  
**Testes:** o teste Mongo `"o gancho simulado de bloqueio independente impede o restauro de funcionários"` usa `vi.spyOn(...).mockResolvedValue(true)`.  
**Risco residual:** a reactivação aprovada volta a pôr `isActive: true`. Enquanto os bloqueios independentes não existirem, não há marca persistida para preservar. Quando existirem, a Fase 5 terá de impedir o acesso efectivo mesmo com `isActive: true`. Risco imediato limitado porque esses bloqueios ainda não podem ser gravados.

### F3-A02 — Testes com spy

**Estado:** documentado.  
**Evidência:** o relatório da Fase 3 e os nomes dos testes descrevem o gancho simulado. O teste unitário `"não restaura funcionários quando o gancho simulado de bloqueio independente está activo"` mocka o serviço.  
**Risco residual:** um leitor apressado ainda pode confundir o spy com integração persistida. O relatório actual distingue os dois.

### F3-A03 — Persistência de notificações

**Estado:** evidência de integração suficiente para o contrato actual, com lacunas de conteúdo.  
**Evidência:** testes Mongo reais:

- `"persiste notificação do OWNER e da plataforma após a submissão"` lê `Notification` e `PlatformNotification` após `POST` real.
- `"persiste notificações do OWNER após a aprovação"` conta tipos `OPERATION_REQUEST_APPROVED` e `OPERATIONAL_DEACTIVATION_APPLIED`.
- `"persiste notificação do OWNER após a rejeição"` confirma título e ausência de desactivação aplicada.
- `"falha de notificação não desfaz a decisão persistida..."` usa `spy` em `notifyDecision`.

**Lacunas:** os testes de aprovação não afirmam o texto da mensagem. A idempotência demonstrada é a da notificação de plataforma (`notifyActiveAdministrators` duas vezes). A notificação interna do tenant não tem índice único.  
**Risco residual:** conteúdo da mensagem de aprovação não está coberto por asserção; falha pós-commit está coberta por spy, não por falha real do repositório.

### F3-A04 — Notificações com empresa desactivada

**Estado:** correcção confirmada no código e nos testes.  
**Evidência:** `NotificationRoutes` usa `requireOperationalCompanyOrOwner`. O middleware autentica, carrega a empresa da sessão e só deixa passar OWNER quando `isActive` é falso. `GET /api/users` e `PATCH /api/users/:id/deactivate` continuam com `requireOperationalCompany`.  
**Testes:**

- Mongo: OWNER lista `/api/notifications` com empresa activa e depois inactiva; `/api/users` e desactivação HTTP de staff devolvem 403.
- Rotas mockadas: OWNER inactivo 200; ADMIN/MANAGER/EMPLOYEE inactivos 403; CLIENT 403.
- Middleware unitário: OWNER passa; ADMIN é bloqueado.

**Lacunas:** o teste Mongo não cobre `unread-count` nem `mark as read` com empresa inactiva. O teste de isolamento lista as notificações da empresa B e verifica que não aparece o tipo submetido pela empresa A; não tenta marcar como lida uma notificação da empresa A. O isolamento de leitura está no serviço, que usa `companyId` e `userId` da sessão.  
**Risco residual:** baixo para consulta; cobertura incompleta das restantes rotas de notificação com empresa inactiva.

### F3-A05 — Fila administrativa

**Estado:** correcção confirmada na interface.  
**Evidência:** `PlatformHomePage` mostra Empresa, Tipo, Motivo, Data, OWNER, Estado actual, Assinatura e Acções. `displayOrDash` e `subscriptionStatusLabel` tratam ausência. A tabela usa `table-responsive`. A fila só carrega com `PLATFORM_OPERATION_REQUEST_REVIEW`. As rotas de decisão exigem essa permissão.  
**Testes:** `PlatformHomePage.test.tsx` com API mockada, incluindo motivo presente e assinatura nula. O teste Mongo confirma que a API devolve `reason` e `subscriptionStatus`.  
**Lacuna:** a fila não tem coluna própria para o estado do pedido; o título diz que os pedidos estão pendentes e a API é chamada com `status=pending`.  
**Risco residual:** a UI não foi vista autenticada no browser.

### F3-A06 — Decisões desactualizadas

**Estado:** correcção confirmada.  
**Evidência:** `OperationRequestService.decide` corre dentro de `withCompanyLifecycleTransaction`. Na aprovação, lê a empresa com a sessão, exige `deactivate` + `isActive===true` ou `reactivate` + `isActive===false`, e só depois faz `findOneAndUpdate` `pending → approved|rejected` e aplica a operação. Pedido incompatível: `OPERATION_REQUEST_STALE`, 409. A rejeição de pedido desactualizado é permitida e não altera `isActive`.  
**Testes Mongo:** desactivação já inactiva; reactivação já activa; rejeição após mudança de estado; `Promise.all` concorrente.  
**Risco residual:** a revalidação está no serviço, não num repositório dedicado. A transacção e a actualização condicional são a protecção efectiva.

### F3-A07 — Concorrência

**Estado:** evidência suficiente de concorrência HTTP real.  
**Evidência:** o teste `"duas decisões concorrentes aplicam uma única transição"` dispara `approve` e `reject` com `Promise.all` sobre o mesmo pedido persistido, sem serializar as decisões. Exige um 200 e um 409, estado final coerente de pedido/empresa/staff e um único registo de auditoria de decisão.  
**Risco residual:** uma única corrida não prova todas as intercalações possíveis. Não há serialização artificial no teste.

### F3-A08 — Desactivação individual

**Estado:** comportamento actual preservado e documentado.  
**Evidência:** `UserRoutes` `PATCH /:id/deactivate` monta `requireOperationalCompany`. `UserRepository.deactivate` grava `{ isActive: false, companyDeactivationSuspended: false }`. O teste de staff chama o repositório, não a rota HTTP, durante a empresa inactiva. O teste de notificações confirma 403 na rota HTTP com empresa inactiva.  
**Risco residual:** com a empresa já inactiva, o OWNER não consegue desactivar um funcionário por HTTP. A limpeza da marca só está demonstrada no repositório.

### F3-A09 — Interface e confirmação

**Estado:** correcção confirmada na UI e nos testes mockados.  
**Evidência:** `operationRequestStatusLabel` apresenta Pendente, Aprovado e Rejeitado. Pedir reactivação abre modal de confirmação. Cancelar não chama a API.  
**Testes:** `CompanyPage.test.tsx`.  
**Risco residual:** fluxo autenticado não visto no browser.

### F3-A10 — Validação

**Estado:** correcção confirmada.  
**Evidência:** submissão e decisão limitam `reason` a 500. `listForPlatform` e o validador de query recusam estado inválido com 400. O teste Mongo envia 501 caracteres e `status=unknown`.  
**Risco residual:** baixo.

### F3-A11 — Actor da auditoria

**Estado:** correcção confirmada.  
**Evidência:** submissão grava `actorKind: tenant_user` e `actorId` do OWNER. Decisão grava `actorKind: platform_administrator` e `actorId` do administrador. `actorId` já não tem `ref: PlatformAdministrator`. `actorKind` é opcional, default `null`, pelo que registos antigos continuam legíveis. O teste de auditoria compara os dois actores.  
**Risco residual:** registos anteriores à correcção ficam com `actorKind` nulo.

### F3-A12 — Dashboard administrativo

**Estado:** correcção confirmada nos testes mockados.  
**Evidência:** `loadDashboard` redirecciona só em 401. 403, 500 e rede mostram alerta e botão de nova tentativa. O retry de 500 volta a chamar `me()` e carrega a sessão.  
**Risco residual:** testes de UI mockados; browser autenticado não exercido.

### F3-A13 — Relatório

**Estado:** o relatório da Fase 3 foi actualizado e, nesta leitura, distingue spies, persistência, browser e resultados de suites. Esta auditoria reexecutou typecheck e suites completas.

---

## 5. Verificação funcional dos pedidos operacionais

| Requisito | Evidência no código | Evidência de teste |
|-----------|---------------------|--------------------|
| Só OWNER submete | `create` recusa outro `role`; rota exige `COMPANY_OPERATION_REQUEST`, só no OWNER em `rbac.ts` | Mongo: ADMIN/MANAGER/EMPLOYEE 403 |
| Um pendente por empresa e tipo | índice único parcial `{ companyId, type }` com `status: pending` | duplicado 409 |
| Pendente não altera `isActive` | `create` só grava o pedido | Mongo desactivação e reactivação |
| Rejeição não altera disponibilidade | `decide` só aplica operação se `approve` | Mongo reject |
| Aprovar desactivação | `applyOperationalDeactivation` + suspensão de staff elegível | Mongo approve + staff |
| Aprovar reactivação remove só o impedimento operacional | `applyOperationalReactivation`; gancho independente hoje `false` | Mongo restore selectivo |
| OWNER permanece activo | suspensão exclui OWNER | Mongo staff |
| Assinatura intacta | decisão não altera `Subscription` | Mongo `trialing` após aprovação |
| Primeira activação | `TrialStartService` põe `company.isActive = true`; `CompanyService.activate` devolve 403 | Fase 2: activação directa 403 antes do trial |
| Isolamento | `companyId` da sessão; `:id` diferente → 404 | Mongo empresas A/B |
| 401/403/404 | sessão de plataforma vs tenant; permissão; tenant alheio | 401 OWNER a decidir; 403 sem permissão; 404 cruzado |

A primeira activação continua no `TrialStartService`. Empresas sem snapshot comercial são tratadas como já activáveis operacionalmente (`hasCompletedFirstActivation` devolve `true` se faltar país/aprovação).

---

## 6. Notificações e auditoria

Notificações internas: `OperationalNotificationService.notifyOwner` grava no OWNER da empresa. Plataforma: `PlatformNotificationService.notifyActiveAdministrators` com índice único por destinatário, evento e marco.

Auditoria ocorre depois do commit, em `safeAudit`. Falha de auditoria ou notificação não reverte a decisão. Isso está no código e no teste com spy de `notifyDecision`.

A consulta de notificações com empresa inactiva está limitada ao OWNER e às rotas `/api/notifications`. Não reabre utilizadores, serviços ou agenda.

---

## 7. Autorização e isolamento multi-tenant

- Tenant: cookie `accessToken`. Plataforma: cookie `platformAccessToken`. `auth.middleware` lê só o cookie de tenant. `requirePlatformAdmin` lê só o cookie de plataforma.
- Testes de fundações: cookie de plataforma não autentica tenant e o inverso também falha.
- Pedidos de outra empresa: 404.
- Decisão com cookie de OWNER: 401.
- Administrador sem `PLATFORM_OPERATION_REQUEST_REVIEW`: 403.
- Notificações: `companyId`/`userId` vêm da sessão, não da query.

Não foi encontrado bypass da excepção de notificações para módulos operacionais.

---

## 8. Preservação das Fases 1 e 2

Confirmado por leitura e pela suite actual:

- autenticação de plataforma separada, MFA TOTP no login e na activação;
- bootstrap do primeiro administrador por comando de servidor;
- registo público cria Company + OWNER na mesma transacção (`AuthService.register`);
- aprovação/rejeição e confirmação de e-mail;
- trial de 30 dias civis, uma vez, no `TrialStartService`;
- extensão até 15 dias por acto e 30 no total;
- activação directa recusada;
- empresas antigas sem snapshot comercial não iniciam trial automaticamente.

A suite da Fase 2 passou dentro da suite completa desta auditoria. Não foi encontrada regressão introduzida pela Fase 3 nesses fluxos.

---

## 9. Resultados dos testes

Executados nesta auditoria, sem alterar timeouts, testes ou código.

| Comando | Resultado |
|---------|-----------|
| `server`: `npm run typecheck` (`tsc --noEmit`) | passou |
| `client`: `npm run typecheck` (`tsc -b --noEmit`) | passou |
| `server`: `npm test` | **133 ficheiros, 1663 testes, passou** |
| `client`: `npm test` | **151 ficheiros, 1722 testes, passou** |

Pesquisa de `.only(` e `.skip(` em `*.ts`/`*.tsx`: nenhuma ocorrência.

Os números coincidem com o relatório da correcção. A execução actual da suite completa do servidor não reproduziu CDB-02. A execução actual da suite completa do cliente não reproduziu F2-18 nem timeouts.

Continuam relevantes, porque já ocorreram:

- CDB-02: `company-delete-booking-concurrency.mongo.test.ts` espera `AppError` 409; sob conflito pode surgir `WriteConflict` (`MongoServerError`, código 112). `withCompanyLifecycleTransaction` tenta de novo o código 112; se esgotar, o erro Mongo pode chegar ao teste. Na correcção, a suite falhou uma vez, o ficheiro isolado passou 13/13 e a suite seguinte passou.
- Timeouts de 5000 ms em testes Mongo e de UI sob carga.
- F2-18: `RegisterPage` pode falhar à espera de `Criando conta...`.

Uma execução isolada não substitui a suite completa. Nesta auditoria, as suites completas passaram; as falhas históricas permanecem como instabilidade conhecida.

---

## 10. Limitações do browser

Verificado sem autenticação, em `http://localhost:5173`:

- `/company` redirecciona para `/login`.
- `/platform` redirecciona para `/platform/login`, com Email, Palavra-passe, Código TOTP e Entrar.

Não havia sessão OWNER nem sessão de administrador global. Não foram criadas credenciais nem alterado o MFA.

Os fluxos autenticados de pedido, decisão, fila, notificações e dashboard **não foram validados no browser**.

---

## 11. Riscos remanescentes

1. **Fase 5.** Reactivação operacional não avalia bloqueios financeiros, administrativos ou comerciais reais. `hasIndependentBlock` é um gancho vazio.
2. **Autorização efectiva.** `CompanyAccessPolicy` não está ligada. A disponibilidade continua centrada em `Company.isActive`.
3. **HTTP de funcionários.** Com empresa inactiva, a desactivação individual por rota está bloqueada.
4. **Browser autenticado.** Não exercido.
5. **Instabilidade de suites.** Timeouts de 5000 ms, F2-18 e CDB-02/`WriteConflict`.
6. **Cobertura parcial.** Mensagens de aprovação, rotas de notificação além da listagem com empresa inactiva, e tentativa de marcar notificação alheia.
7. **Fila administrativa.** Estado do pedido implícito pelo filtro `pending`, sem coluna própria.
8. **Auditoria histórica.** Registos antigos sem `actorKind`.

Nenhum destes pontos, isoladamente, mostrou falha de autorização, isolamento ou dupla aplicação de decisão nos testes executados.

---

## 12. Classificação final

**B — VALIDADA COM RESSALVAS.**

A funcionalidade principal da Fase 3 está correcta no código e nos testes de integração. As correcções F3-A03 a F3-A07 e F3-A09 a F3-A12 estão presentes. F3-A01, F3-A02 e F3-A08 estão documentados como limitação ou dependência, não como protecção já completa.

A não se atribui: faltam bloqueios independentes reais, falta evidência de browser autenticado, e a evidência de suites é boa nesta execução mas historicamente instável.

C não se aplica: não foi encontrada falha crítica de autorização, isolamento, consistência da decisão ou regressão das Fases 1 e 2.

---

## 13. Recomendação

**Apta para decisão de commit**, com as ressalvas desta auditoria.

Não fazer commit, push, merge nem iniciar a Fase 4 sem autorização explícita do utilizador.
