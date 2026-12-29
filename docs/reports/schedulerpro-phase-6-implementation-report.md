# Relatório de implementação — Fase 6: Cancelamento comercial e reentrada

**Data:** 29/12/2026  
**Tipo:** Relatório de implementação.  
**Branch:** `feature/platform-phase-6-cancellation-reentry`  
**HEAD:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 7 não foi iniciada.

**Classificação:** **IMPLEMENTAÇÃO CONCLUÍDA.**

A conclusão da implementação não autoriza o commit. A Fase 6 deve passar por auditoria independente read-only antes de qualquer decisão de integração.

O fluxo autenticado da interface não foi verificado no browser: a API em `http://localhost:3000` e o frontend em `http://localhost:5173` não estavam em execução. Não se usou a base de produção.

---

## 1. Resumo

A Fase 6 implementa o cancelamento comercial pedido pelo OWNER e a reentrada da mesma empresa, com nova aprovação administrativa. O cancelamento não apaga dados, não altera `User.isActive` e não depende do scheduler para fechar o acesso. A reentrada cria uma assinatura nova, preserva a cancelada, não concede teste gratuito e não recupera o preço Founder.

A protecção do trial e do Founder foi aplicada antes de o sistema passar a gravar cancelamentos reais. `TrialStartService` continua a iniciar o primeiro trial, incluindo a recuperação de uma assinatura vigente incompleta sem `trialStartedAt`. Depois de existir uma assinatura cancelada, ou numa assinatura de reentrada com `founderEligible` falso, não nasce outro trial.

---

## 2. Decisões técnicas

- A data efectiva do cancelamento é calculada pelos pagamentos confirmados. Sem período pago vigente ou futuro, o cancelamento é imediato. Períodos em falta, sobrepostos ou diferentes de `currentPeriodEnd` recusam o pedido com erro de domínio.
- Um pagamento apenas submetido não conta como período pago.
- O cancelamento agendado mantém o estado compatível com o período pago. O acesso fecha em `cancelEffectiveAt`, mesmo que o estado ainda não tenha sido persistido como `cancelled`.
- A efectivação persiste `cancelled` de forma idempotente e audita `PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE` uma vez.
- A reentrada usa a colecção `reentry_requests`, distinta dos pedidos operacionais da Fase 3.
- A assinatura nova nasce `past_due`, sem datas de teste, `founder` falso, `founderEligible` falso, `priceKind` standard e `agreedAmount` igual ao preço standard vigente do país.
- Pedidos operacionais pendentes não são aprovados, recusados nem apagados pela reentrada. Também não substituem a aprovação da reentrada e não alteram `isActive`.
- `PaymentService.confirm` passa a tocar o documento da empresa na mesma transacção, para serializar com o cancelamento. A auditoria de pagamento confirmado permanece depois do commit, como na Fase 4.
- `GET /billing` devolve a assinatura cancelada e o histórico de pagamentos quando já não existe assinatura vigente.

Estas decisões estão também registadas em `docs/reports/schedulerpro-platform-administration-commercial-design.md`, no fim da secção 10.

---

## 3. Ficheiros

### Criados

- `server/src/modules/platform/services/cancellation-date.ts`
- `server/src/modules/platform/services/SubscriptionCancellationService.ts`
- `server/src/modules/platform/services/ReentryService.ts`
- `server/src/modules/platform/models/ReentryRequest.model.ts`
- `server/src/modules/companies/controllers/CompanyCommercialLifecycleController.ts`
- `server/src/modules/platform/controllers/PlatformReentryController.ts`
- `server/tests/unit/platform/cancellation-date.test.ts`
- `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`
- `docs/reports/schedulerpro-phase-6-implementation-report.md`

### Alterados

