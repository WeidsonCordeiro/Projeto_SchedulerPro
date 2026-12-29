# Fase 2 — Registo, aprovação e início do trial

**Data:** 22/12/2026  
**Tipo:** Relatório de implementação. A fase não fica declarada como validada.  
**Branch:** `feature/platform-phase-2-registration-approval-trial`  
**HEAD:** `a5e9043cf4daaae16f9f1848dd6ad59b6ebbef72` — `Renomeia a criação inicial do administrador global para evitar confusão com o Bootstrap CSS.`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 3 não foi iniciada.

---

## A. Resumo da implementação

O registo público cria, na mesma transacção, uma empresa e o OWNER. A empresa nasce `isActive: false`. O país é obrigatório (`PT` ou `BR`). O snapshot de `requireCompanyApproval` fica em `approvalRequired`, com `approvalStatus` `pending` ou `not_required`. O 201 não autentica e não grava cookies.

A confirmação de e-mail continua a usar o JWT existente, com `EMAIL_VERIFICATION_EXPIRES_IN`. Na primeira confirmação, o serviço avalia se o trial pode começar. O reenvio público responde sempre com a mesma mensagem e tem rate limit.

A aprovação, a rejeição e a reconsideração ficam no módulo de plataforma, com as permissões já existentes. O trial de 30 dias civis começa uma vez, na transacção da primeira activação, quando a última condição do registo fica satisfeita. A extensão soma até 15 dias por acto e 30 dias acumulados.

O cálculo civil segue `SCHEDULERPRO_CIVIL_TIME_V1`. A resposta 404 deixou de reproduzir o URL e a query string.

O bloqueio por linha de preço activa ficou para a Fase 4. `CompanyAccessPolicy` não foi ligada às APIs operacionais.

---

## B. Ficheiros criados e alterados

### Criados

- `server/src/utils/civil-time.ts`
- `server/tests/unit/civil-time.test.ts`
- `server/src/modules/platform/models/PlatformNotification.model.ts`
- `server/src/modules/platform/services/PlatformNotificationService.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/src/modules/platform/services/RegistrationReviewService.ts`
- `server/src/modules/platform/services/TrialExtensionService.ts`
- `server/src/modules/platform/controllers/PlatformRegistrationController.ts`
- `server/src/modules/auth/validators/resend-verification.validator.ts`
- `server/tests/integration/platform/phase-2-registration-trial.mongo.test.ts`
- `client/src/pages/RegisterPendingPage.tsx`
- este relatório

### Alterados

- `server/src/modules/auth/services/AuthService.ts`
- `server/src/modules/auth/controllers/AuthController.ts`
- `server/src/modules/auth/routes/AuthRoutes.ts`
- `server/src/modules/auth/dto/Register.dto.ts`
- `server/src/modules/auth/validators/register.validator.ts`
- `server/src/modules/companies/dto/CreateCompany.dto.ts`
- `server/src/modules/companies/types.ts`
- `server/src/modules/platform/models/Subscription.model.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/services/PlatformSettingsService.ts`
- `server/src/constants/http-messages.ts`
- `server/src/middlewares/auth-rate-limit.middleware.ts`
- `server/src/middlewares/notFound.middleware.ts`
- `server/tests/integration/platform/platform-foundations.mongo.test.ts`
- `server/tests/unit/auth/AuthService.test.ts`
- `server/tests/unit/auth/register-timezone.validator.test.ts`
- `server/tests/unit/controllers/api-contract.status.test.ts`
- `client/src/pages/RegisterPage.tsx`
- `client/src/pages/RegisterPage.test.tsx`
- `client/src/pages/VerifyEmailPage.tsx`
- `client/src/pages/VerifyEmailPage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/routes/AppRoutes.tsx`
- `client/src/config/pageTitles.ts`
- `client/src/api/apiClient.ts`
- `client/src/api/endpoints/auth.api.ts`
- `client/src/api/endpoints/auth.api.test.ts`
- `client/src/api/endpoints/platform.api.ts`

`UpdateCompanyDto` em `server/src/modules/companies/types.ts` passou a aceitar só `name` e `timezone`, para a actualização tenant não gravar país, aprovação ou outros campos comerciais.

