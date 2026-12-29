# Auditoria técnica read-only da Fase 6 — Cancelamento comercial e reentrada

**Data:** 29/12/2026  
**Tipo:** Auditoria técnica exclusivamente read-only. Sem implementação.  
**Branch:** `develop`  
**HEAD:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, rebase, reset, stash ou checkout.  
**Código e testes:** não alterados.

A Fase 6 não foi iniciada.

**Classificação:** **B — APTA COM RESSALVAS.**

A implementação pode começar a partir desta base, desde que as ressalvas abaixo sejam tratadas no desenho. Não é A: os fluxos de cancelamento e reentrada não existem; há ganchos parciais que, sozinhos, não cumprem as regras aprovadas; e há caminhos latentes que passariam a ser bypass reais no momento em que uma assinatura for marcada `cancelled`. Não é C: a base Git está alinhada, o commit da Fase 5 + 5.1 está presente, e os problemas identificados são trabalho da própria Fase 6, não impedimentos para a começar.

---

## 1. Identificação da branch e estado Git

Checkpoint no início da auditoria:

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `develop` |
| HEAD completo | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Último commit | `a615ab5 Implementa política de acesso e suspensões comerciais da plataforma.` |
| `develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `origin/develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Staged | nenhum |
| Unstaged | nenhum |
| Untracked | nenhum |
| Working tree | limpo |

O commit da Fase 5 + 5.1 está presente. `develop` e `origin/develop` estão alinhadas. A base de código corresponde ao estado consolidado após a Fase 5.1.

A branch actual é `develop`, não uma branch de funcionalidade da Fase 6. Esta auditoria não criou branch nem alterou o repositório. A implementação, quando for autorizada, deve partir deste commit.

Não existe `docs/tasks` específico da Fase 6. As regras funcionais desta auditoria foram as do pedido. A especificação de produto consultada foi `docs/reports/schedulerpro-platform-administration-commercial-design.md` secções 9 e 10, e `docs/reports/schedulerpro-phase-0-technical-design.md`. A documentação não foi tratada como prova de implementação.

---

## 2. Resumo executivo

O cancelamento comercial e a reentrada **não estão implementados**. Não há rota, serviço, pedido persistido, botão de interface nem teste do fluxo.

Existem apenas ganchos:

- `Subscription.cancellationRequestedAt` e `Subscription.cancelEffectiveAt`, sempre `null` no código de produção, porque nenhum serviço os escreve.
- `CompanyAccessPolicy` bloqueia `TENANT_OPERATE` se `status === cancelled` ou se `cancelEffectiveAt <= evaluatedAt`.
- `FinancialExceptionService.grant` recusa excepção cujo `expiresAt` ultrapasse `cancelEffectiveAt`.
- Índice único parcial de uma assinatura vigente por empresa, excluindo `cancelled`.
- `SubscriptionService.hadPreviousPaidContract` usado na primeira confirmação de pagamento para recusar Founder se já existiu contrato cancelado com pagamento confirmado.
- Permissão `PLATFORM_REENTRY_REVIEW` declarada e não usada em nenhuma rota.

Comportamento real relevante:

1. `findCurrentByCompanyId` só lê `trialing`, `active` e `past_due`. Uma assinatura `cancelled` deixa de ser a assinatura vigente.
2. Sem assinatura vigente, a política regista `LEGACY_COMMERCIAL_DATA_MISSING`, não `SUBSCRIPTION_CANCELLED`. O ramo `status === cancelled` da política é hoje inalcançável pelo caminho normal de `evaluate`.
3. `SubscriptionService.decideStatus` nunca passa o estado a `cancelled`, mesmo que `cancelEffectiveAt` esteja no passado.
4. `PaymentService.confirm` e `submit` não lêem `cancelEffectiveAt`. Um pagamento confirmado pode criar período novo enquanto o cancelamento estiver só agendado.
5. `TrialStartService.evaluateAndStart`, chamado na verificação de e-mail e na aprovação de registo, cria assinatura `trialing` se não existir assinatura vigente. Depois de um cancelamento efectivo, isso seria um trial novo e uma reactivação de `Company.isActive`.
6. O registo público cria sempre empresa e OWNER novos. E-mail e nome de empresa são únicos. Não há reentrada pelo mesmo `companyId`.
7. Depois do cancelamento efectivo, `GET /billing` falharia com dados comerciais em falta, porque exige assinatura vigente. O histórico de pagamentos existe em `Payment`, mas a consulta comercial do OWNER deixaria de o mostrar.

