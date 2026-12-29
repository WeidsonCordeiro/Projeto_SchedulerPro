# Fase 3 — Gestão operacional

**Data:** 23/12/2026  
**Tipo:** Relatório de implementação e correcção controlada.  
**Branch:** `feature/platform-phase-3-operational-management`  
**HEAD:** `dd1f5d191a8f4a368c293215727c1750bb3ee6d3`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 4 não foi iniciada.

**Classificação após a correcção:** **B — VALIDADA COM RESSALVAS.**

A classificação A não se aplica: a reactivação ainda não avalia bloqueios financeiros, administrativos ou comerciais persistidos (Fase 5); o fluxo autenticado de OWNER e administrador global não foi exercido no browser; as rotas HTTP de utilizadores continuam a exigir empresa operacional.

---

## A. Estado Git antes da implementação

Checkpoint executado antes de qualquer alteração de código.

| Item | Valor confirmado |
|------|------------------|
| Branch inicial | `develop` |
| HEAD completo | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `origin/develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| Working tree | limpa |
| Staged | nenhum |
| Untracked | nenhum |

A referência histórica da Fase 2 (`feature/platform-phase-2-registration-approval-trial` em `a5e9043cf4daaae16f9f1848dd6ad59b6ebbef72`, working tree suja) já não correspondia ao estado real. A Fase 2 estava commitada e enviada para `develop` em `dd1f5d1` (`Implementa o registo, a aprovação e o início do trial da Fase 2.`).

O relatório `docs/tasks/schedulerpro-phase-2-registration-approval-trial.md` estava presente, incluindo a secção L de pontos de atenção.

Não havia alterações por documentar das Fases 1 e 2. Com a working tree limpa, foi criada a branch `feature/platform-phase-3-operational-management` a partir de `develop`. `develop` permaneceu em `dd1f5d1`.

O plano técnico consolidado de 21/12/2026 continua sem ficheiro próprio no repositório. A ordem das fases foi lida na secção 19 da especificação comercial e no relatório da Fase 0.

### Checkpoint da correcção controlada

Antes de alterar ficheiros nesta correcção:

| Item | Valor confirmado |
|------|------------------|
| Branch | `feature/platform-phase-3-operational-management` |
| HEAD | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `origin/develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| Commit da Fase 3 | nenhum |
| Working tree | alterações da Fase 3 por commitar |

O contexto da tarefa mencionava alterações das Fases 1, 2 e 3 na working tree. No estado real, as Fases 1 e 2 já estavam em `develop`/`HEAD` (`dd1f5d1`). A working tree continha apenas o trabalho da Fase 3, que foi preservado.

---

## B. Diagnóstico técnico inicial

Fontes lidas: especificação comercial, relatório da Fase 0, relatório da Fase 2, auditorias de Company Management.

Estado encontrado no código:

1. **Desactivação directa.** `PATCH /api/companies/:id/deactivate` exigia `COMPANY_DEACTIVATE` (OWNER), empresa operacional, e chamava `CompanyService.deactivate`. A empresa passava a `isActive: false` e o staff activo, excepto OWNER, era suspenso com `companyDeactivationSuspended: true`.
2. **Reactivação directa.** `PATCH /api/companies/:id/activate` exigia `COMPANY_ACTIVATE` (OWNER). Depois da Fase 2, a primeira activação comercial já estava bloqueada; após o trial, o OWNER ainda reactivava directamente.
3. **Funcionários.** `suspendActiveNonOwnerStaffForCompanyDeactivation` só marca quem estava activo. `restoreUsersSuspendedByCompanyDeactivation` restaura só quem tem a marca. `UserRepository.deactivate` gravava apenas `isActive: false` e **não limpava** `companyDeactivationSuspended`. Uma desactivação individual posterior à suspensão operacional podia ser desfeita na reactivação da empresa.
4. **OWNER e ADMIN.** OWNER tinha lifecycle completo. ADMIN lia e actualizava a empresa, sem activar/desactivar. MANAGER e EMPLOYEE não tinham permissões de empresa.
5. **Administrador global.** Sessão, cookie e middleware próprios. Não pertence ao enum `Role` do tenant. `PLATFORM_OPERATION_REQUEST_REVIEW` já existia e ainda não tinha rotas.
6. **Notificações e auditoria.** Tenant usa `notifications` + Resend. Plataforma usa `platform_notifications`. Auditoria em `PlatformAudit`.
7. **`OperationRequest`.** Não existia.
8. **Bloqueios independentes.** Suspensão financeira, suspensão administrativa e cancelamento ainda não têm modelo. `CompanyAccessPolicy` existe e não está ligada às APIs. Isso pertence à Fase 5.