---

## C. Arquitectura e fluxo implementado

```text
POST /auth/register
  -> transacção Company + OWNER, isActive false
  -> JWT de confirmação
  -> página /register/pending, sem sessão

GET /auth/verify-email
  -> confirma o e-mail
  -> avalia o início do trial

POST /api/platform/registrations/:id/approve|reject|reconsider
  -> decisão auditada
  -> avalia o início do trial

Início do trial
  -> Subscription trialing
  -> trialStartedAt, trialEndsAt, timezone
  -> Company.isActive true
```

Rotas novas, todas com `requirePlatformAdmin`:

| Método | Rota | Permissão |
|--------|------|-----------|
| `PATCH` | `/api/platform/settings` | `PLATFORM_SETTINGS` |
| `GET` | `/api/platform/registrations` | `PLATFORM_COMPANY_READ` |
| `POST` | `/api/platform/registrations/:companyId/approve` | `PLATFORM_REGISTRATION_REVIEW` |
| `POST` | `/api/platform/registrations/:companyId/reject` | `PLATFORM_REGISTRATION_REVIEW` |
| `POST` | `/api/platform/registrations/:companyId/reconsider` | `PLATFORM_REGISTRATION_REVIEW` |
| `POST` | `/api/platform/registrations/:companyId/extend-trial` | `PLATFORM_TRIAL_EXTEND` |

`POST /auth/resend-verification` é público. O limite é 10 pedidos em 15 minutos, no mesmo estilo do registo.

A fila da plataforma, a alteração de `requireCompanyApproval` e a extensão do trial estão em `/platform`. Sem dashboard comercial.

---

## D. Regras de negócio implementadas

Relação com a especificação `docs/reports/schedulerpro-platform-administration-commercial-design.md` e com o desenho da Fase 0.

- País `PT` ou `BR` obrigatório. Sem país válido, nada é gravado.
- O bloqueio por linha de preço activa não entra nesta fase. Fica na Fase 4.
- `approvalRequired` é a cópia de `requireCompanyApproval` no momento do registo. Alterar a configuração global não muda snapshots já gravados.
- `pending` quando a aprovação é obrigatória. `not_required` quando não é. `not_required` não é tratado como `approved`.
- Confirmação e aprovação podem ocorrer em qualquer ordem.
- O trial só começa com e-mail do OWNER confirmado e estado `approved` ou `not_required`.
- Empresa `pending` ou `rejected` não inicia o trial.
- Empresa antiga sem país, `approvalRequired` ou `approvalStatus` não inicia o trial e não é migrada.
- A primeira activação cria a assinatura `trialing`, grava o início, o fim e o fuso, e põe `isActive` a `true`.
- O fim são 30 dias civis no fuso gravado no início. Uma alteração posterior do fuso da empresa não recalcula o trial.
- A extensão soma dias civis ao `trialEndsAt` vigente. Não reinicia `trialStartedAt`.
- Até 15 dias por acto e 30 dias acumulados. Motivo obrigatório. Auditoria `PLATFORM_TRIAL_EXTENDED`.
- Nome de empresa duplicado, erro Mongo 11000, responde 409.
- Falha do e-mail depois do commit mantém a conta, sem sessão e sem trial. O reenvio existe.
- A notificação interna de registo, aprovação e rejeição usa `PlatformNotification`. A falha dessa notificação não desfaz o registo nem a decisão.
- O calendário comercial da Fase 7 não foi implementado.

---

## E. Decisões técnicas e justificação