---

## 3. Estado actual do cancelamento comercial

### 3.1 Existe mecanismo de pedido de cancelamento?

Não. Não há rota `POST` de cancelamento comercial, serviço de cancelamento, nem tipo de pedido equivalente. `OperationRequestType` só tem `deactivate` e `reactivate`. A UI de `CompanyPage` pede desactivação operacional e declara que essa desactivação não cancela a assinatura. Não há botão de cancelamento comercial.

`DELETE /api/companies/:id` é eliminação lógica (`deletedAt`), distinta do cancelamento comercial. Continua sem middleware operacional.

### 3.2 Existe campo de cancelamento agendado?

Sim, no schema, sem escrita de produção:

- `cancellationRequestedAt`
- `cancelEffectiveAt`

Nenhum ficheiro em `server/src` atribui estes campos. O único uso de escrita está no teste Mongo da Fase 5, que faz `Subscription.updateOne` directo para simular `cancelEffectiveAt`.

A especificação comercial ainda descreve estes campos como conceptuais. O schema já os tem; o fluxo não.

### 3.3 Como é calculada a data efectiva?

Não é calculada. A regra aprovada — fim do último período efectivamente pago, considerando todos os pagamentos confirmados — não está implementada.

### 3.4 Distingue período pago vigente de trial ou ausência de período pago?

Não para cancelamento. `PaymentService` e `BillingPeriodService` distinguem primeiro pagamento, renovação e trial para criar períodos. Não há decisão «imediato versus fim do último período pago».

### 3.5 Como se impede a operação depois da data efectiva?

Só se `cancelEffectiveAt` estiver preenchido. A política compara essa data com `evaluatedAt`. O scheduler de estado não é a fonte dessa recusa. Como nada preenche o campo, o bloqueio não ocorre no sistema real.

Se no futuro o estado passar a `cancelled` sem a política encontrar a assinatura vigente, o bloqueio operacional continua, mas pela razão `LEGACY_COMMERCIAL_DATA_MISSING`.

### 3.6 A CompanyAccessPolicy contempla cancelamento comercial?

Parcialmente. Lê `status === cancelled` e `cancelEffectiveAt <= evaluatedAt`. Não lê `cancellationRequestedAt`. Cancelamento agendado com data futura não bloqueia, o que está alinhado com «o acesso mantém-se até `cancelEffectiveAt`». Falta o fluxo que grave a data.

`PUBLIC_CANCEL_EXISTING` continua permitido salvo `COMPANY_NOT_FOUND`. `PUBLIC_BOOK` e `PUBLIC_RESCHEDULE` exigem operação autorizada.

### 3.7 Rotas que podem ignorar o bloqueio

Com a política actual, as rotas operacionais usam `requireOperationalCompany`. Rotas de consulta comercial do OWNER (`/access`, `/billing`, `/payments`, pedidos operacionais) não usam esse middleware, como na Fase 5.

`DELETE /api/companies/:id` continua a permitir eliminação lógica pelo OWNER sem política operacional.

Pagamentos: `POST /companies/:id/payments` não passa pela política operacional. Um cancelamento agendado não impede hoje a submissão nem a confirmação.

### 3.8 Pedidos repetidos ou concorrentes

Não há pedido de cancelamento. Não há idempotência nem transacção desse fluxo.

### 3.9 Preservação da subscrição histórica

