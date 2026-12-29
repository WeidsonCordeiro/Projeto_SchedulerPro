# Relatório de correcções da Fase 6.1.2 — Integridade residual

**Data:** 29/12/2026  
**Tipo:** Correcção pontual dos achados F6.1-C01 e F6.1-C02, com reforço de cobertura F6.1-T01 e F6.1-T02.  
**Branch:** `feature/platform-phase-6-cancellation-reentry`  
**HEAD inicial e final:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, stash, reset, clean, rebase ou checkout. `develop` não foi alterada.

Esta tarefa limita-se a C01, C02, T01 e T02. Não amplia o âmbito da Fase 6. Não corrige F6-A03 a F6-A11. A Fase 7 não foi iniciada.

Os relatórios anteriores da auditoria e da implementação não foram alterados.

**Classificação:** **B — Validada com ressalvas.**

**Recomendação:** **Apta para commit com ressalvas.**

A classificação A não se aplica: as corridas concorrentes isoladas continuaram a observar só uma das duas ordens; a recuperação de `11000` no submit não foi observada de forma independente nos logs; o replay sequencial de um pedido já aprovado não reentra no caminho de preço; e permanecem F6-A03 a F6-A07 e F6-A09 a F6-A11. A classificação C não se aplica: C01 e C02 estão no código, os testes HTTP/Mongo consultam o estado persistido, T02 tem teste HTTP, as duas ordens serializadas foram demonstradas, e a suite completa do servidor passou nesta sessão.

---

## 1. Data, branch e HEAD inicial/final

| Item | Valor confirmado |
|------|------------------|
| Data | 29/12/2026 |
| Branch actual | `feature/platform-phase-6-cancellation-reentry` |
| HEAD inicial | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| HEAD final | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Último commit | `a615ab5 Implementa política de acesso e suspensões comerciais da plataforma.` |
| `develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `origin/develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Commit base esperado | presente; é o próprio HEAD |

A branch, o HEAD e o alinhamento de `develop` corresponderam ao esperado. Não houve divergência Git a documentar antes da implementação.

---

## 2. Estado Git antes e depois

### Antes de qualquer alteração desta etapa

A working tree já continha a implementação da Fase 6 e as correcções da Fase 6.1, ainda por commit. Esse trabalho foi preservado. Não se assumiu working tree limpa. Não se descartou, substituiu, limpou nem reverteu alteração preexistente.