- A confirmação de e-mail manteve o JWT. Foi a decisão confirmada antes da implementação. O prazo continua a ser só `EMAIL_VERIFICATION_EXPIRES_IN`.
- O `companyId` do token é comparado com o do utilizador. É a recomendação técnica da Fase 0.
- `SCHEDULERPRO_CIVIL_TIME_V1` está em `server/src/utils/civil-time.ts`. O horário local inexistente avança até ao primeiro instante válido. O horário ambíguo escolhe o UTC mais cedo. O resultado persiste em UTC.
- O timezone do registo continua opcional na API. Se vier, tem de ser IANA válido. Se não vier, o serviço usa o default já existente. O formulário público exige um fuso válido antes de enviar.
- A decisão de aprovação e o início do trial são transacções separadas. Se a transacção do trial falhar, a aprovação já gravada mantém-se e não fica assinatura parcial. Repetir a aprovação, a reconsideração ou a confirmação volta a avaliar o início sem duplicar a assinatura vigente.
- A concorrência do início apoia-se no índice único de assinatura vigente. O código 11000 devolve o trial já existente.
- A concorrência da extensão usa actualização condicional de `trialExtensionDays`.
- `hasConfirmedPayment` devolve sempre falso. Não existe modelo `Payment` nesta fase. A recusa por pagamento confirmado fica preparada para a Fase 4.
- O bloqueio operacional imediato continua a ser `isActive: false` até à primeira activação. O OWNER mantém a excepção de login já existente para empresa inactiva. A política centralizada fica na Fase 5.
- A interface continua em Bootstrap e em português. Não foi introduzido i18n.

---

## F. Testes executados, resultados e limitações

Typecheck:

| Pacote | Comando | Resultado |
|--------|---------|-----------|
| servidor | `npm run typecheck` | passou |
| cliente | `npm run typecheck` | passou |

Suites completas, executadas em isolamento, com o wrapper que normaliza a letra da unidade no Windows:

| Pacote | Comando | Resultado |
|--------|---------|-----------|
| servidor | `npm test` | 132 ficheiros, **1618 testes passaram** |
| cliente | `npm test` | 150 ficheiros, 1710 passaram, **1 falhou por timeout** |

A falha isolada do cliente foi `CompanyPage > updates the company and shows success feedback`, com timeout de 5000 ms. O mesmo ficheiro, executado sozinho, passou: 35 testes. Não houve `.skip`, `.only` nem aumento de timeout.

A primeira execução paralela do servidor e do cliente, com os dois processos de desenvolvimento também activos, não é o resultado de referência. Nessa corrida o servidor teve 10 falhas em 1618 testes e o cliente 25 falhas em 1711. Quase todas foram timeouts de 5000 ms, hooks de paragem do Mongo em memória, ou `WriteConflict` nos testes de concorrência de eliminação de empresa. A mesma suite do servidor, isolada, passou na totalidade.

Cobertura da Fase 2 executada na suite do servidor:

- empresa inactiva, sem sessão e sem cookies;
- país inválido sem gravar empresa;
- trial adiado enquanto a aprovação é obrigatória;
- trial depois da confirmação e da aprovação;
- trial na confirmação quando o estado é `not_required`;
- snapshot que não muda com a configuração global;
- token inválido, token expirado e confirmação repetida;
- recusa a utilizador tenant e a administrador sem `PLATFORM_REGISTRATION_REVIEW`;
- aprovações concorrentes e rejeição sem assinatura;
- extensão de 15 + 15 dias e recusa do dia seguinte;
- reenvio com mensagem constante;
- tempo civil: Lisboa, DST, horário inexistente, horário ambíguo, fusos brasileiros, fim de mês, ano bissexto e dia âncora;
- `GET /api/platform/activate?token=` sem o token no corpo 404.

Verificação no browser, em `http://localhost:5173`:

- `/register` mostra país e fuso, submete e recebe 201;
- a navegação vai para `/register/pending`, com o e-mail preenchido e sem cookie visível;
- o reenvio mostra a mensagem constante;
- o login antes da confirmação mostra «Confirme seu e-mail antes de acessar.» e a API responde 403;
- `/verify-email` sem token e com token inválido mostram erro;
- `/platform` sem sessão administrativa redirecciona para `/platform/login`.

Limitações desta verificação:

- o envio Resend falhou no ambiente local; a conta ficou criada e o reenvio respondeu 200;
- a fila autenticada de aprovação não foi exercida no browser, porque não havia sessão TOTP de administrador global;
- a página de espera apresentou uma barra horizontal de cerca de 12 px.

Documentos ausentes no repositório, registados e não inventados:

- plano técnico consolidado de 21/12/2026;
- relatório de implementação da Fase 1;
- relatórios da primeira e da segunda auditoria da Fase 1.