A desactivação individual de funcionário por HTTP continua a exigir empresa operacional. O cenário de sobreposição durante a empresa já inactiva foi confirmado e testado no repositório/serviço, que é o ponto em que a marca precisa de ser limpa.

---

## C. Regras funcionais aplicadas

- O OWNER deixou de activar e desactivar directamente a empresa.
- Só o OWNER da própria empresa cria e consulta pedidos de desactivação ou reactivação.
- ADMIN, MANAGER e EMPLOYEE não criam esses pedidos.
- O pedido nasce `pending` e **não** altera `Company.isActive`.
- A decisão cabe ao administrador global com `PLATFORM_OPERATION_REQUEST_REVIEW`.
- O OWNER não decide o próprio pedido. As rotas de decisão usam a sessão de plataforma.
- Aprovar desactivação torna a empresa operacionalmente inactiva, suspende o staff elegível e **não** cancela a assinatura.
- Rejeitar não altera a disponibilidade.
- Aprovar reactivação remove só o impedimento operacional. Não remove bloqueios independentes, quando existirem.
- Funcionário já inactivo permanece inactivo.
- Funcionário desactivado individualmente, mesmo depois da suspensão operacional, permanece inactivo porque a desactivação individual limpa `companyDeactivationSuspended`.
- Só quem tem a marca operacional é restaurado, e só se o gancho de bloqueio independente o permitir.
- O OWNER permanece activo.
- A primeira activação comercial continua automática no início do trial. Empresa ainda sem essa activação não pode pedir reactivação operacional.
- Não há eliminação automática de empresas ou dados.
- Com a empresa operacionalmente inactiva, o OWNER consulta e marca as próprias notificações. Os restantes módulos operacionais permanecem bloqueados.

---

## D. Decisões arquitecturais

1. Reutilizar o mecanismo actual de `isActive` + `companyDeactivationSuspended` para a desactivação operacional, como a especificação autoriza.
2. Criar `OperationRequest` porque o modelo ainda não existia. Índice único parcial: um `pending` por `{ companyId, type }`.
3. Recusar `CompanyService.activate` / `deactivate` no tenant com 403. As rotas antigas mantêm-se para clientes antigos receberem recusa explícita, não 404.
4. A decisão corre numa transacção de lifecycle: revalidação do estado operacional, actualização condicional `pending → approved|rejected` e, se aprovada, aplicação operacional.
5. Auditoria e notificação ocorrem depois do commit. Falha posterior é registada em log e **não** transforma a decisão persistida em erro HTTP.
6. `IndependentOperationalBlockService.hasIndependentBlock` devolve sempre `false` até existirem os modelos da Fase 5. O restauro de staff consulta esse ponto. Os testes que simulam o gancho **não** comprovam bloqueios persistidos.
7. Não ligar `CompanyAccessPolicy` nesta fase.
8. Não acrescentar o administrador global ao enum `Role`.
9. Permissão nova de tenant: `COMPANY_OPERATION_REQUEST`, só no OWNER.
10. Empresas antigas sem snapshot comercial continuam a ser tratadas como já tendo concluído a primeira activação, para o pedido operacional ser possível. A activação directa continua recusada.
11. `PlatformAudit.actorKind` distingue `tenant_user` de `platform_administrator`. `actorId` deixou de referenciar só `PlatformAdministrator`. Registos antigos sem `actorKind` permanecem válidos.

---

## E. Ficheiros criados