- `server/src/modules/platform/models/Subscription.model.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/PaymentService.ts`
- `server/src/modules/platform/services/CompanyAccessPolicy.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/constants/permissions.ts`
- `server/src/constants/rbac.ts`
- `server/src/constants/http-messages.ts`
- `server/tests/unit/platform/CompanyAccessPolicy.test.ts`
- `server/tests/unit/platform/commercial-permissions.test.ts`
- `client/src/types/company.ts`
- `client/src/api/endpoints/company.api.ts`
- `client/src/api/endpoints/platform.api.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/company/CompanyPage.test.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- `client/src/pages/platform/PlatformHomePage.test.tsx`
- `docs/reports/schedulerpro-platform-administration-commercial-design.md`

Os relatórios de auditoria anteriores não foram reescritos. `docs/reports/schedulerpro-phase-6-read-only-audit.md` e `docs/reports/schedulerpro-phase-6-git-divergence-report.md` permanecem untracked.

---

## 4. Rotas e permissões

| Rota | Permissão | Quem |
|------|-----------|------|
| `POST /api/companies/:id/subscription/cancel` | `COMPANY_SUBSCRIPTION_CANCEL` | OWNER |
| `GET /api/companies/:id/reentry` | `COMPANY_REENTRY_REQUEST` | OWNER |
| `POST /api/companies/:id/reentry` | `COMPANY_REENTRY_REQUEST` | OWNER |
| `GET /api/platform/reentries` | `PLATFORM_REENTRY_REVIEW` | administrador global |
| `POST /api/platform/reentries/:id/approve` | `PLATFORM_REENTRY_REVIEW` | administrador global |
| `POST /api/platform/reentries/:id/reject` | `PLATFORM_REENTRY_REVIEW` | administrador global |

`COMPANY_SUBSCRIPTION_CANCEL` e `COMPANY_REENTRY_REQUEST` ficam só no OWNER. ADMIN, MANAGER e EMPLOYEE não as recebem. Outro tenant recebe 404. As rotas de cancelamento e reentrada não usam o middleware operacional, para o OWNER poder pedi-las com a empresa bloqueada.

---

## 5. Regras de cancelamento

- Só o OWNER da própria empresa pede o cancelamento. Não há aprovação discricionária do administrador global.
- Com período pago confirmado ainda vigente ou futuro, `cancelEffectiveAt` é o fim do último período pago. O exemplo comercial 10/01–10/02, renovação antecipada até 10/03 e pedido em 07/02 produz `cancelEffectiveAt` em 10/03.
- Sem período pago vigente ou futuro, incluindo trial sem pagamento confirmado e `past_due` sem período restante, o cancelamento é imediato.
- O trial não prolonga o cancelamento.
- Pagamentos e períodos anteriores não são alterados.
- As datas são persistidas em UTC.
- Inconsistência entre pagamentos confirmados e a assinatura recusa o pedido e não inventa uma data.
- O cancelamento comercial é independente da desactivação operacional da Fase 3.
- A empresa, os pagamentos, as assinaturas anteriores, clientes, utilizadores, serviços e agendamentos permanecem.
- O pedido é persistido e auditado.
- Novos pagamentos ficam bloqueados quando já existe `cancelEffectiveAt`.
- A autorização usa a data efectiva e o instante actual.
- Suspensões financeiras e administrativas continuam independentes.
- O pedido é idempotente. Pedidos concorrentes não criam cancelamentos incompatíveis.
- A transacção toca o documento da empresa, audita na mesma transacção e trata conflitos de escrita.
- `User.isActive` não muda.
- Uma assinatura cancelada não é reaberta.

---

## 6. Regras de reentrada

- A empresa cancelada pode pedir um novo contrato com o mesmo `companyId`.
- O registo público não é reutilizado.
- A reentrada exige nova aprovação administrativa.
- A aprovação cria uma assinatura nova. A anterior permanece cancelada.
- Não há novo trial. Não há recuperação de preço Founder.
- O histórico de pagamentos e da assinatura anterior permanece consultável.
- A reentrada não remove bloqueio administrativo nem suspensão administrativa.
- O pedido do OWNER não cria empresa, não cria assinatura de imediato, não activa a empresa e fica pendente.
- A decisão volta a verificar o estado comercial dentro da transacção.
- Pedidos operacionais pendentes permanecem independentes, conforme a secção 2.

---

## 7. Protecção do trial

`TrialStartService.evaluateAndStart` não inicia trial quando existe assinatura cancelada ou quando a assinatura vigente tem `founderEligible` falso. A confirmação repetida de e-mail e a aprovação repetida do registo continuam idempotentes no primeiro trial. A recuperação de uma assinatura vigente incompleta, sem histórico cancelado, continua a iniciar o trial. A reentrada não chama `TrialStartService` para criar teste.

O teste Mongo da Fase 6 cobre trial inicial, confirmação repetida, aprovação repetida, assinatura cancelada e reentrada sem novo trial. A regressão da Fase 2 cobre o primeiro trial e a assinatura vigente incompleta.

---

## 8. Protecção Founder

`founderEligible` é o critério persistente. A reentrada grava `founderEligible: false`. Qualquer assinatura cancelada torna a empresa inelegível, mesmo sem pagamento confirmado. `hadPreviousPaidContract` deixa de ser o único critério. As leituras relevantes de Founder na confirmação usam a sessão. O cancelamento não devolve vaga. Os preços antigos não são reescritos.

No teste Mongo de reentrada, o primeiro pagamento da nova assinatura ficou com 79,99 EUR, `founder` falso e `usedSlots` 0.

---

## 9. Concorrência e transacções

Cancelamento, reentrada e confirmação de pagamento usam `withCompanyLifecycleTransaction` e tocam o documento da empresa. O índice parcial único de assinatura vigente impede duas assinaturas correntes. O índice parcial único de reentrada pendente impede dois pedidos pendentes. Erro 11000 na reentrada devolve o pedido pendente existente.

Os testes Mongo cobrem:

- dois cancelamentos concorrentes, com uma só assinatura;
- dois pedidos de reentrada concorrentes, com um só pendente;
- duas aprovações concorrentes, com uma só assinatura vigente;
- confirmação antes do cancelamento, com `cancelEffectiveAt` igual ao fim do período pago;
- cancelamento antes da confirmação, com pagamento ainda `submitted` e sem período pago;
- confirmação e cancelamento em paralelo, com estado final sem período pago para além do cancelamento.

---

## 10. Auditoria e integridade

Na mesma transacção da escrita comercial:

- `PLATFORM_SUBSCRIPTION_CANCEL_REQUESTED`
- `PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE`
- `PLATFORM_REENTRY_REQUESTED`
- `PLATFORM_REENTRY_APPROVED`
- `PLATFORM_REENTRY_REJECTED`

O teste de cancelamento imediato confirma os dois eventos de cancelamento. Não há duas assinaturas vigentes. A assinatura cancelada permanece. A empresa não é eliminada.

---

## 11. Resultados exactos dos testes

Comandos executados nesta sessão. `MONGO_URI` foi exportado para `mongodb://127.0.0.1:27017/schedulerpro_vitest_env_placeholder` nos testes de servidor que usam Mongo. Não se aumentaram timeouts. Não se usou `.only` nem `.skip`.