Essas auditorias existem no histórico da conversa. A especificação, o desenho da Fase 0 e o relatório das correcções F1-01 a F1-05 estão no repositório.

---

## G. Segurança e concorrência

- O registo não chama `CookieProvider` nem `setCredentials`.
- O reenvio não distingue conta inexistente, e-mail já confirmado e conta pendente.
- O token de confirmação é recusado quando o `companyId` não coincide.
- A mensagem 404 é `Rota ${método} não encontrada.` Pedido directo `GET /api/platform/activate?token=secret-token-should-not-echo` devolveu `{"success":false,"message":"Rota GET não encontrada."}`.
- Aprovação, rejeição, reconsideração, settings e extensão exigem administrador de plataforma e a permissão correspondente.
- Token de tenant em rota de plataforma continua recusado.
- Aprovação condicional por `approvalStatus` anterior. Duas decisões simultâneas não aplicam duas transições.
- Índice único da assinatura vigente impede dois trials.
- Extensão condicional impede ultrapassar o tecto acumulado em pedidos simultâneos.
- Empresa `rejected` não é reactivada pelo início do trial.

---

## H. Estado Git

- Branch: `feature/platform-phase-2-registration-approval-trial`
- Base: `develop` em `a5e9043cf4daaae16f9f1848dd6ad59b6ebbef72`
- HEAD: o mesmo commit. Não houve commit nesta fase.
- Working tree: alterações da Fase 2, incluindo este relatório.
- Não houve push, merge, stash, reset, clean, nem alteração de `develop`.

---

## I. Pendências e riscos

Ficam pendentes, como na correcção da Fase 1, excepto o eco do token no 404:

| ID | Estado |
|----|--------|
| F1-06 | Login administrativo sem bloqueio de conta. |
| F1-07 | Inconsistências da `CompanyAccessPolicy`. Antes da Fase 5. |
| F1-08 | Cancelamento público ainda sem consulta à empresa. Fase 5. |
| F1-09 | Token de definição de palavra-passe guardado em claro. |
| F1-10 | Casos de fases seguintes, incluindo pagamentos e política comercial ligada. |
| F1-11 | Refresh da plataforma sem invalidar o refresh anterior. |
| F1-12 | Enumeração limitada do estado `pending_mfa`. |
| F1-13 | `PLATFORM_RECOVERY_SECRET` continua inexistente. |

Riscos desta fase:

- A recusa de extensão por pagamento confirmado ainda não consulta pagamentos.
- O OWNER continua a poder autenticar-se com a empresa inactiva, pelo comportamento anterior. As rotas operacionais que exigem empresa activa continuam a recusar a operação. A autorização efectiva completa fica na Fase 5.
- A suite do cliente continua sujeita a timeouts intermitentes sob carga. A falha desta execução foi reproduzida como timeout e passou isolada.
- O aviso do Vite sobre `vitest.config.ts` em CommonJS permanece.
- A página de espera tem um overflow horizontal pequeno.

---

## J. Confirmação de paragem

- A Fase 3 não foi iniciada.
- Não houve commit, push nem merge.
- O HEAD permanece `a5e9043`.
- Esta implementação não fica declarada como validada.
- O trabalho pára aqui e aguarda auditoria read-only.

---

## K. Correcções F2-01 a F2-11

**Data:** 23/12/2026  
**Tipo:** Correcção controlada. A fase continua sem ser declarada como validada.  
**Branch:** `feature/platform-phase-2-registration-approval-trial`  
**HEAD:** `a5e9043cf4daaae16f9f1848dd6ad59b6ebbef72`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 3 não foi iniciada.

### F2-01 — primeira activação

`PATCH /api/companies/:id/activate` recusa empresas com snapshot comercial que ainda não tenham `trialStartedAt` numa assinatura vigente. A resposta é 403. A primeira activação continua a ser só a do `TrialStartService`.

Empresas antigas sem país, `approvalRequired` ou `approvalStatus` mantêm a reactivação operacional existente e não recebem trial automático. Depois do trial, desactivar e voltar a activar continua a ser o lifecycle já existente, sem criar outra Subscription.

