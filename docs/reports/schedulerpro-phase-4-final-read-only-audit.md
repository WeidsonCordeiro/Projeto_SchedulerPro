# Auditoria final independente da Fase 4 — Gestão comercial

**Data:** 28/12/2026  
**Tipo:** Auditoria técnica independente, completa e exclusivamente read-only.  
**Branch:** `feature/platform-phase-4-commercial-management`  
**HEAD:** `ee3249082ee5b492a4e8a052da3dd4777dc7fb80`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.  
**Correcções:** nenhuma. Código, testes, configuração, dependências e dados persistentes não foram alterados.

O relatório de implementação `docs/tasks/schedulerpro-phase-4-commercial-management.md` foi usado apenas como referência. Não foi tratado como prova.

A Fase 5 não foi iniciada.

**Classificação:** **C — NÃO VALIDADA.**

**Recomendação:** **NÃO APTA PARA COMMIT.**

A classificação A não se aplica. A classificação B também não se aplica: a leitura directa do código confirma um defeito de concorrência na persistência do estado comercial, com `past_due` a poder ficar gravado depois de um pagamento confirmado e sem recuperação automática. A isso somam-se lacunas de validação obrigatória (rollback Founder, fingerprint divergente, empresas antigas, scheduler, browser autenticado) e a falha da suite completa do cliente.

---

## 1. Identificação da auditoria

| Item | Valor |
|------|--------|
| Produto | SchedulerPro |
| Fase | 4 — Gestão comercial |
| Objectivo | Verificar código, testes, documentação, regras comerciais e integração com as Fases 1, 2 e 3, para uma decisão de commit |
| Método | Leitura directa de código e documentos; typecheck; testes existentes; browser sem sessão autenticada |
| Relatório de implementação | Referência, não prova |
| Ficheiro criado por esta auditoria | este relatório |

---

## 2. Estado Git inicial

Checkpoint no início da auditoria, reconfirmado antes de criar este relatório:

| Item | Valor confirmado |
|------|------------------|
| Branch | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Último commit | `ee32490 Implementa os pedidos de desactivação e reactivação operacional da Fase 3.` |
| Commit da Fase 4 | nenhum |
| Staged | nenhum |
| Fase 3 em `develop` | sim |
| `develop` e `origin/develop` | alinhados |
| Fase 5 | não iniciada |

O estado coincide com o esperado: Fase 4 implementada na branch própria, ainda sem commit.

Ficheiros modificados rastreados: 26.