| Comando | Resultado |
|---------|-----------|
| `server`: `npx tsc --noEmit` | exit 0 |
| `client`: `npx tsc -b --noEmit` | exit 0 |
| `server`: `npm test -- tests/unit/platform/cancellation-date.test.ts tests/unit/platform/CompanyAccessPolicy.test.ts tests/unit/platform/commercial-permissions.test.ts` | 3 ficheiros, 17 testes, 2,21 s, exit 0 |
| `client`: `npm test -- src/pages/company/CompanyPage.test.tsx src/pages/platform/PlatformHomePage.test.tsx` | 2 ficheiros, 53 testes, 44,38 s, exit 0 |
| `server`: `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` (primeira execução) | 1 ficheiro, 8 testes, 53,00 s, exit 0 |
| `server`: o mesmo ficheiro depois dos testes de instante exacto e corrida paralela | 1 ficheiro, 10 testes, 39,89 s, exit 0 |
| `server`: regressão conjunta Fases 2, 3, 4, 5 e 5.1 | 6 ficheiros, 93 passaram, 1 falhou, 146,74 s, exit 1 |
| `server`: `npm test -- tests/integration/platform/phase-2-registration-trial.mongo.test.ts tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` depois da correcção do trial incompleto | 2 ficheiros, 35 testes, 46,60 s, exit 0 |
| `server`: `npm test` | 145 ficheiros, 1745 testes, 410,11 s, exit 0 |
| `client`: `npm test` | 151 ficheiros, 1728 testes, 497,62 s, exit 0 |
| `server`: `npx tsc --noEmit` depois da correcção do trial | exit 0 |
| `client`: `npm run build` | exit 0, Vite built in 10,35 s |

A falha da regressão conjunta foi:

`tests/integration/platform/phase-2-registration-trial.mongo.test.ts` > `recupera de falha transitória, concorrência e assinatura vigente incompleta`

`AssertionError: expected false to be true` em `completed.started`. A guarda inicial tratava qualquer assinatura existente sem `trialStartedAt` como histórico comercial e impedia a recuperação da assinatura vigente incompleta do primeiro registo. A guarda passou a bloquear apenas histórico cancelado ou `founderEligible` falso. A Fase 2 e a Fase 6 passaram juntas depois dessa correcção. A suite completa do servidor passou a seguir.

Não houve testes skipped. Não houve timeout nesta sessão.

---

## 12. Testes não executados

- Fluxo autenticado no browser: API `3000` e frontend `5173` indisponíveis.
- Cancelamento público HTTP com token real depois de cancelamento comercial. A política `PUBLIC_CANCEL_EXISTING` foi avaliada no teste Mongo da Fase 6 e permanece permitida. A prova HTTP com token real continua a ser a da Fase 5.1, durante bloqueio comercial, não depois de `cancelled`.
- Os três instantes de `cancelEffectiveAt` em HTTP com o relógio real. A política foi avaliada com `evaluatedAt` antes, no instante exacto e depois.
- Falha injectada a meio da transacção de cancelamento ou reentrada, para provar rollback da auditoria.

---

## 13. Limitações

- A auditoria de `PLATFORM_PAYMENT_CONFIRMED` continua depois do commit, como na Fase 4. O cancelamento e a reentrada auditam dentro da transacção.
- `DELETE /api/companies/:id` continua sem middleware operacional. Não foi usado como cancelamento comercial.
- O lease de 55 segundos do scheduler (F4-R01) permanece. A autorização do cancelamento não depende desse lease.
- A efectivação persistida pode atrasar se o scheduler e as leituras comerciais não correrem. O acesso fecha na data mesmo assim.
- A interface foi coberta por testes de página, não por sessão autenticada no browser.
- Documentos antigos sem o campo `founderEligible` continuam elegíveis no primeiro contrato, salvo se já existir assinatura cancelada.

---

## 14. Confirmação de que a Fase 7 não foi iniciada

A Fase 7 não foi iniciada. Não há Redis nem infraestrutura nova. Não houve commit, push ou merge. `develop` permanece em `a615ab58a650c7bd7033f31c4fbd55f280701f0f`.

Mensagem de commit recomendada, quando for autorizada: `Implementa cancelamento comercial e reentrada da plataforma.`

A Fase 6 está pronta para auditoria independente read-only.