A página da empresa esconde **Reativar empresa** enquanto `operationalReactivationAllowed` é falso e explica que a primeira activação é automática.

### F2-02 — fila administrativa

`PlatformHomePage` carrega `settings` só com `PLATFORM_SETTINGS`. Um administrador com `PLATFORM_COMPANY_READ` e `PLATFORM_REGISTRATION_REVIEW` vê a fila sem ser redireccionado para o login.

### F2-03 — duplicados

O erro Mongo 11000 distingue `email` e `name` pelos campos `keyPattern`/`keyValue` e pelo nome do índice. E-mail duplicado responde com `EMAIL_ALREADY_EXISTS`. Nome duplicado responde com `COMPANY_ALREADY_EXISTS`. A transacção continua a abortar.

### F2-04 — companyId

`verifyEmail` recusa token sem `companyId` e token cujo `companyId` não coincide com o do utilizador.

### F2-05 — timezone

O timezone é obrigatório no validator e no `AuthService`. A API já não aplica `Europe/Lisbon` quando o campo falta. O payload do cliente exige timezone.

### F2-06 — trial

A leitura da assinatura vigente usa a sessão da transacção. Uma assinatura vigente sem `trialStartedAt`, quando a empresa já é elegível, é completada nessa transacção em vez de criar outra. O 11000 devolve a assinatura existente. A resposta `alreadyStarted` fica verdadeira quando o trial já tem início.

### F2-07 — testes

A suite de integração passou a cobrir ordem de aprovação e confirmação, rejeição, reconsideração, mismatch de `companyId`, falha do Resend, repetição e corrida de registo, concorrência aprovação/rejeição, bypass do OWNER, falha transitória, activação repetida, lifecycle posterior e empresa antiga.

### F2-08 — ObjectId

As rotas de aprovar, rejeitar, reconsiderar e estender usam `validateObjectId`. Identificador inválido responde 400.

### F2-09 — auditoria e notificação

Falha de auditoria, notificação ou avaliação do trial depois do commit é registada e não transforma a decisão já gravada num erro 500. O cliente recebe a decisão persistida. O início do trial pode ser repetido por confirmação ou nova avaliação.

Conflito de escrita Mongo na decisão devolve 409, para uma corrida não parecer falha interna.

### F2-10 — overflow

A página de espera ficou dentro de `container`. Em `http://localhost:5173/register/pending`, o overflow medido foi 0 px em 1063 px e em 375 px.

### F2-11 — DST

O teste de 30 dias que atravessa o início do horário de verão em Lisboa fixa `2026-04-09T14:00:00.000Z`, a hora local 15:00, a data civil e a diferença de 719 horas em relação ao início.

### Ficheiros alterados nesta correcção

- `server/src/constants/http-messages.ts`
- `server/src/modules/auth/services/AuthService.ts`
- `server/src/modules/auth/dto/Register.dto.ts`
- `server/src/modules/auth/validators/register.validator.ts`
- `server/src/modules/companies/services/CompanyService.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/src/modules/platform/services/RegistrationReviewService.ts`
- `server/tests/unit/auth/AuthService.test.ts`
- `server/tests/unit/auth/register-timezone.validator.test.ts`
- `server/tests/unit/civil-time.test.ts`
- `server/tests/unit/companies/CompanyService.behavior.test.ts`
- `server/tests/unit/companies/CompanyService.isolation.test.ts`
- `server/tests/unit/companies/CompanyService.lifecycle.test.ts`
- `server/tests/unit/companies/CompanyService.logo.test.ts`
- `server/tests/integration/platform/phase-2-registration-trial.mongo.test.ts`
- `client/src/api/endpoints/auth.api.ts`
- `client/src/types/company.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/RegisterPage.test.tsx`
- `client/src/pages/RegisterPendingPage.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`
- este relatório

### Decisões

- A reactivação operacional por pedido do OWNER fica na Fase 3. Esta correcção só fecha o atalho da primeira activação.
- Empresas sem snapshot comercial continuam no lifecycle anterior.
- `CompanyAccessPolicy` não foi ligada às APIs.
- A recusa de extensão por pagamento confirmado continua preparada para a Fase 4.

### Testes desta correcção