O modelo permite várias assinaturas por empresa; o índice único parcial impede duas vigentes. `listForPlatform` já inclui `cancelled`. Não há transição para `cancelled`, portanto não há histórico de cancelamento produzido pelo sistema.

### 3.10 O que falta para implementar com segurança

Ver secção 11. O mínimo: serviço transaccional de pedido do OWNER, cálculo de `cancelEffectiveAt` a partir dos pagamentos confirmados, recusa de renovação que ultrapasse essa data, persistência do estado `cancelled` sem depender do scheduler para a autorização, auditoria na mesma transacção, e UI.

---

## 4. Estado actual da reentrada

### 4.1 Existe mecanismo de reentrada?

Não. Não há pedido, aprovação, rejeição nem criação de assinatura nova após cancelamento. `PLATFORM_REENTRY_REVIEW` não está ligada a rota.

### 4.2 O registo público impede empresa anteriormente cancelada?

O registo público cria sempre uma empresa nova. Não procura empresa cancelada. Impede reutilizar o mesmo e-mail (`User.email` único) e o mesmo nome (`Company.name` único). Um OWNER cancelado não consegue voltar a registar-se com o mesmo e-mail. Isso não é reentrada: não preserva o `companyId`.

### 4.3 Reutilização do mesmo `companyId`

Não há fluxo que o faça. A empresa cancelada permaneceria na base, com o mesmo `_id`, se o cancelamento não a eliminar. A especificação exige isso; o código actual não o orquestra.

### 4.4 Segunda empresa indevida

O índice único de nome e o e-mail único reduzem duplicação pelo registo público. Não impedem um segundo registo com outro e-mail e outro nome. A reentrada aprovada deve ser o único caminho de regresso da mesma empresa.

### 4.5 A assinatura antiga não é reaberta

`evaluateAndPersistStatus` devolve imediatamente se o estado já é `cancelled`. Não reabre. `TrialStartService`, porém, se não encontrar assinatura vigente, **cria** uma assinatura nova `trialing`. Isso não reabre a antiga; cria outra, com trial, o que a reentrada proíbe.

### 4.6 Criação de nova Subscription

`SubscriptionService.createCurrent` e `TrialStartService` criam assinatura. Não há criação de contratação pós-reentrada sem trial. O índice único parcial permitiria uma nova vigente depois de a anterior estar `cancelled`.

### 4.7 Ausência de novo trial

Não está garantida. `TrialStartService.isEligible` só exige país, aprovação `approved` ou `not_required`, e e-mail verificado. Não consulta assinaturas canceladas.

`AuthService.verifyEmail` chama `evaluateAndStart` mesmo quando o e-mail já estava verificado. `RegistrationReviewService.approve` em empresa já `approved` também chama `evaluateAndStart`.

Hoje isto não dispara reentrada porque nenhuma assinatura de produção está `cancelled`. Depois da Fase 6, seria um bypass real se estes caminhos não forem fechados.

### 4.8 Preço Founder não recuperado

Parcial. Na primeira confirmação da assinatura vigente, se `hadPreviousPaidContract` for verdadeiro, não se atribui Founder. Esse método exige assinatura `cancelled` **e** pagamento confirmado nessa assinatura.

Lacunas:

- Cancelamento durante o trial, sem pagamento confirmado: `hadPreviousPaidContract` é falso; a primeira confirmação da nova contratação poderia receber Founder se ainda houver vaga.
- A regra aprovada: a reentrada não recupera Founder, mesmo com vagas livres, e usa o standard vigente.
- `hadPreviousPaidContract` continua a ser chamado sem sessão (`F4-R02`).

O contador Founder não é decrementado no cancelamento. As vagas usadas permanecem usadas. Isso não devolve o preço à empresa, mas também não liberta a vaga.

### 4.9 Pagamentos e histórico

`Payment` guarda `companyId` e `subscriptionId`. `listPaymentsForCompany` lista todos os pagamentos da empresa. Após cancelamento efectivo, `getBillingForCompany` falha por falta de assinatura vigente, e o OWNER deixa de ver o histórico por essa rota.