- `server/src/modules/platform/models/OperationRequest.model.ts`
- `server/src/modules/platform/services/OperationRequestService.ts`
- `server/src/modules/platform/services/OperationalNotificationService.ts`
- `server/src/modules/platform/services/IndependentOperationalBlockService.ts`
- `server/src/modules/platform/controllers/PlatformOperationRequestController.ts`
- `server/src/modules/platform/validators/operation-request-decision.validator.ts`
- `server/src/modules/companies/controllers/CompanyOperationRequestController.ts`
- `server/src/modules/companies/validators/operation-request.validator.ts`
- `server/tests/integration/platform/phase-3-operational-management.mongo.test.ts`
- `docs/tasks/schedulerpro-phase-3-operational-management.md`

---

## F. Ficheiros alterados

Backend:

- `server/src/constants/platform.ts`
- `server/src/constants/permissions.ts`
- `server/src/constants/rbac.ts`
- `server/src/constants/http-messages.ts`
- `server/src/middlewares/require-operational-company.middleware.ts`
- `server/src/modules/companies/services/CompanyService.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/models/PlatformAudit.model.ts`
- `server/src/modules/platform/services/PlatformAuditService.ts`
- `server/src/modules/users/repositories/UserRepository.ts`
- `server/src/modules/notifications/index.ts`
- `server/src/modules/notifications/routes/NotificationRoutes.ts`
- `server/src/modules/notifications/services/NotificationDispatcher.ts`

Frontend:

- `client/src/api/endpoints/company.api.ts`
- `client/src/api/endpoints/platform.api.ts`
- `client/src/types/company.ts`
- `client/src/types/notification.ts`
- `client/src/config/companyPermissions.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`

Testes actualizados:

- `server/tests/unit/companies/CompanyService.lifecycle.test.ts`
- `server/tests/unit/companies/CompanyService.behavior.test.ts`
- `server/tests/unit/companies/CompanyService.isolation.test.ts`
- `server/tests/unit/companies/CompanyRoutes.lifecycle-rbac.test.ts`
- `server/tests/unit/repositories/soft-delete.test.ts`
- `server/tests/unit/middlewares/require-operational-company.middleware.test.ts`
- `server/tests/integration/platform/phase-2-registration-trial.mongo.test.ts`
- `server/tests/integration/routes/notification.routes.test.ts`
- `server/tests/integration/routes/object-id.routes.test.ts`
- `server/tests/integration/users/create-user.route.test.ts`
- `server/tests/unit/companies/company-logo.routes.test.ts`
- `server/tests/unit/users/user-photo.routes.test.ts`
- `server/tests/unit/clients/client-photo.routes.test.ts`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/company/CompanyPage.logo.test.tsx`
- `client/src/api/endpoints/company.api.test.ts`
- `client/src/pages/platform/PlatformHomePage.test.tsx`

`NotificationDispatcher` passou a aceitar o enum alargado sem tratar os tipos operacionais como eventos de agendamento. Os tipos novos são persistidos directamente pelo serviço operacional.

---

## G. Endpoints e contratos implementados

### Tenant

`GET /api/companies/:id/operation-requests`  
Auth tenant, `COMPANY_OPERATION_REQUEST`. Isolamento: `:id` tem de coincidir com o `companyId` da sessão; caso contrário 404.

`POST /api/companies/:id/operation-requests`  
Body: `{ type: "deactivate" | "reactivate", reason?: string }`  
201 com o pedido `pending`. 409 se já existir pendente do mesmo tipo. 403 se a primeira activação comercial ainda não ocorreu, ou se o tipo for incompatível com `isActive`. `reason` opcional, máximo 500 caracteres.

`GET /api/notifications`, `GET /api/notifications/unread-count`, `PATCH /api/notifications/read-all`, `PATCH /api/notifications/:id/read`  
Com empresa inactiva, só o OWNER autenticado acede. ADMIN, MANAGER e EMPLOYEE continuam bloqueados por empresa inactiva. CLIENT continua sem acesso.

`PATCH /api/companies/:id/activate` e `PATCH /api/companies/:id/deactivate`  
Passam a responder 403: a alteração operacional faz-se por pedido.

### Plataforma

`GET /api/platform/operation-requests?status=pending`  
Sessão de plataforma, `PLATFORM_OPERATION_REQUEST_REVIEW`. Cada item inclui empresa, OWNER, estado operacional, motivo e estado da assinatura quando existir. `status` inválido devolve 400.

`POST /api/platform/operation-requests/:requestId/approve`  
`POST /api/platform/operation-requests/:requestId/reject`  
Body opcional: `{ reason?: string }`, máximo 500 caracteres.  
Decisão duplicada ou concorrente: 409.  
Aprovação incompatível com o estado actual da empresa: 409 `OPERATION_REQUEST_STALE`. O pedido permanece `pending` e pode ser rejeitado.

Contrato do pedido: `id`, `companyId`, `type`, `status`, `requestedBy`, `reason`, `decidedBy`, `decidedAt`, `decisionReason`, `createdAt`, `updatedAt`.

---

## H. Alterações de frontend

`CompanyPage`:

- remove os botões de desactivar e reactivar directamente;
- OWNER vê **Pedir desactivação** ou **Pedir reactivação**, conforme o estado;
- ambos os pedidos pedem confirmação antes do envio;
- o pedido pendente mostra aviso e a empresa mantém o estado actual (`Ativa` / `Inativa`);
- os estados `pending`, `approved` e `rejected` aparecem como Pendente, Aprovado e Rejeitado;
- pedidos incompatíveis ou já pendentes do mesmo tipo ficam ocultos;
- empresa ainda sem primeira activação comercial continua a mostrar a espera automática, sem pedido manual.

`PlatformHomePage`:

- fila **Pedidos operacionais pendentes**, visível só com `PLATFORM_OPERATION_REQUEST_REVIEW`;
- mostra empresa, tipo, motivo, data, OWNER, estado actual e assinatura;
- valores ausentes aparecem como `—`;
- Aprovar / Rejeitar com observação limitada a 500 caracteres;
- a fila recarrega depois da decisão;
- 401 redirecciona para `/platform/login`;
- 403, 500 e falha de rede mostram erro e permitem nova tentativa.

Sem Tailwind, sem redesign geral. React, TypeScript e Bootstrap mantidos.

Verificação no browser nesta correcção: `/company` sem sessão redirecciona para `/login`; `/platform` sem sessão administrativa redirecciona para `/platform/login`. Não havia sessão OWNER nem sessão de administrador global disponível, pelo que o fluxo autenticado de pedido, decisão, fila e notificações foi validado pelos testes, não por clique autenticado no browser.

---

## I. Notificações e auditoria

Notificações:

- pedido submetido: administradores activos (`OPERATION_REQUEST_SUBMITTED`) e OWNER (notificação interna + e-mail);
- pedido aprovado / rejeitado: administradores e OWNER;
- desactivação operacional efectivada e reactivação operacional efectivada: OWNER.

A falha de e-mail é registada e não desfaz a persistência. A falha de notificação depois da decisão também não altera a resposta de sucesso da decisão.

A notificação de plataforma é idempotente para o mesmo `{ recipient, eventType, milestoneKey }`. A notificação interna do tenant não tem índice único equivalente; a idempotência HTTP vem da recusa da segunda decisão.

Auditoria (`PlatformAudit`):

- `OPERATION_REQUEST_SUBMITTED` com `actorKind: tenant_user` e `actorId` do OWNER;
- `OPERATION_REQUEST_APPROVED` / `OPERATION_REQUEST_REJECTED` com `actorKind: platform_administrator` e `actorId` do administrador.

Não são registados tokens, palavras-passe nem segredos.

---

## J. Correcção dos achados F3-A01 a F3-A13

| Achado | Estado | Justificação |
|--------|--------|--------------|
| F3-A01 | Documentado; dependência da Fase 5 | `hasIndependentBlock` continua a devolver `false`. Não foram implementados bloqueios financeiros, administrativos ou comerciais. |
| F3-A02 | Documentado | Os testes com `spy`/`mockResolvedValue(true)` validam só o gancho. Não comprovam integração com bloqueios persistidos. |
| F3-A03 | Corrigido | Testes de integração confirmam persistência após submissão, aprovação e rejeição, destinatário OWNER, falha após commit e idempotência da notificação de plataforma. |
| F3-A04 | Corrigido | Excepção estreita `requireOperationalCompanyOrOwner` nas rotas de notificações. Módulos operacionais continuam bloqueados. |
| F3-A05 | Corrigido | A fila administrativa mostra motivo e estado da assinatura, com `—` quando faltam. |
| F3-A06 | Corrigido | A aprovação revalida `isActive` dentro da transacção. Pedido desactualizado: 409 e permanece `pending`. Rejeição continua permitida para fechar o pedido. |
| F3-A07 | Corrigido | Teste com `Promise.all` em aprovação e rejeição concorrentes. Só uma decisão aplica a transição. |
| F3-A08 | Mantido e documentado | A desactivação HTTP de utilizador continua a exigir empresa operacional. Não foi aberta excepção. A limpeza da marca permanece testada no repositório. |
| F3-A09 | Corrigido | Estados em português. Confirmação antes do pedido de reactivação, sem alterar o fluxo de negócio. |
| F3-A10 | Corrigido | `reason` da decisão: máximo 500, como na submissão. `status` inválido: 400. |
| F3-A11 | Corrigido | `actorKind` distingue OWNER e administrador. `actorId` já não assume `PlatformAdministrator`. |
| F3-A12 | Corrigido | Só 401 redirecciona para login. 403, 500 e rede mostram erro e retry. |
| F3-A13 | Corrigido | Este relatório passa a distinguir testes persistidos, spies, browser e resultados reais. |

F3-A14 e F3-A15 permaneceram informativos: a primeira activação continua no `TrialStartService` e as rotas directas continuam a recusar.

---

## K. Testes executados e resultados

Typecheck:

- `server`: `tsc --noEmit` passou.
- `client`: `tsc -b --noEmit` passou.

Não houve `.skip`, `.only` nem aumento de timeout.

### Testes específicos da correcção

1. `CompanyPage` + `PlatformHomePage`: 47/47 passou.
2. Rotas de notificação, middleware operacional, lifecycle, ObjectId, create-user e Fase 2: 53/53 passou.
3. Fase 3 isolada, primeira execução após as correcções: 16/23. Sete falhas por 429 em `POST /auth/login` (limite 20). O helper passou a autenticar pelo `AuthService`, sem o rate limit HTTP. Segunda execução isolada: 23/23 passou.
4. Suite completa do servidor, primeira execução isolada: 133 ficheiros, 1661 testes, 2 falhas por timeout de 5000 ms (Fase 2 `impede o OWNER de activar empresa nova antes do trial`; Fase 3 teste combinado de notificações). O teste de notificações foi separado em três casos, sem aumentar timeout.
5. Fase 2 + Fase 3 isoladas: 48/48 passou.
6. Suite completa do servidor, segunda execução isolada: 133 ficheiros, 1663 testes, 1 falha CDB-02 (`WriteConflict` em vez de `AppError`).
7. CDB isolado: 13/13 passou.
8. Suite completa do servidor, terceira execução isolada: **133 ficheiros, 1663 testes, passou**.

### Suite do cliente

9. Suite completa do cliente, primeira execução isolada: 151 ficheiros, 1722 testes, 3 falhas: `RegisterPage` timezone (F2-18, `Criando conta...` já ausente), `RegisterPage` overflow com timeout de 5000 ms, `CompanyPage` delete 409 com timeout de 5000 ms.
10. Repetição conjunta `RegisterPage` + `CompanyPage`: `CompanyPage` 38/38 passou; `RegisterPage` 11/12, timeout em `shows server errors`.
11. `CompanyPage` isolado: **38/38 passou**.
12. `RegisterPage` isolado: **12/12 passou**.
13. Suite completa do cliente, segunda execução isolada: **151 ficheiros, 1722 testes, passou**.

### Distinção de evidência

Persistido em MongoDB, sem mock do resultado principal:

- pedidos, decisões, estado da empresa, staff, assinatura, auditoria, notificações internas e de plataforma;
- OWNER a consultar `/api/notifications` com empresa activa e inactiva;
- `/api/users` e `PATCH /api/users/:id/deactivate` a 403 com empresa inactiva;
- decisões concorrentes com `Promise.all`;
- aprovação recusada quando o estado operacional já mudou.

Simulado / mock:

- `hasIndependentBlock=true` por `spy` ou `mockResolvedValue`. Isto valida o gancho, não bloqueios persistidos.
- falha de `notifyDecision` por `spy`, para confirmar que a decisão já commitada não é revertida.
- testes de `PlatformHomePage` e `CompanyPage` com API mockada.

Não executado:

- fluxo autenticado no browser com OWNER ou administrador global.

---

## L. Riscos e limitações

- A autorização efectiva completa continua na Fase 5. Hoje a disponibilidade operacional ainda depende sobretudo de `Company.isActive` nas rotas operacionais.
- Os modelos de suspensão financeira e administrativa ainda não existem. A reactivação operacional **não avalia** bloqueios financeiros, administrativos ou comerciais reais. `hasIndependentBlock` devolve sempre `false`.
- Aprovar reactivação com o gancho simulado volta a pôr `isActive: true` e **não** restaura staff. Quando os bloqueios reais existirem, a Fase 5 terá de impedir o acesso efectivo mesmo com `isActive: true`.
- As rotas HTTP de desactivação individual de funcionário exigem empresa operacional. A limpeza da marca foi aplicada em `UserRepository.deactivate` e testada nesse nível. Com a empresa já inactiva, o OWNER não consegue desactivar um funcionário por HTTP.
- Não foi possível autenticar OWNER nem administrador global no browser nesta sessão.
- As suites completas continuam sensíveis a carga e a timeouts de 5000 ms, como já documentado em F2-18. CDB-02 continua a poder falhar com `WriteConflict` sob carga.

---

## M. Dívidas técnicas identificadas

- Ligar `CompanyAccessPolicy` e persistir suspensões financeira e administrativa: Fase 5.
- Completar o calendário de notificações comerciais: Fase 7.
- Rate limit de `POST /platform/activate` e `POST /auth/login` torna testes que autenticam muitas vezes frágeis. O limite de produção não foi alterado.
- `UserRepository.deactivate` ainda usa `{ new: true }`, padrão já existente no repositório.
- Pontos de atenção da Fase 2 (F1-06, F1-09, F1-11, F1-12, F1-13, checklist 19.1, F2-18) permanecem fora deste âmbito.

---

## N. Confirmação de que não foram iniciadas fases posteriores

Não foram implementados pagamentos, PriceBook, vagas de fundador, renovações, períodos pagos, suspensão financeira, tolerância, excepções financeiras, cancelamento comercial, reentrada, `CompanyAccessPolicy` completa, nem eliminação automática. As Fases 4 a 8 não foram iniciadas.

---

## O. Estado Git final

| Item | Valor |
|------|--------|
| Branch | `feature/platform-phase-3-operational-management` |
| HEAD | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| `develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` (inalterada) |
| `origin/develop` | `dd1f5d191a8f4a368c293215727c1750bb3ee6d3` |
| Commit | nenhum |
| Push | nenhum |
| Working tree | alterações da Fase 3 e desta correcção por commitar, incluindo este relatório |

Aguardar revisão e autorização antes de commit, push, merge ou início da Fase 4.

---

## P. Pontos de atenção para retomar

**Data:** 23/12/2026  
**Tipo:** Registo dos pontos de atenção depois da auditoria final read-only.  
**Decisão da auditoria final:** **B — FASE 3 VALIDADA COM RESSALVAS.**  
**Âmbito:** estes pontos não reabrem o ciclo de pedidos operacionais já implementado. Ficam registados para uma retoma posterior. A Fase 4 não está autorizada por este registo.

A auditoria final está em `docs/reports/schedulerpro-phase-3-final-read-only-audit.md`. Nesta execução, typecheck e suites completas passaram: servidor 133 ficheiros / 1663 testes; cliente 151 ficheiros / 1722 testes.

### Ordem sugerida de retoma

1. Endurecimento obrigatório antes de produção, incluindo os pontos ainda abertos das Fases 1 e 2.
2. Verificação manual autenticada da Fase 3.
3. Residuais da Fase 3, se se decidir fechá-los antes das fases seguintes.
4. Fases 4 e 5, cada uma com autorização própria.

### Verificação manual pendente

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F3-BROWSER | Os fluxos autenticados de OWNER e administrador global não foram exercidos no browser. `/company` e `/platform` sem sessão redireccionam para o login. Falta a passagem manual: pedido, confirmação de reactivação, fila, decisão, notificações e dashboard. | Antes de produção, ou na próxima sessão com OWNER e administrador de teste |

### Residuais da Fase 3

Estes pontos não reabrem o contorno dos pedidos. Ficam registados para uma retoma posterior.

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F3-A01 | `IndependentOperationalBlockService.hasIndependentBlock` devolve sempre `false`. A reactivação operacional ainda não avalia suspensão financeira, suspensão administrativa ou cancelamento persistidos. | Fase 5 |
| F3-A02 | Os testes com `hasIndependentBlock=true` usam `spy`. Validam o gancho, não bloqueios persistidos. | Fase 5 |
| F3-A03 residual | Os testes de aprovação não afirmam o texto da mensagem. A idempotência demonstrada é a da notificação de plataforma. A notificação interna do tenant não tem índice único. A falha pós-commit está coberta por spy, não por falha real do repositório. | Endurecimento da Fase 3 ou Fase 7 |
| F3-A04 residual | O teste Mongo cobre a listagem de `/api/notifications` com empresa inactiva. Falta cobrir `unread-count` e marcar como lida com empresa inactiva, e a tentativa de marcar uma notificação de outra empresa. | Endurecimento da Fase 3 |
| F3-A05 residual | A fila administrativa não tem coluna própria para o estado do pedido. O título indica pedidos pendentes e a API é chamada com `status=pending`. | Polimento da interface da Fase 3 |
| F3-A08 | Com a empresa já inactiva, o OWNER não consegue desactivar um funcionário por HTTP. `PATCH /api/users/:id/deactivate` continua a exigir empresa operacional. A limpeza de `companyDeactivationSuspended` está demonstrada no repositório. | Decisão de produto; não abrir excepção HTTP sem autorização |
| F3-A11 residual | Registos de auditoria anteriores à correcção ficam com `actorKind` nulo. Continuam legíveis. | Migração, se vier a ser autorizada |
| CDB-02 | `company-delete-booking-concurrency.mongo.test.ts` espera `AppError` 409. Sob conflito pode surgir `WriteConflict` (`MongoServerError`, código 112). Na correcção, a suite falhou uma vez, o ficheiro isolado passou 13/13 e a suite seguinte passou. | Estabilização de testes |
| F2-18 | As suites completas podem falhar por timeout de 5000 ms sob carga e passar na repetição. O teste de timezone de `RegisterPage` espera o botão `Criando conta...`. | Estabilização de testes |
| Rate limit | Testes que autenticam muitas vezes em `POST /auth/login` ou `POST /platform/activate` podem falhar com 429. O limite de produção não foi alterado. | Estabilização de testes |

### Fases seguintes

| ID | Ponto | Fase |
|----|--------|------|
| F3-A01 / Fase 5 | Ligar `CompanyAccessPolicy` e persistir suspensões financeira e administrativa. A disponibilidade continua centrada em `Company.isActive`. | 5 |
| F1-08 | Cancelamento público ainda sem consulta à empresa. | 5 |
| F2-14 / Fase 4 | Gate de preço activo, modelo Payment e recusa de extensão após pagamento confirmado. | 4 |
| Fase 7 | Completar o calendário de notificações comerciais. | 7 |
| Fases 1 e 2 | F1-06, F1-09, F1-11, F1-12, F1-13, checklist 19.1 e residuais da Fase 2 permanecem abertos. | Antes de produção / retoma própria |

### Paragem desta documentação

- Os pontos de atenção ficam registados para retoma posterior.
- A classificação da Fase 3 permanece **B — VALIDADA COM RESSALVAS**.
- A Fase 4 não foi iniciada.
- O registo público não fica autorizado para produção.