- `client/src/api/endpoints/company.api.ts`
- `client/src/api/endpoints/platform.api.ts`
- `client/src/config/companyPermissions.test.ts`
- `client/src/config/companyPermissions.ts`
- `client/src/pages/company/CompanyPage.logo.test.tsx`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/types/company.ts`
- `client/src/types/notification.ts`
- `server/src/constants/http-messages.ts`
- `server/src/constants/permissions.ts`
- `server/src/constants/platform.ts`
- `server/src/constants/rbac.ts`
- `server/src/modules/auth/services/AuthService.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/notifications/index.ts`
- `server/src/modules/platform/models/Subscription.model.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/TrialExtensionService.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/src/server.ts`
- `server/tests/integration/platform/phase-2-registration-trial.mongo.test.ts`
- `server/tests/unit/auth/AuthService.test.ts`

Ficheiros não rastreados no início:

- `docs/tasks/schedulerpro-phase-4-commercial-management.md`
- `server/src/modules/companies/controllers/CompanyBillingController.ts`
- `server/src/modules/companies/validators/payment.validator.ts`
- `server/src/modules/platform/controllers/PlatformCommercialController.ts`
- `server/src/modules/platform/models/FounderCounter.model.ts`
- `server/src/modules/platform/models/Payment.model.ts`
- `server/src/modules/platform/models/PriceBook.model.ts`
- `server/src/modules/platform/scheduler/`
- `server/src/modules/platform/services/BillingPeriodService.ts`
- `server/src/modules/platform/services/CommercialNotificationService.ts`
- `server/src/modules/platform/services/FounderPricingService.ts`
- `server/src/modules/platform/services/PaymentService.ts`
- `server/src/modules/platform/services/PriceBookService.ts`
- `server/src/modules/platform/services/commercial-market.ts`
- `server/src/modules/platform/validators/commercial.validator.ts`
- `server/tests/integration/platform/phase-4-commercial-management.mongo.test.ts`
- `server/tests/unit/platform/BillingPeriodService.test.ts`
- `server/tests/unit/platform/PriceBookService.test.ts`
- `server/tests/unit/platform/commercial-market.test.ts`
- `server/tests/unit/platform/commercial-permissions.test.ts`

Existe `stash@{0}: On develop: wip-fe-audit-wave`. Não foi aplicado nem alterado.

O relatório `docs/reports/schedulerpro-phase-4-final-read-only-audit.md` não existia no início.

---

## 3. Documentação analisada

Consultados:

- `docs/reports/schedulerpro-platform-administration-commercial-design.md` — especificação comercial, em especial as secções 4, 6, 12 e 19.
- `docs/reports/schedulerpro-phase-0-technical-design.md` — modelos, índices, idempotência, schedulers e empresas antigas.
- `docs/tasks/schedulerpro-phase-1-foundations-corrections.md`
- `docs/tasks/schedulerpro-phase-2-registration-approval-trial.md`
- `docs/tasks/schedulerpro-phase-3-operational-management.md`
- `docs/reports/schedulerpro-phase-3-final-read-only-audit.md`
- `docs/tasks/schedulerpro-phase-4-commercial-management.md` — relatório de implementação, usado só como referência.
- Código e testes citados nas secções seguintes.

Em falta, já declarado em documentos anteriores e não inventado aqui:

- Plano técnico consolidado de 21/12/2026, sem ficheiro próprio. A ordem das Fases 0–8 foi lida na secção 19 da especificação.
- Relatório de implementação da Fase 1.
- Relatórios da primeira e da segunda auditoria da Fase 1.

Contradições e divergências documentais:

- O relatório de implementação da Fase 4, secção 15, descreve a Fase 8 como «integração final, gateway, webhooks e regressão de produção». A especificação aprovada define a Fase 8 como «Integração, concorrência e regressão / Validar o funcionamento integrado» e afirma que não há gateway, webhook nem débito recorrente. Ver secção 20.
- O mesmo relatório de implementação declara 25 testes Mongo da Fase 3. O ficheiro actual `phase-3-operational-management.mongo.test.ts` contém 22 casos `it(`.
- A Fase 0 lista `Payment.receivedAt` e `Payment.correctsPaymentId`. A implementação usa `confirmedAt` e não tem lançamento de correcção. A correcção financeira está no âmbito de testes da especificação; o ciclo completo de correcção não foi encontrado como entrega explícita da Fase 4 no plano lido. Fica registado como divergência face à Fase 0, sem inventar um requisito novo da Fase 4.

Decisões aprovadas com implementação parcial ou não demonstrada: ver secções 7, 8, 10, 14, 18 e 19.

Implementações sem suporte documental de gateway ou webhook: não encontradas no código da Fase 4.

---

## 4. Resumo executivo

A Fase 4 introduz PriceBook, Payment, FounderCounter, períodos mensais, confirmação administrativa e ecrãs comerciais. Várias regras principais estão presentes no código e cobertas por testes Mongo com replica set real:

- PT→EUR e BR→BRL; métodos por país;
- primeiro pagamento em trial a começar em `trialEndsAt`, com a assinatura a permanecer `trialing`;
- preço acordado preservado após alteração da tabela;
- última vaga Founder entre duas empresas;
- um único período na confirmação concorrente do mesmo pagamento;
- isolamento OWNER→outra empresa com 404;
- OWNER a confirmar pagamento administrativo → 401.

A suite completa do servidor passou: **138 ficheiros, 1692 testes, 0 falhas**. Os typechecks de servidor e cliente passaram.

Isso não basta para validar a Fase 4.

Defeito confirmado de concorrência: `SubscriptionService.evaluateAndPersistStatus` decide o próximo estado a partir de um snapshot em memória e grava `status`/`graceEndsAt` sem reler o período actual e sem pré-condição de estado. O scheduler e as leituras comerciais usam esse método. Um pagamento confirmado pode ficar com período novo e estado `past_due`. Avaliações posteriores de `past_due` não restauram `active`.

Lacunas que impedem confiar na integridade Founder e na idempotência:

- não existe teste que falhe a transacção depois da reserva da última vaga Founder e antes do commit;
- a reutilização da mesma `idempotencyKey` com fingerprint diferente está no código e não está testada;
- empresas antigas sem dados comerciais não têm teste Mongo da rota de billing;
- o scheduler não tem teste;
- o fluxo autenticado OWNER/admin não foi visto no browser.

A suite completa do cliente falhou: **151 ficheiros, 1725 testes, 2 falhas, 1723 aprovados**. As duas falhas são timeouts de 5000 ms em `RegisterPage`, incluindo F2-18. A repetição isolada de `RegisterPage` passou 12/12. A falha não fica resolvida.

A ausência de suspensão financeira e de `CompanyAccessPolicy` ligada às rotas pertence à Fase 5 e não é, por si, falha da Fase 4.

---

## 5. Arquitectura e modelos

### Subscription

Ficheiro: `server/src/modules/platform/models/Subscription.model.ts`.

Presente:

- `companyId` com índice único parcial sobre estados vigentes;
- `country`, `currency`, `priceKind` (`founder` \| `standard`);
- `graceEndsAt`, `billingAnchorAt`, `billingAnchorDay`;
- estados `trialing`, `active`, `past_due`, `cancelled`;
- trial, período actual, `agreedAmount`, `founder`.

A imutabilidade do preço acordado está no serviço de confirmação: depois do primeiro pagamento, `agreedAmount` deixa de ser recalculado a partir da tabela. O teste Mongo «alterar a tabela não muda o preço acordado» confirma o valor 49,99 após `PATCH /price-book`.

A protecção contra períodos sobrepostos combina verificação na confirmação e índice único parcial `{ subscriptionId, periodStart }` para pagamentos `confirmed`. Não há constraint de intervalo completo `[periodStart, periodEnd)` no schema.

A coerência entre estado persistido e estado calculado falha no ponto descrito em F4-A01.

### PriceBook

Ficheiro: `server/src/modules/platform/models/PriceBook.model.ts`.

Presente: plano `barbearia`, país PT/BR, moeda EUR/BRL, montantes founder/standard, `active`, `validFrom`/`validTo`, `updatedBy`, `reason`, índice único parcial de preço activo por plano e país.

`ensureInitialCatalog` só cria a linha se ainda não existir qualquer PriceBook para o país. Desactivar o preço não recria o seed. Sem preço activo, o registo público e o primeiro pagamento recusam com conflito.

A alteração administrativa desactiva a linha actual e cria outra, fora de transacção. Ver F4-A03.

Leituras `listActive`, `listHistory` e `findActiveByCountry` chamam `ensureInitialCatalog`, que pode escrever se o país ainda não tiver qualquer linha. É um efeito de escrita em leitura.

### Payment

Ficheiro: `server/src/modules/platform/models/Payment.model.ts`.

Presente: `companyId`, `subscriptionId`, valor, moeda, método, referência, estados `submitted|confirmed|rejected`, período, `idempotencyKey` único, `requestFingerprint`. Índices: um `submitted` por assinatura; `{ subscriptionId, periodStart }` único para confirmados.

A confirmação usa `findOneAndUpdate({ status: submitted })`. Um pagamento confirmado deixa de poder ser rejeitado pelo mesmo caminho. A confirmação repetida de um pagamento já `confirmed` devolve o documento existente.

Uma assinatura pode ter vários pagamentos. O índice de período e a verificação de sobreposição impedem dois confirmados com o mesmo `periodStart`. A cobertura Mongo inclui renovação antecipada com um segundo pagamento.

Campos da Fase 0 `receivedAt` e `correctsPaymentId` não existem. A implementação usa `confirmedAt`.

### FounderCounter

Ficheiro: `server/src/modules/platform/models/FounderCounter.model.ts`.

Presente: `key: "global"` único, `usedSlots`, `maxSlots` com default 5, histórico mínimo `assignments`.

`usedSlots` tem `min: 0` e não tem `max: 5` no schema. A protecção contra ultrapassar cinco vagas está na operação condicional `usedSlots < 5`, não no schema. `tryAssign` compara com a constante `FOUNDER_MAX_SLOTS`, não com o campo persistido `maxSlots`.

A existência de `findOneAndUpdate` não prova, sozinha, o rollback. Ver secção 7.

---

## 6. Regras comerciais

### País e moeda

`commercial-market.ts` associa PT→EUR e BR→BRL. Métodos: PT MB WAY e transferência; BR Pix. A moeda e os métodos saem de `Company.country`. Pedido com outra moeda é recusado. Não há conversão. Não há soma de EUR com BRL.

Testes: unitário `commercial-market`; Mongo PT/EUR, recusa de Pix em PT, recusa de BRL em PT, BR com Pix e BRL.

### Founder pricing

Cinco vagas globais. A atribuição ocorre na confirmação do primeiro pagamento, dentro da transacção, com `usedSlots < 5`. A sexta empresa elegível recebe standard. A confirmação repetida do mesmo pagamento não volta a chamar `tryAssign` depois de `confirmed`.

`hadPreviousPaidContract` recusa Founder se existir assinatura `cancelled` com pagamento confirmado. O ciclo de cancelamento e reentrada pertence à Fase 6. Sem cancelamento implementado, este ramo não tem teste Mongo.

O preço proposto na submissão usa `usedSlots < maxSlots` no momento do pedido. A atribuição definitiva é na confirmação. A UI OWNER mostra «Proposta: fundador / standard» enquanto não há `agreedAmount`.

### Preço acordado

O acordo grava-se na primeira confirmação, a partir da tabela activa nesse instante. Alterações posteriores da tabela não actualizam `agreedAmount`. Teste Mongo presente.

### Trial e primeiro pagamento

O trial de 30 dias civis vem da Fase 2 (`computeTrialEndsAt` / `addCivilDays`). O primeiro pagamento em trial:

- começa o período em `trialEndsAt`;
- não altera `trialStartedAt` nem `trialEndsAt` no código de confirmação;
- mantém `trialing` se `confirmedAt < trialEndsAt`.

O teste Mongo confirma `status === trialing`, `agreedAmount === 49.99`, `founder === true` e `currentPeriodStart === trialEndsAt`. Não afirma explicitamente que `trialStartedAt` ficou inalterado.

A extensão após pagamento confirmado é recusada. Teste Mongo da Fase 2 presente. A extensão aprovada antes do primeiro pagamento não tem teste Mongo da Fase 4 que confirme o novo `trialEndsAt` como início do período pago.

Primeiro pagamento depois do fim do trial, na tolerância ou depois dela: o serviço aplica `resolveFirstPaidPeriod`. Não há teste Mongo dedicado.

### Períodos e renovação

`BillingPeriodService` usa `addCivilMonths` e o fuso IANA da assinatura. Intervalos `[periodStart, periodEnd)` são os de `periodsOverlap`.

- Antecipado: começa em `currentPeriodEnd`. Teste Mongo presente.
- No vencimento ou na tolerância: começa no vencimento original. Coberto no unitário P9 durante a tolerância. Sem teste Mongo no dia exacto do vencimento.
- Depois da tolerância: começa no instante da confirmação e essa data passa a âncora. Teste Mongo de regularização tardia presente.

Sequência civil `31/01 → 28/02 → 31/03 → 30/04 → 31/05`: o unitário cobre 31/01→28/02, 28/02→31/03 e 31/03→30/04 em `Europe/Lisbon`. 30/04→31/05 fica implícito na recuperação do dia âncora 31, sem um único teste da sequência completa.

A Fase 0 exige `SCHEDULERPRO_CIVIL_TIME_V1`. `addCivilMonths` está em `server/src/utils/civil-time.ts` com essa convenção.

---

## 7. Founder pricing e concorrência

`FounderPricingService.tryAssign` corre com a sessão da transacção de confirmação. A condição `usedSlots < 5` e o `$inc` estão na mesma `findOneAndUpdate`.

O teste Mongo «a sexta empresa recebe preço standard e duas confirmações da última vaga não duplicam Founder» usa `MongoMemoryReplSet`, HTTP real e `Promise.all`. Pré-cria `usedSlots: 4`. Resultado esperado: uma founder, uma standard, `usedSlots === 5`. A suite da Fase 4 passou 13/13 nesta auditoria, dentro da suite completa do servidor.

Isto demonstra concorrência da última vaga no caminho feliz da transacção. Não demonstra rollback.

### Teste obrigatório de rollback Founder

Não existe. A pesquisa por falha injectada depois da reserva da vaga e antes do commit não encontrou teste. O relatório de implementação também declara esta lacuna.

Não foi criado teste nesta auditoria.

Sem esse teste, não está demonstrado que uma falha intermédia:

- deixa a vaga por consumir;
- deixa o pagamento por confirmar;
- deixa a assinatura sem o período;
- mantém o estado final consistente.

`withCompanyLifecycleTransaction` aborta a transacção em erro. Isso é o mecanismo. Não é a prova pedida.

Os testes concorrentes da Fase 4 usam MongoDB real e transacções reais, não mocks de persistência. O e-mail Resend está mockado.

`hadPreviousPaidContract` é chamado sem a sessão da transacção. Ver F4-A05.

---

## 8. Pagamentos e transacções

`PaymentService.confirm` abre `withCompanyLifecycleTransaction` e, na mesma sessão:

1. relê Payment e Subscription;
2. avalia o estado;
3. calcula o período;
4. recusa sobreposição;
5. atribui Founder no primeiro pagamento;
6. actualiza Payment e Subscription.

Auditoria e notificação correm depois do commit, com wrappers que registam o erro e não relançam.

Pontos em aberto:

- `registerByAdministrator` submete e só depois confirma, em duas operações. Se a confirmação falhar, o pagamento pode ficar `submitted`. Ver F4-A04.
- A confirmação concorrente do mesmo pagamento espera 200 em ambos os pedidos. O perdedor pode receber 409 se `findOneAndUpdate({ status: submitted })` devolver nulo depois de o vencedor já ter confirmado. O teste passou nesta execução. O código admite 409.
- Índice único de `submitted` por assinatura e índice único de `idempotencyKey` suportam as regras de pendente único e de chave única.
- Mesma chave com o mesmo fingerprint devolve o pagamento existente. Teste Mongo presente.
- Mesma chave com fingerprint diferente lança `PAYMENT_IDEMPOTENCY_CONFLICT`. Sem teste.
- O fingerprint implementado é `companyId|subscriptionId|method|reference`. A Fase 0 indica «montante, moeda, período, assinatura». O backend calcula montante, moeda e período; o cliente não os envia como autoridade. A divergência fica registada. O contrato de conflito por dados diferentes continua a exigir teste.

O valor enviado pelo cliente não entra no cálculo: `submit` ignora `amount` e usa `resolveQuotedAmount`.

---

## 9. Billing periods e trial

Ver secção 6. O cálculo de períodos está concentrado em `BillingPeriodService` e é usado por `PaymentService.confirm`.

`evaluateAndPersistStatus` usa `trialEndsAt` e `currentPeriodEnd` para transitar `trialing`→`active` ou `past_due`, e `active`→`past_due`. A transição `trialing`→`active` depois de trial pago não tem teste Mongo nem teste do scheduler.

A especificação pede transição posterior idempotente, independente da execução pontual do scheduler. A autorização efectiva da Fase 5 deverá comparar o instante actual. Na Fase 4, a persistência de `past_due` já ocorre na leitura e no scheduler. Essa persistência é o ponto de F4-A01.

---

## 10. SubscriptionStatusScheduler

Ficheiro: `server/src/modules/platform/scheduler/SubscriptionStatusScheduler.ts`. Arranque em `server/src/server.ts`.

Comportamento actual:

- intervalo 60 s, execução imediata no start;
- flag `running` só no processo;
- `evaluateAllCurrent` carrega as assinaturas vigentes e avalia uma a uma;
- erros são registados; a execução seguinte tenta de novo;
- não há claim atómico no MongoDB, ao contrário da estratégia da Fase 0 para schedulers;
- não há teste do scheduler.

Cálculo com scheduler atrasado: a avaliação usa `now` actual, pelo que um atraso não impede a transição quando o job volta a correr. Sem teste.

A Fase 4 persiste `past_due`. Não altera `Company.isActive`. Não liga `CompanyAccessPolicy`. `IndependentOperationalBlockService.hasIndependentBlock` continua a devolver `false`. A ausência de bloqueio operacional financeiro está isolada e documentada como Fase 5. Não é classificada como falha da Fase 4.

A persistência incorrecta de `past_due` por corrida com a confirmação é falha da Fase 4, porque o estado comercial da Subscription é entrega desta fase.

---

## 11. APIs e permissões

### OWNER

Rotas em `CompanyRoutes.ts`, autenticadas com cookie tenant:

- `GET /api/companies/:id/billing` — `COMPANY_BILLING_READ`
- `GET /api/companies/:id/payments` — `COMPANY_BILLING_READ`
- `POST /api/companies/:id/payments` — `COMPANY_PAYMENT_SUBMIT`

`rbac.ts` atribui estas permissões só ao OWNER. ADMIN, MANAGER, EMPLOYEE e CLIENT não as têm. Teste unitário `commercial-permissions`.

O controller passa `req.user.companyId` como tenant. `assertSameTenant` devolve 404 se o `:id` for de outra empresa. Teste Mongo de isolamento presente.

O OWNER a chamar `POST /api/platform/payments/:id/confirm` com cookie tenant recebe 401. Teste Mongo presente.

As rotas de billing não usam `requireOperationalCompany`, o que permite regularização com a operação condicionada, alinhado com o desenho de a Fase 4 ainda não aplicar suspensão financeira.

Não há rota tenant para PriceBook, confirmação ou atribuição Founder.

### Plataforma

Todas as rotas comerciais usam `requirePlatformAdmin` e `requirePermission`. O middleware lê `platformAccessToken`, não o cookie tenant.

- `GET /price-book`, `GET /price-book/history` — `PLATFORM_PRICE_READ`
- `PATCH /price-book` — `PLATFORM_PRICE_UPDATE`
- `GET /subscriptions` — `PLATFORM_SUBSCRIPTION_READ`
- `GET /payments` — `PLATFORM_PAYMENT_READ`
- `POST /payments`, confirm, reject — `PLATFORM_PAYMENT_RECORD`
- `GET /founder-counter` — `PLATFORM_FOUNDER_READ`

Administrador sem `PLATFORM_PAYMENT_RECORD` recebe 403 na confirmação. Teste Mongo presente.

A presença de botões na UI não foi usada como prova de segurança.

---

## 12. Isolamento multi-tenant

O isolamento comercial está no backend: `assertSameTenant` e permissões de role. O teste Mongo «OWNER não consulta billing de outra empresa» espera 404.

Não há teste Mongo de ADMIN tenant a `GET /billing` (deve ser 403 por falta de permissão). O unitário de RBAC cobre a ausência da permissão.

A autenticação tenant e a autenticação de plataforma permanecem separadas: cookies, JWT e middlewares distintos.

---

## 13. Integração com Fases 1, 2 e 3

### Fase 1

Cookies e sessões administrativas continuam separados. MFA TOTP no login de plataforma. Rotas comerciais exigem `requirePlatformAdmin`. Teste isolado `platform-foundations.mongo.test.ts`: **11/11 passou**. A suite completa do servidor, que inclui as fundações, passou.

### Fase 2

`AuthService.register` exige PriceBook activo para o país. Teste Mongo «recusa o registo público quando não há preço activo» presente. Trial, aprovação e confirmação de e-mail mantêm-se. Extensão após pagamento confirmado recusada. Teste Mongo da Fase 2 presente. Ficheiro da Fase 2: 25 casos `it(`. Incluído na suite completa do servidor, que passou.

`TrialStartService` passa a persistir `country` na assinatura.

### Fase 3

Pedidos de desactivação/reactivação não cancelam a Subscription. Testes da Fase 3 continuam a afirmar `subscription.status === "trialing"` após decisão operacional. Pagamento confirmado no teste da Fase 4 não altera `Company.isActive`. `hasIndependentBlock` continua `false`.

Não foi encontrada alteração da Fase 4 que cancele automaticamente a assinatura ou misture estado operacional com estado comercial.

Regressão observada nesta auditoria: nenhuma falha da suite completa do servidor. A suite do cliente falhou em `RegisterPage`, ficheiro da Fase 2, já conhecido como F2-18 e timeouts.

---

## 14. Empresas antigas

`requireCommercialCompany` exige `country` e `approvalStatus`. Sem isso, ou sem Subscription vigente, as rotas comerciais lançam `COMMERCIAL_DATA_MISSING` com HTTP 409. O código não cria contrato, pagamento, país, moeda nem vaga Founder.

`CompanyAccessPolicy.evaluate` devolve `LEGACY_COMMERCIAL_DATA_MISSING` sem 500 no teste unitário da Fase 1. A política continua desligada das rotas.

Teste Mongo da Fase 2: empresa antiga não inicia trial nem é activada automaticamente.

Não existe teste Mongo da Fase 4 que chame `GET /billing` ou `POST /payments` numa empresa antiga e afirme 409, ausência de 500 e ausência de escrita comercial.

A UI OWNER mostra o erro de billing num alerta. Sem teste autenticado no browser.

A consulta administrativa de empresas antigas na listagem de assinaturas só inclui documentos Subscription existentes. Empresas sem assinatura não aparecem nessa lista. A arquitectura prevê consulta administrativa; a listagem comercial actual não substitui essa consulta.

---

## 15. Notificações e auditoria

`CommercialNotificationService` notifica submissão, confirmação e rejeição, depois do commit, via `safeNotify`. Falha de notificação é registada e não reverte o pagamento.

Notificações de plataforma usam índice único `{ recipientType, recipientId, eventType, milestoneKey }`. Notificações tenant `Notification` não têm índice único de idempotência. Uma repetição de `safeNotify` após falha parcial pode duplicar o aviso ao OWNER.

Alteração de PriceBook é auditada, não notificada. Aceitável face à Fase 7, que completa o calendário comercial.

`PlatformAuditService.record` só cria documentos. O schema não impede update ou delete ao nível da base. A aplicação não expõe rota de alteração. Append-only de aplicação, sem enforcement na base. Fase 7 completa a rastreabilidade.

A auditoria corre depois do commit, também em `safeAudit`. Falha de auditoria não reverte o pagamento e fica no log.

Não confundir estes avisos mínimos com o sistema completo da Fase 7.

---

## 16. Interface

### OWNER — `CompanyPage`

Com API mockada, o teste mostra «Assinatura e pagamentos», «Submetido» e «Proposta:». A página mostra estado, fim do trial, preço proposto ou acordado, moeda, período, vencimento, histórico e formulário. Métodos dependem de `billing.country === "BR"`. O país não aparece como campo rotulado. Loading do submit: «A submeter...». Erro de billing em alerta.

A UI usa `company.id` da empresa carregada na sessão. A protecção real está no backend.

### Administrador — `PlatformHomePage`

Mostra vagas Founder, PriceBook, histórico, pagamentos pendentes com confirmar/rejeitar, registo de pagamento recebido e lista de assinaturas, filtrados por permissão. Pagamentos pendentes mostram `companyId`, não o nome da empresa. Estados vazios existem para preços e, no padrão da página, para listas.

Testes de componente com API mockada. A suite comercial focada passou **3 ficheiros, 56 testes**.

A UI não foi exercida com sessão real.

---

## 17. Testes executados

Timeouts não foram aumentados. Não há `.only` nem `.skip` nos testes. A pesquisa de `.skip` só encontrou a propriedade `summary.skipped` em testes de lembretes.

### Typecheck

| Comando | Resultado |
|---------|-----------|
| `server`: `tsc --noEmit` | passou, exit 0 |
| `client`: `tsc -b --noEmit` | passou, exit 0 |

### Servidor

| Execução | Resultado |
|----------|-----------|
| Unitários comerciais `BillingPeriodService`, `commercial-market`, `commercial-permissions`, `PriceBookService` | 14/14 passou, na sessão anterior desta auditoria |
| Fase 4 Mongo isolada | 13/13 passou, na sessão anterior desta auditoria |
| Fase 2 Mongo isolada | 25/25 passou, na sessão anterior desta auditoria |
| Fase 1 foundations isolada | 11/11 passou, nesta continuação |
| Suite completa do servidor | **138 ficheiros, 1692 testes, 0 falhas, 0 ignorados**, 325,13 s |

O ficheiro da Fase 3 contém 22 casos `it(`. A suite completa inclui esse ficheiro.

### Cliente

| Execução | Resultado |
|----------|-----------|
| `CompanyPage` + `PlatformHomePage` + `companyPermissions` | 3 ficheiros, 56/56 passou |
| `RegisterPage` isolado, antes da suite completa | 12/12 passou, na sessão anterior desta auditoria |
| Suite completa do cliente | **151 ficheiros, 1725 testes, 2 falhas, 1723 aprovados, 0 ignorados**, 558,08 s, exit 1 |
| `RegisterPage` isolado, depois da suite completa | 12/12 passou |

Falhas da suite completa do cliente:

1. `RegisterPage` › `shows timezone validation when IANA validation fails` — timeout 5000 ms.
2. `RegisterPage` › `calls register with the selected IANA timezone in the payload` — timeout 5000 ms. Este é o caso F2-18.

Os testes comerciais de `CompanyPage` e `PlatformHomePage` não falharam nesta execução completa.

### Distinção de evidência

**Mongo real / HTTP real:** preços, trial, Pix/BRL, isolamento 404, permissões, Founder concorrente, confirmação concorrente, preço acordado, renovação antecipada, regularização tardia, rejeição, idempotência da mesma chave, registo administrativo, gate de preço, recusa de extensão após pagamento.

**Mocks:** UI OWNER e admin; `AuthService` unitário com PriceBook mockado; Resend mockado nos testes Mongo.

**Não executado:** ver secções 7, 14, 18 e 19.

---

## 18. F2-18

1. Teste exacto: `client/src/pages/RegisterPage.test.tsx`, caso `calls register with the selected IANA timezone in the payload`. Espera o botão `Criando conta...` depois do clique em criar conta.
2. Resultados anteriores: o relatório da Fase 2, o da Fase 3, o da implementação da Fase 4 e a auditoria da Fase 3 já registam F2-18 e timeouts de 5000 ms. Na implementação da Fase 4, a suite completa do cliente falhou F2-18; a repetição isolada chegou a falhar e depois a passar.
3. Isolado nesta auditoria, antes da suite completa: 12/12 passou.
4. Suite completa nesta auditoria: o caso F2-18 falhou por timeout de 5000 ms. O caso vizinho de validação IANA também excedeu 5000 ms.
5. Isolado depois da suite completa: 12/12 passou.
6. Evidência: instabilidade de teste/ambiente sob carga da suite completa. Nesta execução a falha foi timeout, não a asserção de `Criando conta...` já ausente. Não há evidência nova de bug funcional no envio do timezone IANA: o isolado passou e o payload continua a ser o objecto do teste. A falha também não fica resolvida.
7. Impacto: a suite completa do cliente não fechou verde. A confiança nos resultados de UI fica limitada. Os testes comerciais mockados passaram na execução focada e não foram as falhas da suite completa.

---

## 19. Browser e validação autenticada

A API local não estava em execução. Não foram criadas contas, não foi feito login e não foram alterados dados persistentes. Arrancar a API contra `server/.env` poderia atingir dados reais; isso não foi feito.

Observado no Vite `http://localhost:5173/`:

- `/company` sem sessão redireccionou para `/login`;
- `/platform` sem API mostrou retry de rede;
- `/platform/login` mostrou Email, Palavra-passe, Código TOTP e Entrar.

Não validado no browser com sessão:

- OWNER consulta billing;
- OWNER submete pagamento;
- administrador consulta pagamentos;
- administrador confirma ou rejeita;
- administrador altera PriceBook;
- utilizador sem permissão;
- tentativa de acesso a dados de outra empresa.

Distinção:

| Tipo | Estado |
|------|--------|
| Teste de componente | executado, API mockada |
| Teste de integração HTTP | executado nos testes Mongo com cookies de teste |
| Browser autenticado | não executado |

A UI autenticada **não** foi validada.

---

## 20. Âmbito da Fase 8

Especificação, secção 19:

- Fase 8: «Integração, concorrência e regressão» / «Validar o funcionamento integrado».
- «Não há gateway, webhook, débito recorrente, cobrança automática».
- Pagamentos manuais: Brasil Pix; Portugal MB WAY ou transferência; confirmação administrativa.

A referência do relatório de implementação da Fase 4 a «gateway, webhooks» na Fase 8 é uma **interpretação incorrecta** face à especificação aprovada. Não é decisão aprovada. Não é apenas uma referência futura documentada na especificação.

O código da Fase 4 não introduz gateway nem webhook.

A Fase 8 aprovada continua a ser validação integrada, concorrência e regressão. Os testes de concorrência da Fase 4 não substituem a Fase 8.

---

## 21. Defeitos encontrados

### F4-A01 — Estado comercial pode ficar `past_due` depois de pagamento confirmado

- **Tipo:** defeito confirmado
- **Severidade:** alta
- **Ficheiro:** `server/src/modules/platform/services/SubscriptionService.ts`, `evaluateAndPersistStatus` (linhas 98–166); `evaluateAllCurrent` (179–191); `server/src/modules/platform/scheduler/SubscriptionStatusScheduler.ts`; leituras em `PaymentService.getBillingForCompany` e `SubscriptionService.listForPlatform`
- **Comportamento actual:** o método calcula `nextStatus` a partir do documento em memória e faz `findByIdAndUpdate` de `status` e `graceEndsAt` sem reler `currentPeriodEnd` e sem pré-condição do estado actual. Se o scheduler, ou uma leitura, tiver carregado a assinatura ainda vencida e a confirmação gravar um período novo entretanto, a avaliação atrasada pode persistir `past_due` por cima do estado pago. Com `status === past_due`, as avaliações seguintes não restauram `active`, porque a transição para `past_due` só é considerada a partir de `active`.
- **Comportamento esperado:** a persistência do estado comercial deve usar o período vigente no momento da escrita. Uma assinatura com período pago actual deve permanecer `active` (ou `trialing` durante o trial). Uma avaliação atrasada não pode gravar `past_due` sobre um período já regularizado. `past_due` indevido deve poder ser reconciliado com o período actual.
- **Evidência:** leitura do código citado. Sem teste de corrida scheduler/confirmação. Sem teste do scheduler.
- **Impacto:** o estado comercial da Subscription pode contradizer o pagamento confirmado. A Fase 5 usará esse estado na autorização efectiva. Montantes e períodos do pagamento podem permanecer correctos enquanto o estado persistido fica errado.
- **Fase responsável:** 4
- **Correcção antes do commit:** sim

### F4-A02 — Actualização do PriceBook fora de transacção

- **Tipo:** risco potencial
- **Severidade:** média
- **Ficheiro:** `server/src/modules/platform/services/PriceBookService.ts`, `updateActivePrice` (98–166)
- **Comportamento actual:** desactiva a linha actual com `save` e só depois cria a nova linha activa. Sem transacção. Duas alterações concorrentes podem competir. Falha no `create` depois do `save` pode deixar o país sem preço activo.
- **Comportamento esperado:** a troca do preço activo deve ser atómica. O índice único parcial reduz o risco de dois activos, mas não impede a janela sem preço activo.
- **Evidência:** leitura do código. Sem teste de concorrência da alteração de preços.
- **Impacto:** registo público e primeiro pagamento podem receber `PRICE_BOOK_UNAVAILABLE` até nova alteração. Contratos já acordados não são reescritos por este caminho.
- **Fase responsável:** 4
- **Correcção antes do commit:** sim, pelo risco de ficar sem preço activo

### F4-A03 — Registo administrativo de pagamento não é uma única operação

- **Tipo:** risco potencial
- **Severidade:** média
- **Ficheiro:** `server/src/modules/platform/services/PaymentService.ts`, `registerByAdministrator` (136–162)
- **Comportamento actual:** `submit` grava `submitted` e notifica; `confirm` corre depois. Se `confirm` falhar, o pagamento pode permanecer `submitted`.
- **Comportamento esperado:** o relatório de implementação afirma registo e confirmação na mesma transacção de confirmação. O código actual separa as duas fases. Ou a operação é atómica, ou a documentação e a UI devem tratar o estado intermédio `submitted` como resultado possível.
- **Evidência:** leitura do código. O teste Mongo do registo administrativo só cobre o caminho de sucesso.
- **Impacto:** o administrador pode ver um pagamento pendente após um registo que pretendia confirmar de imediato. A unique de `submitted` impede um segundo pendente.
- **Fase responsável:** 4
- **Correcção antes do commit:** recomendada; o caminho de sucesso está testado

### F4-A04 — `hadPreviousPaidContract` fora da sessão da transacção

- **Tipo:** risco potencial
- **Severidade:** média
- **Ficheiro:** `server/src/modules/platform/services/PaymentService.ts` (296–298); `SubscriptionService.hadPreviousPaidContract` (79–96)
- **Comportamento actual:** a consulta de contrato cancelado pago não usa a sessão da confirmação.
- **Comportamento esperado:** a elegibilidade Founder deve ver o mesmo snapshot transaccional que a atribuição.
- **Evidência:** leitura do código. O cancelamento completo é Fase 6; hoje pode não haver assinaturas `cancelled` em produção.
- **Impacto:** quando a Fase 6 existir, uma corrida pode atribuir Founder indevidamente ou recusá-lo. Na Fase 4 o ramo está preparado e pouco exercitável.
- **Fase responsável:** 4, com efeito pleno na Fase 6
- **Correcção antes do commit:** recomendada como endurecimento; o ciclo de cancelamento continua na Fase 6

### F4-A05 — Confirmação concorrente do mesmo pagamento pode devolver 409

- **Tipo:** risco potencial
- **Severidade:** baixa
- **Ficheiro:** `PaymentService.confirm` (320–338); teste Mongo «confirmação concorrente do mesmo pagamento aplica um único período»
- **Comportamento actual:** o teste exige 200 em ambos os pedidos. O código lança 409 se o `findOneAndUpdate` condicional não encontrar `submitted`.
- **Comportamento esperado:** repetição da confirmação deve ser idempotente, ou o contrato HTTP deve aceitar o conflito sem segundo efeito.
- **Evidência:** o teste passou nesta auditoria. O 409 não foi observado. O código admite-o.
- **Impacto:** o segundo administrador pode ver erro apesar de o pagamento já estar confirmado e sem segundo período.
- **Fase responsável:** 4
- **Correcção antes do commit:** não bloqueia sozinha; o efeito financeiro duplicado está protegido pelo teste que passou

### F4-A06 — Relatório de implementação descreve mal a Fase 8

- **Tipo:** contradição documental
- **Severidade:** baixa
- **Ficheiro:** `docs/tasks/schedulerpro-phase-4-commercial-management.md`, secção 15
- **Comportamento actual:** Fase 8 descrita com gateway e webhooks.
- **Comportamento esperado:** Fase 8 = validação integrada. Sem gateway e sem webhook, conforme a especificação.
- **Evidência:** secção 19 da especificação e linha 40 do mesmo documento.
- **Impacto:** risco de âmbito incorrecto em fases seguintes. Sem efeito no código actual.
- **Fase responsável:** documentação da Fase 4
- **Correcção antes do commit:** sim, documental

---

## 22. Riscos e lacunas

### Falta de cobertura

| ID | Lacuna | Fase |
|----|--------|------|
| F4-A07 | Teste de rollback Founder após reserva da última vaga e antes do commit. **Não existe.** | 4 |
| F4-A08 | Mesma `idempotencyKey` com fingerprint diferente. Código presente, teste ausente. A Fase 0 lista este teste como obrigatório da Fase 4. | 4 |
| F4-A09 | Empresa antiga em `GET /billing` e `POST /payments` com Mongo real. | 4 |
| F4-A10 | Scheduler e `evaluateAllCurrent` sem teste. Corrida com confirmação sem teste. | 4 |
| F4-A11 | Primeiro pagamento depois do fim do trial, em Mongo. | 4 |
| F4-A12 | Pagamento no dia do vencimento, em Mongo. | 4 |
| F4-A13 | Extensão de trial antes do primeiro pagamento, com período a começar no `trialEndsAt` estendido, em Mongo da Fase 4. | 4 |
| F4-A14 | ADMIN tenant nas rotas de billing, HTTP 403. | 4 |
| F4-A15 | Sequência civil completa 31/01→31/05 num único teste. Cobertura parcial no unitário. | 4 |
| F4-A16 | Falha de notificação comercial sem reverter pagamento. O padrão `safeNotify` existe; o teste Mongo da Fase 3 cobre o padrão operacional, não o comercial. | 4 / 7 |

### Comportamento não testado

- Browser autenticado OWNER e administrador. F4-A17.
- Execução real do processo com `SubscriptionStatusScheduler`.
- Duas alterações concorrentes do PriceBook.
- Falha de `confirm` depois de `registerByAdministrator`.

### Riscos potenciais adicionais

- **F4-A18.** Scheduler sem claim atómico Mongo, apesar da estratégia da Fase 0. Severidade média em várias instâncias. Fase 4.
- **F4-A19.** `FounderCounter.usedSlots` sem `max: 5` no schema. A protecção depende da operação condicional. Severidade baixa.
- **F4-A20.** Preço founder proposto na submissão pode divergir do valor confirmado se a última vaga for tomada entretanto. A UI distingue proposta e acordo. Documentado no relatório de implementação. Severidade baixa.
- **F4-A21.** Notificações tenant sem idempotência única. Severidade baixa; calendário completo na Fase 7.
- **F4-A22.** `ensureInitialCatalog` em leituras pode escrever. Severidade baixa.
- **F4-A23.** Suite do cliente instável (F2-18 e timeouts). Severidade média para confiança dos resultados.
- **F4-A24.** Fingerprint de pagamento diverge da lista conceptual da Fase 0. Severidade baixa, com teste de conflito ainda em falta (F4-A08).

### Decisão adiada para fase posterior

- Fase 5: `CompanyAccessPolicy` nas rotas, suspensão financeira, suspensão administrativa, bloqueio operacional após tolerância. `hasIndependentBlock` continua `false`. `past_due` persistido com `Company.isActive === true` é esperado nesta fase.
- Fase 6: cancelamento e reentrada completos.
- Fase 7: calendário comercial completo de notificações e auditoria.
- Fase 8: validação integrada. Sem gateway e sem webhook no âmbito aprovado.
- Correcção financeira com `correctsPaymentId`: prevista na Fase 0 e na especificação; não encontrada como entrega da Fase 4 no código actual.

---

## 23. Classificação A/B/C

**C — NÃO VALIDADA.**

A não se aplica: há defeito de concorrência no estado comercial, faltam validações obrigatórias e a suite do cliente falhou.

B não se aplica: B exige ausência de evidência de defeitos críticos que invalidem a implementação. F4-A01 é um defeito confirmado de concorrência na persistência do estado da Subscription, com `past_due` potencialmente permanente após pagamento. A integridade Founder também não está demonstrada no rollback. A Fase 0 exige o teste de fingerprint divergente, que não existe.

C aplica-se por:

- problema de concorrência no estado comercial (F4-A01);
- evidência insuficiente de rollback Founder, idempotência completa, empresas antigas, scheduler e browser autenticado;
- suite completa do cliente com falhas.

A ausência de suspensão financeira da Fase 5 não entra nesta classificação.

Os testes do servidor terem passado não altera C.

---

## 24. Recomendação para commit

| # | Pergunta | Resposta |
|---|----------|----------|
| 1 | A Fase 4 está tecnicamente validada? | Não. Classificação C. |
| 2 | As regras comerciais foram respeitadas? | As regras principais de país, moeda, métodos, trial, P9 e preço acordado estão no código e em testes parciais. A persistência do estado comercial não está protegida contra a corrida F4-A01. |
| 3 | A integridade dos pagamentos está demonstrada? | Parcialmente. Confirmação transaccional, um período na confirmação concorrente e preço acordado estão testados. Rollback Founder, fingerprint divergente e atomicidade do PriceBook não estão demonstrados. |
| 4 | A concorrência Founder está suficientemente protegida? | A última vaga concorrente passou em Mongo real. O rollback após reserva da vaga não está testado. `findOneAndUpdate` não basta como prova. |
| 5 | A imutabilidade dos preços está garantida? | O acordo da Subscription permanece após alteração da tabela, com teste Mongo. A troca do PriceBook activo não é atómica. |
| 6 | A integração com as Fases 1, 2 e 3 está preservada? | A suite completa do servidor passou. Os testes das Fases 1–3 incluídos nessa suite passaram. Não foi encontrada regressão de cancelamento automático da Subscription. |
| 7 | Existem falhas de testes que impedem confiar nos resultados? | Sim. A suite completa do cliente falhou 2 testes, incluindo F2-18. F2-18 não está resolvida. |
| 8 | O fluxo autenticado OWNER/admin foi realmente validado? | Não. Só testes mockados, HTTP de teste e browser sem sessão. |
| 9 | Existem riscos que devem ser corrigidos antes do commit? | Sim. F4-A01, o teste de rollback Founder, o teste de fingerprint divergente, e as lacunas de empresas antigas e scheduler. F4-A02 deve ser tratado pelo risco de ficar sem preço activo. |
| 10 | A Fase 4 está apta para decisão de commit? | Não. |
| 11 | A Fase 5 pode começar depois da decisão sobre a Fase 4? | Não, enquanto a Fase 4 não estiver validada. A Fase 5 depende do estado comercial e dos períodos desta fase. |

**Recomendação: NÃO APTA PARA COMMIT.**

Não foi executado commit, push, merge nem início da Fase 5. A decisão seguinte pertence ao utilizador.

---

## 25. Estado Git final

Comandos de leitura executados depois de criar este relatório: `git status --short --branch`, `git rev-parse`, `git diff --stat` e `git ls-files --others --exclude-standard`.

| Item | Valor confirmado |
|------|------------------|
| Branch | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Commit | nenhum |
| Push | nenhum |
| Ficheiros modificados rastreados | 26, os mesmos do início |
| Diff rastreado | 26 files changed, 1660 insertions(+), 27 deletions(-) |

A única diferença face ao estado inicial é a criação deste ficheiro:

- `docs/reports/schedulerpro-phase-4-final-read-only-audit.md`

Os untracked da Fase 4 permanecem iguais aos do início. Nenhum outro ficheiro foi alterado por esta auditoria. Não houve tentativa de reversão.

`stash@{0}: On develop: wip-fe-audit-wave` permanece intacto.