### 4.10 Nova aprovação administrativa

Não existe. A aprovação de registo (`approvalStatus`) não é reentrada. Reutilizar `RegistrationReviewService.approve` numa empresa já aprovada só volta a tentar o trial.

### 4.11 Suspensão administrativa na reentrada

A política já trata `ADMIN_SUSPENSION` como bloqueio independente. A reentrada, quando existir, não pode levantar essa suspensão. `IndependentOperationalBlockService` já inclui `ADMIN_SUSPENSION` e `SUBSCRIPTION_CANCELLED`. Não há fluxo de reentrada que o contorne hoje, porque o fluxo não existe. `TrialStartService` põe `company.isActive = true` ao iniciar o trial, o que não remove suspensão administrativa, mas alteraria a dimensão operacional.

### 4.12 O que falta para a reentrada segura

Pedido do OWNER, decisão administrativa própria, nova assinatura sem trial, preço standard, mesmo `companyId`, histórico preservado, Founder recusado em qualquer reentrada, e guarda em `TrialStartService` para não criar trial quando já houve contratação.

---

## 5. Análise da CompanyAccessPolicy

Ficheiro: `server/src/modules/platform/services/CompanyAccessPolicy.ts`.

A política lê a assinatura vigente no instante `evaluatedAt`. Cancelamento efectivo entra em `reasons` se a assinatura vigente tiver `status === cancelled` ou `cancelEffectiveAt <= evaluatedAt`. A excepção financeira não remove `SUBSCRIPTION_CANCELLED`.

Limitações reais:

| Situação | Resultado actual |
|----------|------------------|
| `cancelEffectiveAt` no futuro, estado `active` | Operação permitida, se não houver outro bloqueio |
| `cancelEffectiveAt` no passado, estado ainda `active` | `SUBSCRIPTION_CANCELLED` |
| Estado `cancelled`, logo fora de `CURRENT_SUBSCRIPTION_STATUSES` | Assinatura vigente `null` → `LEGACY_COMMERCIAL_DATA_MISSING` |
| Sem campos de cancelamento preenchidos | Nenhum bloqueio de cancelamento |

O scheduler pode atrasar a persistência de `cancelled`. A autorização por `cancelEffectiveAt` já não depende desse atraso, **desde que a data esteja gravada**. Sem o fluxo de pedido, essa independência não está em uso.

`OWNER_ADMIN_READ` e `AUTHENTICATE` do OWNER continuam permitidos com bloqueio comercial. Staff é recusado em `AUTHENTICATE` se existir qualquer razão.

Não há teste unitário da política para `SUBSCRIPTION_CANCELLED` nem para `cancelEffectiveAt`.

---

## 6. Análise de concorrência e segurança

Classificação: **bypass real** só quando o caminho é executável hoje. **Lacuna latente** quando o caminho só se torna explorável depois de existir cancelamento. **Lacuna de cobertura** quando falta teste.

| Cenário | Estado actual | Tipo | Gravidade para a Fase 6 |
|---------|---------------|------|-------------------------|
| Dois pedidos simultâneos de cancelamento | Fluxo inexistente | Lacuna de implementação | Alta na implementação |
| Cancelamento e confirmação de pagamento concorrentes | Confirmação não lê `cancelEffectiveAt`; não toca a empresa | Lacuna latente de integridade | Alta |
| Cancelamento e suspensão administrativa concorrentes | Suspensão já serializa pelo toque da empresa; cancelamento ainda não participa | Lacuna de implementação | Média |
| Dois pedidos simultâneos de reentrada | Fluxo inexistente | Lacuna de implementação | Alta na implementação |
| Reentrada com assinatura anterior ainda vigente | Índice único parcial impede duas vigentes | Controlo existente, insuficiente sozinho | Média |
| Reentrada durante suspensão administrativa | Política bloqueia operação; trial start não remove suspensão | Controlo parcial | Média |
| Reentrada após excepção financeira expirada | Excepção não reabre contrato; trial start poderia criar trial novo | Lacuna latente | Alta |
| Reentrada com pedidos operacionais pendentes | Pedidos da Fase 3 independentes; sem regra de coexistência | Lacuna de desenho | Média |
| Isolamento multi-tenant | `companyId` da sessão; billing recusa outro tenant com 404 | Controlo existente | Baixa |
| OWNER versus ADMIN/MANAGER/EMPLOYEE | Só OWNER tem `COMPANY_BILLING_READ` e `COMPANY_PAYMENT_SUBMIT` | Controlo existente | Baixa |
| Idempotência de pagamentos | Chave única e um `submitted` por assinatura | Controlo da Fase 4 | — |
| Auditoria comercial | Pagamentos e registo auditam depois do commit; suspensão e excepção da Fase 5 na transacção | Dívida parcial | Média |