| Item | Valor |
|------|--------|
| Staged | nenhum |
| Unstaged | alterações da Fase 6, incluindo `PaymentService.ts` |
| Untracked | relatórios da Fase 6 e 6.1; serviços, modelos, controladores e testes novos da Fase 6 |
| `develop` vs HEAD | alinhados em `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |

### Depois desta etapa, antes de criar este relatório

A mesma branch, o mesmo HEAD, `develop` inalterada, nenhum ficheiro staged. As alterações desta etapa somam-se à working tree da Fase 6 e 6.1.

Estado Git confirmado depois da regressão e antes deste ficheiro:

- Branch: `feature/platform-phase-6-cancellation-reentry`
- HEAD: `a615ab58a650c7bd7033f31c4fbd55f280701f0f`
- `develop` e `origin/develop`: `a615ab58a650c7bd7033f31c4fbd55f280701f0f`
- Staged: nenhum
- Unstaged: 20 ficheiros da Fase 6, `+896/−125` no `git diff --stat` face ao HEAD
- Untracked: os mesmos da Fase 6/6.1, mais este relatório depois da sua criação

O único ficheiro novo desta tarefa é este relatório.

---

## 3. Ficheiros alterados

Alterados nesta etapa:

- `server/src/modules/platform/services/PaymentService.ts` — recuperação de `11000` no submit passa a construir o fingerprint com a assinatura vigente da tentativa actual.
- `server/src/modules/platform/services/ReentryService.ts` — reconciliação restrita a `11000` e ao código `REENTRY_DECISION_CONFLICT`.
- `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` — testes novos de C01, C02, T01 e T02. Nenhum teste existente foi removido. As asserções anteriores não foram enfraquecidas.

Não alterados nesta etapa: cliente, regras comerciais da Fase 6, `CompanyAccessPolicy`, `PaymentService.confirm`, `FinancialExceptionService`, relatórios anteriores, versões de dependências.

Ficheiros da Fase 6 e 6.1 que já estavam na working tree e foram preservados incluem, entre outros, rotas, permissões, `TrialStartService`, `SubscriptionService`, UI de `CompanyPage` e `PlatformHomePage`, e os relatórios untracked da Fase 6 e 6.1.

---

## 4. Diagnóstico original de C01 e C02

Os relatórios lidos como contexto, e não como prova, foram:

- `docs/reports/schedulerpro-phase-6-read-only-audit.md`
- `docs/reports/schedulerpro-phase-6.1-concurrency-fixes-report.md`
- `docs/reports/schedulerpro-phase-6.1-final-read-only-audit.md`

O código actual de `PaymentService.submit`, `ReentryService.decide` e dos testes associados foi inspeccionado directamente.

### F6.1-C01

Na auditoria 6.1, o caminho de recuperação de `11000` em `PaymentService.submit` procurava o pagamento pela chave de idempotência e reconstruía o fingerprint com `raced.subscriptionId`. A comparação passava a usar a assinatura do próprio pagamento encontrado, em vez da assinatura vigente da tentativa actual.

Consequência: a reutilização da mesma chave noutra assinatura podia ser aceite se método e referência coincidissem com o pagamento encontrado. O caminho transaccional normal já comparava o fingerprint com a assinatura actual. O risco estava no caminho de corrida.

### F6.1-C02

`reconcileConcurrentDecision` aceitava qualquer `AppError` com HTTP 409 quando o pedido persistido coincidia com a acção pedida. Um 409 de negócio, por exemplo preço indisponível, podia ser convertido em sucesso se o pedido já estivesse no estado pedido. Se o pedido continuasse pendente, o 409 original era relançado.

A identificação do conflito dependia do código HTTP 409, não de um identificador de decisão concorrente.

---

## 5. Solução técnica aplicada

### C01 — Fingerprint da tentativa actual

Em `PaymentService.submit`, depois de `11000`:

1. Relê a assinatura vigente da empresa da tentativa actual com `SubscriptionService.findCurrentByCompanyId`.
2. Recusa se não houver assinatura vigente, se estiver `cancelled`, ou se `cancelEffectiveAt` já estiver definido.
3. Constrói o fingerprint com `companyId`, método, referência e `current._id` desta tentativa.
4. Procura o pagamento pela chave de idempotência. Esse documento é dado a validar.
5. Recusa com `PAYMENT_IDEMPOTENCY_CONFLICT` se `companyId`, `subscriptionId` ou `requestFingerprint` do pagamento encontrado não coincidirem com a tentativa actual.
6. Se não houver pagamento com essa chave, recusa com `PAYMENT_PENDING_EXISTS`.
7. Só devolve o pagamento encontrado quando a chave, a assinatura vigente e o fingerprint coincidem.

O caminho transaccional continua a construir o fingerprint com a assinatura lida dentro da transacção. País, moeda, método, valor, estado e regras Founder/standard não foram alterados. `withCompanyLifecycleTransaction`, o toque de `Company`, o índice único de `idempotencyKey` e o índice de pagamento `submitted` permanecem. A auditoria `PAYMENT_SUBMITTED` e a notificação continuam depois do commit e só quando o pagamento foi criado nesta chamada.

### C02 — Reconciliação restrita

Em `ReentryService`:

1. Os conflitos de decisão passam a lançar `AppError` 409 com o código `REENTRY_DECISION_CONFLICT`. A identificação não depende da mensagem.
2. `reconcileConcurrentDecision` só corre para `11000` ou para `AppError.code === "REENTRY_DECISION_CONFLICT"`.
3. Qualquer outro erro, incluindo 409 de preço, elegibilidade ou validação, devolve `null` e o erro original é relançado.
4. Se o pedido persistido coincidir com a acção pedida, a reconciliação devolve esse pedido.
5. Se o pedido persistido tiver a decisão oposta, lança `REENTRY_DECISION_CONFLICT` (HTTP 409).
6. Se o pedido continuar pendente e o erro for `11000`, lança conflito de decisão. Se o pedido continuar pendente e o erro for conflito de decisão, devolve `null` e preserva o erro original.
7. Dentro da transacção de aprovação, se a elegibilidade ou o preço falharem, o pedido é relido. Se já não estiver pendente, aplica-se `resolvePersistedDecision`. Se continuar pendente, o erro original é relançado.

A repetição da mesma decisão continua idempotente. A decisão oposta continua a devolver HTTP 409. O índice único parcial de assinatura vigente não foi alterado. O middleware de erro já expunha `AppError.code` no corpo; as respostas 409 de conflito de decisão passam a poder incluir `code: "REENTRY_DECISION_CONFLICT"`. Os códigos HTTP de sucesso (submissão 201, aprovação e rejeição 200) mantêm-se.

---

## 6. Testes novos e modificados

Ficheiro: `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`.  
A suite passou de 15 para 24 testes. Os testes anteriores foram mantidos.

### Novos

| Teste | Achado | O que verifica |
|-------|--------|----------------|
| `repete a rejeição de forma idempotente e recusa a aprovação posterior` | T02 | rejeição HTTP 200; replay 200; aprovação posterior 409; estado `rejected`; motivo original; zero assinatura vigente; um evento `PLATFORM_REENTRY_REJECTED` |
| `repete a aprovação depois de aprovada e recusa a rejeição posterior` | C02 | replay da aprovação 200; rejeição posterior 409; uma assinatura vigente |
| `preserva o 409 de preço indisponível enquanto o pedido continua pendente` | C02 | preço inactivo; aprovação 409; pedido continua `pending`; zero assinatura vigente |
| `não reabre a decisão aprovada quando o preço deixa de estar disponível` | C02 | depois de aprovado, preço inactivo; replay da aprovação 200; estado `approved` preservado |
| `quando a aprovação serializa primeiro, a rejeição posterior devolve 409` | T01 | aprovação 200; rejeição 409; pedido `approved`; uma vigente; antiga cancelada; um evento de aprovação |
| `quando a rejeição serializa primeiro, a aprovação posterior devolve 409` | T01 | rejeição 200; aprovação 409; pedido `rejected`; zero vigente; zero evento de aprovação |
| `quando a submissão serializa primeiro, a confirmação posterior não ultrapassa o cancelamento` | T01 | submit 201; cancelamento 200; confirmação 409; pagamento continua `submitted`; sem `currentPeriodEnd` |
| `quando o cancelamento serializa primeiro, a submissão devolve 409 e não cria pagamento` | T01 | cancelamento 200; submit 409; zero pagamentos |
| `valida a idempotência da chave com a assinatura vigente da tentativa actual` | C01 | replay da mesma chave 201 com o mesmo id; fingerprint diferente 409; corrida da mesma chave 201/201 com um pagamento; mesma chave depois da reentrada 409; o pagamento antigo permanece na assinatura cancelada |

### Mantidos, sem enfraquecer asserções

- `não duplica cancelamento nem reentrada em pedidos concorrentes` — duas aprovações 200/200.
- `mantém uma só decisão válida quando aprovação e rejeição concorrem` — aceita as duas ordens e exige coerência do estado persistido.
- `serializa submissão e cancelamento concorrentes sem pagamento duplicado` — aceita submit 201 ou 409; se 201, a confirmação posterior é 409.

Não se usaram sleeps como garantia de ordem. As duas ordens inversas foram forçadas por serialização sequencial das rotas HTTP. Os testes concorrentes probabilísticos foram mantidos.

---

## 7. Evidência dos estados persistidos no MongoDB

Os testes HTTP consultam o MongoMemoryReplSet depois das respostas.

**C01.** Depois do replay da mesma chave, existe um único pagamento da empresa. Depois da referência diferente, continua um único pagamento. Depois da corrida da mesma chave, as duas respostas 201 apontam para o mesmo id e continua um único pagamento. Depois da reentrada aprovada, a reutilização da chave devolve 409; o único pagamento continua associado à assinatura antiga, distinta da assinatura vigente nova.

**C02 / T02.** A rejeição repetida deixa o pedido `rejected` com o motivo `documentação insuficiente` e zero assinaturas vigentes. A aprovação posterior devolve 409 e não cria assinatura. O preço indisponível com pedido pendente deixa o pedido `pending` e zero assinaturas vigentes. A aprovação repetida deixa o pedido `approved` e uma assinatura vigente.

**T01 serializado.** Aprovação primeiro: pedido `approved`, uma vigente, uma cancelada, um `PLATFORM_REENTRY_APPROVED`. Rejeição primeiro: pedido `rejected`, zero vigente, zero `PLATFORM_REENTRY_APPROVED`. Submissão primeiro: um pagamento `submitted`, confirmação recusada, `cancelEffectiveAt` definido, sem `currentPeriodEnd`. Cancelamento primeiro: zero pagamentos.

**Corridas concorrentes observadas na execução isolada da Fase 6:** duas aprovações 200/200, uma vigente, antiga cancelada, um evento de aprovação. Aprovação contra rejeição: `approve=200 reject=409`, estado `approved`. Submissão contra cancelamento: `submit=201 cancel=200`, um pagamento `submitted`, confirmação posterior 409.

---

## 8. Resultados de cada comando de validação

Ambiente: MongoMemoryReplSet nos testes Mongo. Sem base de produção. Timeouts não foram aumentados. Runner: `npm test` em `server/` (`node scripts/run-vitest.mjs`). As suites Mongo pesadas correram em sequência, nunca em paralelo.

| Comando | Exit | Ficheiros / testes | Duração | Falhas / timeouts / repetições |
|---------|------|--------------------|---------|--------------------------------|
| `npx tsc --noEmit` | 0 | TypeScript do servidor | primeira execução após as alterações: duração não capturada no extracto; repetição de confirmação antes deste relatório: 26 s | nenhuma |
| `npm test -- tests/unit/platform/cancellation-date.test.ts tests/unit/platform/CompanyAccessPolicy.test.ts tests/unit/platform/commercial-permissions.test.ts tests/unit/companies/company-lifecycle-transaction.test.ts` | 0 | 4 ficheiros, 28 testes | 1,84 s | nenhuma |
| `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts --disableConsoleIntercept` | 0 | 1 ficheiro, 24 testes | 55,78 s | nenhuma |
| `npm test -- tests/integration/platform/phase-4-commercial-management.mongo.test.ts tests/integration/platform/phase-4-corrections.mongo.test.ts` | 0 | 2 ficheiros, 26 testes | 54,51 s | nenhuma |
| `npm test -- tests/integration/platform/phase-5-access-policy.mongo.test.ts tests/integration/platform/phase-5.1-corrections.mongo.test.ts` | 0 | 2 ficheiros, 18 testes | 46,98 s | nenhuma |
| `npm test` | 0 | 145 ficheiros, 1759 testes | 413,64 s | nenhuma nesta execução |

A suite completa correu uma vez, sozinha, depois das suites isoladas. Passou à primeira nesta sessão: 145/145 ficheiros, 1759/1759 testes, exit 0. Não houve falha a isolar nem repetição da suite completa.

O cliente não foi alterado nesta etapa. Os contratos de sucesso consumidos pela interface (submissão 201, aprovação e rejeição 200) mantêm-se. TypeScript e testes do cliente não foram executados. A interface autenticada não foi verificada no browser.

---

## 9. Resultado específico das ordens inversas

### Reentrada — ordens serializadas, demonstradas

| Ordem forçada | HTTP | Estado persistido |
|---------------|------|-------------------|
| Aprovação primeiro, rejeição depois | aprovação 200, rejeição 409 | pedido `approved`; uma vigente; antiga cancelada; um evento de aprovação |
| Rejeição primeiro, aprovação depois | rejeição 200, aprovação 409 | pedido `rejected`; zero vigente; zero evento de aprovação |

### Reentrada — corrida concorrente observada

Na execução isolada da Fase 6 desta sessão: `approve=200 reject=409`. A ordem inversa concorrente (`reject=200 approve=409`) não foi observada. O teste concorrente continua a aceitar as duas ordens e a exigir coerência do estado persistido. A ordem inversa ficou demonstrada pelo teste serializado, não pela corrida `Promise.all`.

### Submissão e cancelamento — ordens serializadas, demonstradas

| Ordem forçada | HTTP | Estado persistido |
|---------------|------|-------------------|
| Submissão primeiro, cancelamento depois | submit 201, cancelamento 200 | um pagamento `submitted`; confirmação posterior 409; sem período pago |
| Cancelamento primeiro, submissão depois | cancelamento 200, submit 409 | zero pagamentos |

### Submissão e cancelamento — corrida concorrente observada

Na execução isolada da Fase 6 desta sessão: `submit=201 cancel=200`. A ordem inversa concorrente (`cancel=200 submit=409`) não foi observada. O teste concorrente continua a aceitar submit 201 ou 409. A ordem inversa ficou demonstrada pelo teste serializado.

**Limitação documentada:** as corridas `Promise.all` desta sessão voltaram a observar só um vencedor em cada par. Não se introduziu barreira artificial no serviço de produção. A cobertura das duas ordens assenta nos testes serializados, que não dependem de probabilidade nem de sleep.

---

## 10. Confirmação de que os contratos HTTP não foram quebrados

- `POST /api/companies/:id/payments` continua a devolver 201 na criação e no replay idempotente da mesma chave, mesma assinatura e mesmo fingerprint.
- A mesma chave com fingerprint diferente, ou associada a outra assinatura, devolve 409.
- `POST /api/platform/reentries/:id/approve` e `.../reject` continuam a devolver 200 na primeira decisão e no replay da mesma decisão.
- A decisão incompatível continua a devolver 409.
- Preço indisponível com pedido pendente continua a devolver 409 e não decide o pedido.
- Submissão depois de cancelamento serializado devolve 409.
- Confirmação depois de cancelamento imediato devolve 409.

A única alteração observável no corpo de erro é o campo opcional `code` já suportado pelo middleware, agora preenchido com `REENTRY_DECISION_CONFLICT` nos conflitos de decisão. A mensagem HTTP de recusa mantém-se. O cliente trata o erro pela mensagem amigável e não lê esse código. Os testes do cliente não foram executados porque os contratos de sucesso não mudaram e o cliente não foi alterado.

---

## 11. Riscos e limitações ainda existentes

- As corridas concorrentes isoladas continuaram a observar só uma ordem. As duas ordens estão cobertas pelos testes serializados.
- A recuperação de `11000` no submit não foi observada de forma independente nos logs. Com a serialização no documento `Company`, duas submissões da mesma empresa tendem a encontrar o pagamento já criado dentro da transacção. O teste de corrida da mesma chave passou com 201/201 e um único pagamento persistido. O teste de reentrada cobre a reutilização da chave noutra assinatura no caminho sequencial.
- O replay sequencial de um pedido já aprovado não reentra no caminho de preço: `decide` relê o pedido e, se já não estiver pendente, devolve a decisão persistida. O teste `não reabre a decisão aprovada quando o preço deixa de estar disponível` confirma essa idempotência. A preservação do 409 de negócio está demonstrada enquanto o pedido continua pendente.
- `PAYMENT_SUBMITTED` continua depois do commit, como na Fase 4.
- A interface autenticada não foi vista no browser.
- F6-A03 a F6-A07 e F6-A09 a F6-A11 permanecem, conforme a secção 12.
- A suite completa passou nesta sessão. A instabilidade histórica de F6-A03 não foi reavaliada como resolvida: uma execução verde não apaga falhas anteriores de timeout e de CDB-01.

---

## 12. Estado de F6-A03 a F6-A11

Estes achados não foram corrigidos nesta etapa.

| Achado | Estado nesta etapa |
|--------|--------------------|
| F6-A03 — Suites completas instáveis | Mantém-se como ressalva histórica. Nesta sessão a suite completa passou à primeira: 1759/1759. Não se declara a instabilidade resolvida. |
| F6-A04 — Histórico da assinatura cancelada some depois da reentrada | Mantém-se. `getBillingForCompany` continua a omitir a cancelada quando existe assinatura vigente. |
| F6-A05 — Cobertura HTTP incompleta de roles, reentrada cruzada e cancelamento público | Mantém-se. Os testes novos cobrem integridade de decisão e idempotência, não esses percursos. |
| F6-A06 — Interface sem prova de confirmação, reentrada e decisão | Mantém-se. O cliente não foi alterado nem retestado. |
| F6-A07 — Efectivação fora da transacção do pedido | Mantém-se. O scheduler e o billing sem sessão continuam a persistir e auditar fora de transacção multi-documento. |
| F6-A08 — Decisão repetida de reentrada | Continua resolvido. T02 acrescenta o replay HTTP da rejeição. A decisão incompatível continua 409. |
| F6-A09 — `confirmedAt` reutilizado no retry | Mantém-se. `PaymentService.confirm` não foi alterado. |
| F6-A10 — Limite da excepção financeira lido fora da transacção | Mantém-se. `FinancialExceptionService` não foi alterado. A política continua a não deixar a excepção remover `SUBSCRIPTION_CANCELLED`. |
| F6-A11 — Dívidas herdadas | Mantém-se. `PLATFORM_PAYMENT_CONFIRMED` depois do commit, `DELETE /api/companies/:id` sem middleware operacional, lease de 55 s do scheduler, CDB-01. |

F6.1-C01 e F6.1-C02 foram tratados no código. F6.1-T02 tem teste HTTP. F6.1-T01 tem as duas ordens serializadas; a ordem inversa concorrente continua por observar.

---

## 13. Declaração de ausência de commit, push ou merge

Não houve commit, push, merge, rebase, reset, clean, stash nem checkout. `develop` e `origin/develop` permanecem em `a615ab58a650c7bd7033f31c4fbd55f280701f0f`. O HEAD da branch de trabalho é o mesmo commit. Todo o trabalho da Fase 6, 6.1 e 6.1.2 continua só na working tree.

---

## 14. Declaração de que a Fase 7 não foi iniciada

A Fase 7 não foi iniciada. Não se implementaram funcionalidades adicionais. Não se alteraram regras comerciais da Fase 6 nem o comportamento da Fase 5.

---

## Classificação final e recomendação

**B — Validada com ressalvas.**

C01 e C02 estão corrigidos no código e exercitados com testes HTTP que consultam o MongoDB. T02 tem teste HTTP de rejeição repetida. T01 demonstra as duas ordens serializadas e documenta que a ordem inversa concorrente não foi observada. A regressão pedida foi executada e a suite completa do servidor passou nesta sessão.

Não é A: restam a limitação da ordem inversa concorrente, a ausência de observação independente do caminho `11000`, a natureza sequencial do replay após decisão, e os achados F6-A03 a F6-A07 e F6-A09 a F6-A11. Não é C: não se demonstrou fingerprint aceite com a assinatura do pagamento encontrado, 409 de preço convertido em sucesso com pedido pendente, decisão incompatível aplicada, pagamento duplicado, nem duas assinaturas vigentes.

**Apta para commit com ressalvas.**

Esta etapa não autoriza o commit, a integração em `develop` nem a Fase 7. Aguardar autorização explícita.