| Comando | Resultado |
|---|---|
| `npm run typecheck` no servidor | passou |
| `npm run typecheck` no cliente | passou |
| `npm test` no servidor | 132 ficheiros, **1631 testes passaram** |
| `npm test` no cliente, primeira corrida isolada | 151 ficheiros, 1712 passaram, **4 falharam** |
| Os 4 ficheiros, executados em conjunto e isolados da suite | **110 testes passaram** |
| `npm test` no cliente, segunda corrida isolada | 151 ficheiros, **1716 testes passaram** |

As quatro falhas da primeira suite completa foram timeouts de carregamento de 5000 ms, em `RegisterPage`, `AppRoutes`, `AppointmentForm` e `CompanyForm`. Os mesmos ficheiros passaram isolados e a suite completa passou na repetição. Não houve `.skip`, `.only` nem aumento de timeout.

### Limitações

- A fila autenticada não foi exercida no browser com sessão TOTP.
- F1-06 a F1-13 permanecem.
- A extensão por pagamento confirmado continua na Fase 4.
- A suite do cliente continua sujeita a timeouts sob carga.

### Estado Git

- Branch: `feature/platform-phase-2-registration-approval-trial`
- HEAD: `a5e9043cf4daaae16f9f1848dd6ad59b6ebbef72`
- Working tree: alterações da Fase 2 e desta correcção, sem commit.
- `develop` não foi alterada.

### Pendências

- Nova auditoria read-only.
- F1-06 a F1-13.
- Fase 3, pedidos operacionais do OWNER.
- Fase 4, preço activo e pagamento confirmado.
- Fase 5, `CompanyAccessPolicy`.

### Paragem

- A Fase 2 não fica declarada como validada.
- A Fase 3 não foi iniciada.
- Não houve commit, push nem merge.
- O trabalho pára aqui e aguarda auditoria read-only.

---

## L. Pontos de atenção para retomar

**Data:** 23/12/2026  
**Tipo:** Registo dos pontos de atenção depois da reauditoria read-only.  
**Decisão da reauditoria:** **B. FASE 2 VALIDADA COM RESSALVAS.**  
**Âmbito:** o fluxo de registo, aprovação e início do trial cumpre a Fase 2. Os pontos abaixo ficam para retomar. Não autorizam a Fase 3, produção, nem o registo público.

A primeira activação de uma empresa com snapshot comercial só ocorre no início do trial. `PATCH /api/companies/:id/activate` recusa com 403 enquanto essa activação não estiver concluída.

### Como usar esta lista

Retomar por esta ordem:

1. Endurecimento obrigatório antes de produção.
2. Verificação manual ainda em falta da Fase 2.
3. Residuais da Fase 2, se se decidir fechá-los antes das fases seguintes.
4. Fases 3, 4 e 5, cada uma com autorização própria.

### Antes de produção

Não disponibilizar o registo público enquanto a secção 19.1 da especificação comercial não estiver cumprida: primeiro administrador global, MFA, preços activos para PT e BR, vagas de fundador e `requireCompanyApproval = true`.

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F1-06 | Login administrativo sem bloqueio de conta. | Antes de produção |
| F1-09 | Token de definição de palavra-passe guardado em claro. | Antes de produção |
| F1-11 | Refresh da plataforma sem invalidar o refresh anterior; o cliente não renova a sessão em 401. | Antes de produção |
| F1-12 | Enumeração limitada do estado `pending_mfa` no login administrativo. | Antes de produção |
| F1-13 | `PLATFORM_RECOVERY_SECRET` continua inexistente. | Antes de produção |
| 19.1 | MFA, preços activos e autorização efectiva mínima antes do registo público. | Antes de produção |

### Verificação manual pendente

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F2-12 | A fila autenticada de `/platform` não foi exercida no browser com sessão TOTP de administrador global. A API e o teste de `PlatformHomePage` cobrem permissões; falta a passagem manual com MFA. | Antes de produção, ou na próxima sessão com administrador de teste |

### Residuais da Fase 2