`PaymentService.confirm` recusa assinatura `cancelled` se a encontrar por `subscriptionId`. Não recusa período que ultrapasse `cancelEffectiveAt`. A sobreposição de períodos é verificada só na mesma `subscriptionId`.

`TrialStartService` após cancelamento efectivo: bypass latente de trial, de `isActive` e de nova assinatura sem aprovação de reentrada. Hoje não é executável por falta de estado `cancelled` produzido pelo sistema.

Não se encontrou bypass actual de cancelamento comercial, porque o cancelamento não está em produção.

---

## 7. Integridade dos dados

- Empresa, clientes, utilizadores, serviços e agendamentos não são apagados por cancelamento, porque o cancelamento não existe. A eliminação lógica da empresa é outro fluxo.
- Pagamentos confirmados não são apagados pelos fluxos actuais.
- Índice único parcial: no máximo uma assinatura `trialing`/`active`/`past_due` por empresa.
- Pagamentos confirmados: índice único `(subscriptionId, periodStart)`; a sobreposição é validada na confirmação, por assinatura.
- Não há garantia de que um pagamento posterior a um cancelamento agendado não alargue `currentPeriodEnd` para além de `cancelEffectiveAt`.
- `hadPreviousPaidContract` não cobre cancelamento sem pagamento confirmado.
- Auditoria de pagamento e de decisão de registo ocorre depois do commit, em `safeAudit` que regista falha e não desfaz a operação.
- Falha parcial na aprovação de registo: a decisão da empresa faz commit; trial e auditoria vêm depois. O mesmo padrão não deve ser copiado para cancelamento e reentrada se a regra da Fase 6 exigir auditoria na transacção.

---

## 8. Testes existentes e lacunas

### 8.1 Testes executados nesta auditoria

Base: `MongoMemoryReplSet` nos testes Mongo. Sem base de produção. Sem alteração de timeouts.

Comando, em `server`:

```text
npm test -- tests/unit/platform/CompanyAccessPolicy.test.ts tests/integration/platform/phase-5-access-policy.mongo.test.ts tests/integration/platform/phase-4-commercial-management.mongo.test.ts
```

Resultado: exit 0; 3 ficheiros; 35 testes aprovados; 0 falhas; 0 ignorados; 38,07 s.

Estes testes cobrem política da Fase 5, limite de excepção contra `cancelEffectiveAt` simulado, e pagamentos da Fase 4. Não cobrem pedido de cancelamento nem reentrada.

Não se executaram as suites completas nesta auditoria.

### 8.2 Cobertura já existente com interesse para a Fase 6

- Fase 2: registo, aprovação, trial (`phase-2-registration-trial.mongo.test.ts`).
- Fase 4: pagamentos, Founder, períodos, isolamento de billing.
- Fase 5: excepção recusada quando `cancelEffectiveAt` está a 2 dias e o pedido é de 7 dias.
- Fase 5.1: concorrência de excepções e suspensões; política HTTP parcial.

### 8.3 Testes em falta

Unitários:

- Cálculo de `cancelEffectiveAt` com período vigente, renovação antecipada e trial sem pagamento.
- Cancelamento imediato em trial sem pagamento e em `past_due` sem período pago restante.
- Política: `cancelEffectiveAt` futuro, exacto e passado; estado `cancelled` com e sem assinatura vigente.
- Recusa de renovação que ultrapasse `cancelEffectiveAt`.
- Reentrada: sem trial, sem Founder, nova assinatura, antiga intacta.
- `TrialStartService` recusa criar trial se existir assinatura `cancelled`.

HTTP / Mongo:

- OWNER pede cancelamento; staff e outro tenant recusados.
- Idempotência e concorrência de dois pedidos.
- Acesso mantido até `cancelEffectiveAt` e recusado no instante, sem scheduler.
- Pagamento concorrente com cancelamento.
- Reentrada: pedido, aprovação, rejeição, mesmo `companyId`.
- Reentrada com suspensão administrativa activa.
- Histórico de pagamentos visível após cancelamento.
- Regressão das Fases 2, 3, 4, 5 e 5.1 após os novos fluxos.

Cliente:

- Pedido de cancelamento e estado agendado em `CompanyPage`.
- Pedido e estado de reentrada.
- Painel global: cancelamentos agendados e reentradas pendentes.

---

## 9. Compatibilidade com fases anteriores

**Fase 2.** O trial só pode nascer na primeira contratação. A reentrada não pode reutilizar `TrialStartService` sem guarda. A aprovação de registo não substitui a aprovação de reentrada. O registo público não deve ser o caminho de regresso.

**Fase 3.** Desactivação operacional permanece independente. Cancelamento não deve alterar `User.isActive`. Reactivação operacional não pode remover cancelamento. Pedidos operacionais pendentes precisam de regra explícita na reentrada.

**Fase 4.** Períodos, Founder e pagamentos manuais mantêm-se. A renovação não pode ultrapassar `cancelEffectiveAt`. A reentrada usa standard. `F4-R02` (`hadPreviousPaidContract` fora da sessão) torna-se mais relevante. Confirmação de pagamento continua a não tocar a empresa.

**Fase 5.** A política já tem o motivo de cancelamento. Excepção não pode ultrapassar `cancelEffectiveAt` nem remover cancelamento efectivo. Suspensão administrativa permanece independente. `DELETE` da empresa continua dívida da Fase 4.

**Fase 5.1.** Novas escritas de cancelamento e reentrada devem tocar a empresa na transacção, como suspensão e excepção, e gravar auditoria na mesma sessão. O índice de excepção aberta mantém-se.

Riscos herdados a tratar durante a Fase 6, não necessariamente antes:

- `F4-R01` lease de 55 s: a autorização de cancelamento deve continuar a usar `cancelEffectiveAt` e o instante actual.
- `F4-R02` Founder fora da sessão.
- `PaymentService.confirm` sem toque da empresa.
- `DELETE /api/companies/:id` sem middleware operacional.
- Auditoria de pagamentos depois do commit.

---

## 10. Ficheiros implicados

Leitura desta auditoria:

- `server/src/modules/platform/models/Subscription.model.ts`
- `server/src/modules/platform/models/Payment.model.ts`
- `server/src/modules/platform/models/OperationRequest.model.ts`
- `server/src/modules/companies/models/Company.model.ts`
- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/PaymentService.ts`
- `server/src/modules/platform/services/CompanyAccessPolicy.ts`
- `server/src/modules/platform/services/FinancialExceptionService.ts`
- `server/src/modules/platform/services/IndependentOperationalBlockService.ts`
- `server/src/modules/platform/services/TrialStartService.ts`
- `server/src/modules/platform/services/RegistrationReviewService.ts`
- `server/src/modules/platform/services/FounderPricingService.ts`
- `server/src/modules/platform/services/BillingPeriodService.ts`
- `server/src/modules/platform/services/PlatformAuditService.ts`
- `server/src/modules/platform/scheduler/SubscriptionStatusScheduler.ts`
- `server/src/modules/platform/routes/PlatformRoutes.ts`
- `server/src/modules/companies/routes/CompanyRoutes.ts`
- `server/src/modules/companies/controllers/CompanyBillingController.ts`
- `server/src/modules/auth/services/AuthService.ts`
- `server/src/constants/platform.ts`
- `server/src/constants/rbac.ts`
- `client/src/pages/company/CompanyPage.tsx`
- `client/src/pages/platform/PlatformHomePage.tsx`
- testes das Fases 2, 4, 5 e 5.1 citados acima

A implementação deverá alterar ou acrescentar serviços, rotas, UI e testes. Esta auditoria não o fez.

---

## 11. Alterações necessárias, por componente

Nada disto foi implementado.

**Subscription / cancelamento**

- Serviço de pedido do OWNER, transaccional, idempotente.
- Gravar `cancellationRequestedAt` e `cancelEffectiveAt`.
- Imediato: `cancelEffectiveAt = now` e estado `cancelled` quando não houver período pago a preservar.
- Agendado: `cancelEffectiveAt` = fim do último pagamento confirmado; estado permanece compatível com o período pago até essa data.
- Job pode persistir `cancelled` na data efectiva; a política não pode depender do job.

**PaymentService**

- Recusar submissão e confirmação que criem período depois de `cancelEffectiveAt`.
- Serializar confirmação com cancelamento, de preferência pelo toque da empresa.
- Na reentrada, primeira confirmação sempre standard; nunca Founder.

**CompanyAccessPolicy / findCurrent**

- Continuar a autorizar pelo instante.
- Distinguir empresa cancelada de empresa sem dados comerciais: ler a última assinatura cancelada quando não houver vigente, ou incluir `cancelled` na leitura de autorização.
- Manter OWNER com consulta limitada.

**TrialStartService / RegistrationReviewService / AuthService.verifyEmail**

- Não criar trial nem assinatura se já existiu contratação ou cancelamento.
- Não usar a reaprovação de registo como reentrada.

**Reentrada**

- Pedido do OWNER, decisão com `PLATFORM_REENTRY_REVIEW` ou revisão agrupada com decisão própria.
- Mesmo `companyId`; nova `Subscription`; aprovação administrativa nova.
- Sem trial; preço standard do país; histórico anterior só de leitura.

**FounderPricingService / hadPreviousPaidContract**

- Recusar Founder em qualquer reentrada, mesmo sem pagamento anterior.
- Passar a sessão, fechando `F4-R02` neste fluxo.

**Auditoria**

- `PLATFORM_SUBSCRIPTION_CANCEL_REQUESTED`, efectivação, pedido de reentrada, aprovação e rejeição, na mesma transacção.

**UI**

- `CompanyPage`: pedido de cancelamento, data efectiva, pedido de reentrada.
- `PlatformHomePage`: cancelamentos agendados, reentradas pendentes, histórico.

**Permissões**

- Cancelamento: OWNER, sem aprovação discricionária.
- Reentrada: OWNER pede; administrador decide.
- Staff sem estas acções.

---

## 12. Riscos e dependências

| ID | Risco | Gravidade | Bypass actual |
|----|-------|-----------|---------------|
| F6-C01 | Cancelamento comercial inexistente | Alta | Não aplicável: fluxo ausente |
| F6-C02 | Reentrada inexistente | Alta | Não aplicável: fluxo ausente |
| F6-C03 | `TrialStartService` cria trial se não houver assinatura vigente | Alta após cancelamento | Latente |
| F6-C04 | Pagamento confirmado ignora `cancelEffectiveAt` | Alta após agendamento | Latente |
| F6-C05 | Política classifica assinatura `cancelled` como dados comerciais em falta | Média | Latente |
| F6-C06 | Founder possível em reentrada sem pagamento anterior | Alta | Latente |
| F6-C07 | Billing do OWNER falha sem assinatura vigente | Média | Latente |
| F6-C08 | Confirmação de pagamento não serializa com a empresa | Média | Herdado |
| F6-R01 | Lease 55 s | Média | Herdado; autorização não deve depender dele |
| F6-R02 | `DELETE` de empresa sem política operacional | Média | Herdado |
| F6-T01 | Sem testes de cancelamento nem reentrada | Alta | Lacuna de cobertura |

Dependências: Fases 2 a 5.1 já integradas neste HEAD. A Fase 6 depende delas e não deve reabrir trial, Founder, nem misturar cancelamento com desactivação operacional.

---

## 13. Plano técnico proposto para implementação

Aguardar aprovação explícita. Quando autorizada:

1. Branch a partir de `a615ab5`.
2. Fechar `TrialStartService` e a leitura de assinatura cancelada **antes** de gravar o primeiro `cancelled` em fluxo real.
3. Implementar pedido de cancelamento do OWNER, cálculo da data, transacção, toque da empresa, auditoria.
4. Impedir renovação além de `cancelEffectiveAt`; política no instante exacto.
5. Implementar reentrada com aprovação, nova assinatura, standard, sem trial, sem Founder.
6. UI OWNER e plataforma.
7. Testes unitários, HTTP, Mongo e concorrência; regressão das fases anteriores.
8. Relatório de implementação. Sem Fase 7.

---

## 14. Critérios de aceitação verificáveis

1. OWNER pede cancelamento; staff recebe 403; outro tenant recebe 404.
2. Sem período pago confirmado, o cancelamento é imediato e a operação fecha no mesmo instante, sem esperar pelo scheduler.
3. Com período pago, `cancelEffectiveAt` é o fim do último pagamento confirmado; a operação mantém-se até esse instante e fecha nele.
4. Pedido repetido não cria segundo cancelamento incompatível.
5. Dois pedidos simultâneos deixam um único cancelamento efectivo ou agendado.
6. Pagamento confirmado depois do agendamento não cria período além de `cancelEffectiveAt`.
7. Excepção financeira não ultrapassa `cancelEffectiveAt` nem remove cancelamento efectivo.
8. Suspensão administrativa continua a bloquear, independentemente do cancelamento.
9. Cancelamento não altera `User.isActive`, não apaga pagamentos nem dados operacionais.
10. Empresa cancelada pede reentrada; administrador aprova; nasce nova assinatura; a antiga permanece `cancelled`.
11. Reentrada não concede trial nem Founder; preço standard do país.
12. Reentrada com suspensão administrativa activa não recupera operação.
13. `TrialStartService` e verificação de e-mail não criam trial numa empresa já contratada ou cancelada.
14. Histórico de pagamentos e assinaturas anteriores permanece consultável pelo OWNER.
15. Auditoria de pedido, efectivação e reentrada fica na mesma transacção da escrita comercial.
16. Testes Mongo cobrem concorrência, instantes de `cancelEffectiveAt` e isolamento multi-tenant.

---

## 15. Classificação final

**B — APTA COM RESSALVAS.**

A base Git é a correcta. Os fluxos da Fase 6 não existem. Os ganchos actuais são insuficientes e, em `TrialStartService` e `PaymentService`, tornar-se-iam incorrectos assim que o cancelamento fosse gravado. A implementação pode começar se essas ressalvas forem tratadas no próprio trabalho da Fase 6.

Não se classifica A porque faltam os fluxos e há lacunas latentes de trial, Founder, pagamento e leitura da assinatura cancelada. Não se classifica C porque não há impedimento de base nem bypass actual de um cancelamento ainda inexistente.

**Bloqueadores para começar:** nenhum, desde que a implementação trate F6-C03, F6-C04, F6-C05 e F6-C06 como parte obrigatória da Fase 6.

**Ressalvas:** F6-C07, F6-C08, F6-R01, F6-R02, auditoria de pagamentos depois do commit, testes em falta.

Nenhuma implementação foi feita. Nenhuma operação Git de escrita foi realizada. A Fase 6 não foi iniciada. A implementação aguarda aprovação explícita.