Estes pontos não reabrem o contorno da aprovação. Ficam registados para uma retoma posterior.

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F2-03 residual | Um 11000 sem `keyPattern`/`keyValue` reconhecível ainda responde `COMPANY_ALREADY_EXISTS`. | Endurecimento do registo |
| F2-09 residual | Se o trial falhar depois da decisão, o fallback devolve `companyActive: false`. A repetição idempotente de aprovar, rejeitar ou reconsiderar ainda avalia o trial dentro do `try` da transacção já confirmada e pode responder 500. A decisão permanece gravada. | Fase 2 residual ou Fase 7 |
| F2-13 | A secção E deste relatório ainda diz que o timezone é opcional na API. A secção K e o código actual exigem timezone. | Sincronização documental |
| F2-16 | Se o trial falhar depois de o e-mail já estar verificado, `verifyEmail` responde 500. O e-mail permanece confirmado, a empresa permanece inactiva e a repetição inicia o trial. | Residual da Fase 2 |
| F2-17 | Falta cobertura de extensões simultâneas, alteração posterior do timezone da empresa, e dos fusos `Atlantic/Azores` e `Atlantic/Madeira`. | Testes da Fase 2 ou da Fase 8 |
| F2-18 | As suites completas do servidor e do cliente podem falhar por timeout de 5000 ms sob carga e passar na repetição. O teste de timezone de `RegisterPage` espera o botão `Criando conta...`, que pode desaparecer se o mock resolver depressa. | Estabilização de testes |
| Snapshot | A leitura de `PlatformSettings` para o snapshot de aprovação ocorre fora da transacção do registo. | Residual da Fase 2 |
| Nome | `CompanyRepository.findByName` não normaliza para minúsculas. O schema grava o nome em minúsculas; o índice único e o 11000 compensam o pré-check. | Residual da Fase 2 |
| Schema | `Company.isActive` continua com default `true`. O registo público grava `false` de forma explícita. | Residual da Fase 2 |
| Token no URL | O token de confirmação continua em `/verify-email?token=...`. Morgan e o middleware de erro redigem `token=`. O 404 já não ecoa o URL. | Endurecimento de segurança |
| Empresas antigas | Empresas sem país, `approvalRequired` ou `approvalStatus` não recebem trial automático e mantêm o lifecycle anterior. | Migração comercial, se vier a ser autorizada |

### Fases seguintes

| ID | Ponto | Fase |
|----|--------|------|
| F2-14 / Fase 3 | Depois do trial, o OWNER ainda desactiva e reactiva a empresa pelo lifecycle actual. Os pedidos operacionais de desactivação e reactivação ficam na Fase 3. | 3 |
| F2-14 / Fase 4 | O gate de preço activo no registo ficou adiado. `hasConfirmedPayment` devolve sempre `false` até existir o modelo Payment. A recusa de extensão após pagamento confirmado fica na Fase 4. | 4 |
| F1-07 / F2-14 | `CompanyAccessPolicy` existe e não está ligada às APIs. O bloqueio imediato continua a ser `isActive`. | 5 |
| F1-08 | Cancelamento público ainda sem consulta à empresa. | 5 |
| F1-10 | Restam casos de fases seguintes: pagamentos, política comercial ligada e concorrência ainda não coberta. | Fases seguintes |

### Reauditoria de 23/12/2026

A reauditoria não alterou código. Confirmou o fecho de F2-01 a F2-11.

| Âmbito | Resultado |
|---|---|
| Typecheck servidor e cliente | passou |
| Isolados Fase 2 / civil / AuthService / validator de timezone | 4 ficheiros, 79 testes passaram |
| Suite servidor, primeira corrida | 5 timeouts de 5000 ms |
| Suite servidor, segunda corrida | 132 ficheiros, 1631 testes passaram |
| Suite cliente, primeira corrida | 3 falhas de carregamento |
| Suite cliente, segunda corrida | 151 ficheiros, 1716 testes passaram |
| 404 `GET /api/platform/activate?token=...` | corpo `Rota GET não encontrada.`; log com `token=[REDACTED]` |
| `/register/pending` | overflow 0 px em 1063 px e em 375 px |

### Paragem desta documentação

- Os pontos de atenção ficam registados para retoma posterior.
- A Fase 3 não foi iniciada.
- O registo público não fica autorizado para produção.
