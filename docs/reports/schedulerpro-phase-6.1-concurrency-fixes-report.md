# Relatório de correcções da Fase 6.1 — Concorrência na reentrada e na submissão de pagamentos

**Data:** 29/12/2026  
**Tipo:** Correcção pontual dos achados F6-A01 e F6-A02 da auditoria independente final da Fase 6.  
**Branch:** `feature/platform-phase-6-cancellation-reentry`  
**HEAD inicial e final:** `a615ab58a650c7bd7033f31c4fbd55f280701f0f`  
**Git write:** não executado. Sem commit, push, merge, stash, reset, clean, rebase ou checkout. `develop` não foi alterada.

Esta tarefa limita-se a corrigir dois achados. Não declara a Fase 6 totalmente aprovada. A Fase 7 não foi iniciada.

Os relatórios anteriores da auditoria e da implementação não foram alterados.

---

## 1. Branch, HEAD inicial e final e estado Git

Checkpoint executado antes de alterar ficheiros:

| Item | Valor confirmado |
|------|------------------|
| Branch actual | `feature/platform-phase-6-cancellation-reentry` |
| HEAD completo | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Último commit | `a615ab5 Implementa política de acesso e suspensões comerciais da plataforma.` |
| Staged | nenhum |
| `develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| `origin/develop` | `a615ab58a650c7bd7033f31c4fbd55f280701f0f` |
| Commit base | presente; é o próprio HEAD |

A working tree já continha a implementação da Fase 6, ainda por commit. Esse trabalho foi preservado.

Estado Git no fim desta tarefa, antes de criar este relatório: a mesma branch, o mesmo HEAD, `develop` inalterada, nenhum ficheiro staged. As alterações desta correcção somam-se à working tree da Fase 6:

- `server/src/modules/platform/services/PaymentService.ts` (já modificado na Fase 6; agora inclui a serialização do submit)
- `server/src/modules/platform/services/ReentryService.ts` (untracked da Fase 6; agora trata a decisão concorrente)
- `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` (untracked da Fase 6; testes actualizados)

O único ficheiro novo desta tarefa é este relatório.

---

## 2. F6-A01: causa identificada, solução e ficheiros alterados

**Causa.** Em `ReentryService.decide`, duas aprovações concorrentes tocavam o documento da empresa, mas um conflito de índice único (`11000`) na criação da assinatura vigente não era reconciliado. `withCompanyLifecycleTransaction` não repete `11000`. O índice impedia duas assinaturas vigentes, mas a operação perdedora podia terminar fora de HTTP 200. Além disso, um pedido já decidido era devolvido mesmo quando a acção pedida era a oposta.

**Solução.**

1. A decisão continua a serializar no documento `Company` dentro de `withCompanyLifecycleTransaction`.
2. Se o pedido já não está pendente, a mesma acção devolve o estado persistido; a acção oposta recusa com HTTP 409 e não altera o pedido.
3. Se a actualização condicional falhar depois de já ter havido escrita, a transacção aborta. Isto impede confirmar uma assinatura criada pela operação perdedora.
4. Depois da transacção, um `11000` ou um conflito HTTP 409 só é aceite como sucesso quando o pedido persistido coincide com a acção pedida.
5. Um `11000` com o pedido ainda pendente, ou uma decisão persistida incompatível, não é convertido em sucesso.
6. O índice único de assinatura vigente permanece como protecção efectiva.
7. Autorização e elegibilidade da reentrada não foram alteradas.

**Ficheiro alterado:** `server/src/modules/platform/services/ReentryService.ts`.

---

## 3. F6-A02: causa identificada, solução e ficheiros alterados

**Causa.** `PaymentService.submit` lia a assinatura vigente e criava o pagamento fora de transacção e sem tocar o documento da empresa. Entre a leitura e o `Payment.create`, o cancelamento podia gravar `cancelEffectiveAt`. A confirmação posterior já recusava prolongar o contrato, mas a submissão podia persistir um pagamento que já deveria ter sido recusado.

**Solução.** A submissão passou a usar o mesmo padrão de `PaymentService.confirm` e `SubscriptionCancellationService.request`:

1. `withCompanyLifecycleTransaction`.
2. `CompanyRepository.touchAccessSerialization` no início da transacção.
3. Releitura de `Company` e da assinatura vigente com a sessão.
4. `evaluateAndPersistStatus` com a sessão, para reler o estado em cada retry.
5. Recusa se não houver assinatura vigente, se estiver `cancelled`, ou se `cancelEffectiveAt` já estiver definido.
6. Validação de país, moeda, método, valor e estado preservada; a cotação Founder/standard lê com a sessão.
7. Idempotência e pagamento pendente verificados dentro da transacção.
8. `Payment.create` com a sessão.
9. Auditoria `PAYMENT_SUBMITTED` e notificação continuam depois do commit, como na Fase 4, e só quando o pagamento foi criado nesta chamada.
10. Retry de conflito transitório fica a cargo de `withCompanyLifecycleTransaction`; cada tentativa volta a ler a assinatura. O índice único de `idempotencyKey` e o índice de pagamento `submitted` impedem duplicados.

A ordem comercial existente foi preservada: a verificação de cancelamento ocorre antes da devolução idempotente. Um replay da mesma chave depois do cancelamento continua a ser recusado.

**Ficheiro alterado:** `server/src/modules/platform/services/PaymentService.ts`.

---

## 4. Estratégia transaccional e de serialização adoptada

Não foi criado um mecanismo de concorrência paralelo.

| Operação | Toque em Company | Sessão | Retry |
|----------|------------------|--------|-------|
| Cancelamento | sim | sim | `withCompanyLifecycleTransaction` |
| Confirmação de pagamento | sim | sim | o mesmo helper |
| Submissão de pagamento | sim, após esta correcção | sim | o mesmo helper |
| Decisão de reentrada | sim | sim | o mesmo helper, com reconciliação posterior só se o estado persistido coincidir com a acção |

`withCompanyLifecycleTransaction` continua a repetir código 112 e `TransientTransactionError` até 4 tentativas. `AppError` e `11000` não são repetidos pelo helper. A reconciliação da reentrada acontece fora da transacção abortada e só devolve sucesso quando o pedido já está no estado pedido.

---

## 5. Testes criados ou actualizados

Ficheiro: `server/tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts`.

Actualizado:

- `não duplica cancelamento nem reentrada em pedidos concorrentes` — passa a exigir HTTP 200/200, estado `approved` nas duas respostas, uma assinatura vigente, a antiga cancelada, exactamente duas assinaturas e um único evento `PLATFORM_REENTRY_APPROVED`.

Criados:

- `mantém uma só decisão válida quando aprovação e rejeição concorrem`
- `aceita a submissão antes do cancelamento e recusa depois do pedido`
- `recusa a submissão depois do cancelamento agendado`
- `recusa a submissão depois da assinatura cancelada`
- `serializa submissão e cancelamento concorrentes sem pagamento duplicado`

Os testes concorrentes registam os códigos HTTP observados. As asserções não foram enfraquecidas.

---

## 6. Resultados de todos os testes

Ambiente: MongoMemoryReplSet nos testes Mongo. Sem base de produção. Timeouts não foram aumentados. Runner: `npm test` em `server/` (`node scripts/run-vitest.mjs`).

| Comando | Exit | Resultado | Duração |
|---------|------|-----------|---------|
| `npx tsc --noEmit` | 0 | TypeScript do servidor | 37 s na primeira execução; 32 s na repetição final |
| `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts tests/unit/platform/cancellation-date.test.ts tests/unit/platform/CompanyAccessPolicy.test.ts tests/unit/platform/commercial-permissions.test.ts tests/unit/companies/company-lifecycle-transaction.test.ts` | 0 | 5 ficheiros, 40 testes | 42,49 s |
| `npm test --` fases 2, 4, 4 correcções, 5, 5.1 e 6 Mongo | 1 | 80 passed, 1 failed. Timeout de 5000 ms em `serializa a submissão de pagamento com o cancelamento comercial` (5054 ms). O teste juntava quatro empresas no mesmo caso. | 133,41 s |
| `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts` após dividir o caso longo | 0 | 15/15 | 42,08 s |
| `npm test --` fases 4, 4 correcções, 5, 5.1 e 6 Mongo | 0 | 5 ficheiros, 59 testes | 111,95 s |
| `npm test -- tests/integration/platform/phase-6-cancellation-reentry.mongo.test.ts --disableConsoleIntercept` | 0 | 15/15; códigos HTTP capturados | 49,67 s |
| `npm test` suite completa do servidor | 0 | 145 ficheiros, 1750 testes | 425,16 s |

A primeira invocação com `npx vitest run` falhou a carregar as suites (`Cannot read properties of undefined (reading 'config')`). Não foi uma falha funcional. As execuções seguintes usaram o runner do projecto.

O timeout intermédio foi tratado dividindo o teste, sem aumentar o timeout. A suite completa posterior passou.

O cliente não foi alterado. TypeScript e testes do cliente não foram executados nesta tarefa, porque os contratos de sucesso consumidos pela interface (submissão 201, aprovação 200) se mantêm.

---

## 7. Resultado dos cenários concorrentes, incluindo códigos HTTP

Capturados na execução isolada da Fase 6 com `--disableConsoleIntercept`:

| Cenário | HTTP observado | Estado persistido exigido pelo teste |
|---------|----------------|--------------------------------------|
| Duas aprovações do mesmo pedido | 200 e 200 | pedido `approved`; uma assinatura vigente; antiga cancelada; um evento `PLATFORM_REENTRY_APPROVED` |
| Aprovação e rejeição simultâneas | approve=200, reject=409 nesta execução | prevaleceu `approved`; rejeição posterior devolve 409 e não altera o estado |
| Submissão e cancelamento simultâneos | submit=201, cancel=200 nesta execução | um pagamento `submitted`; confirmação posterior 409; sem `currentPeriodEnd` |

O teste de submissão concorrente aceita 201 ou 409 na submissão, conforme a ordem efectiva da transacção. Nesta execução a submissão serializou primeiro. O cancelamento de trial é imediato; a confirmação posterior foi recusada.

A suite completa voltou a executar estes cenários e terminou com 1750/1750. Os códigos HTTP da suite completa não ficaram no extracto final porque o Vitest omite `console.info` dos testes que passam.

---

## 8. Confirmação de que não existem pagamentos ou assinaturas duplicadas

Nos testes Mongo da Fase 6:

- duas aprovações concorrentes deixam exactamente uma assinatura vigente e duas assinaturas no total (cancelada + nova);
- aprovação e rejeição concorrentes deixam zero ou uma assinatura vigente, nunca duas, e a cancelada permanece;
- submissão e cancelamento concorrentes deixam no máximo um pagamento;
- submissão depois de `cancelEffectiveAt` ou de `status = cancelled` não cria pagamento;
- a confirmação de um pagamento que tenha nascido antes do cancelamento imediato é recusada e não abre período pago.

A suite completa do servidor passou, incluindo os testes de idempotência de pagamentos da Fase 4.

---

## 9. Regressões verificadas

Passaram, nesta sessão:

- testes unitários da data de cancelamento, `CompanyAccessPolicy`, permissões comerciais e retry transaccional;
- Mongo da Fase 4 (gestão comercial e correcções);
- Mongo da Fase 5 e 5.1;
- Mongo da Fase 6, incluindo trial, Founder, cancelamento imediato e agendado, bloqueio em `cancelEffectiveAt`, reentrada e suspensão administrativa;
- suite completa do servidor.

Não foram alteradas as regras de cancelamento, preço standard da reentrada, ausência de trial, ausência de Founder, `companyId` ou independência da suspensão administrativa.

---

## 10. Riscos ainda existentes

Esta tarefa não trata os restantes achados da auditoria final da Fase 6:

- F6-A03 instabilidade histórica das suites completas; nesta sessão a suite do servidor passou, mas isso não apaga as falhas da auditoria anterior.
- F6-A04 histórico da assinatura cancelada depois da reentrada.
- F6-A05 a F6-A11, incluindo lacunas HTTP/UI, auditoria de efectivação, `confirmedAt` reutilizado no retry da confirmação, leitura de `cancelEffectiveAt` na excepção financeira, e dívidas herdadas (`PLATFORM_PAYMENT_CONFIRMED` depois do commit, DELETE sem middleware operacional, lease F4-R01).

Riscos específicos destas correcções:

- A reconciliação da reentrada só cobre `11000` e HTTP 409. Um conflito transitório esgotado continua a falhar, como nas restantes operações de ciclo de vida.
- A submissão e o cancelamento serializam no documento da empresa; a ordem vencedora pode aceitar a submissão se ela ocorrer primeiro. A confirmação continua a impedir período pago além de `cancelEffectiveAt`.
- `PAYMENT_SUBMITTED` permanece depois do commit, como na Fase 4.

---

## 11. Pontos não testados

- Injecção isolada de um `WriteConflict` 112 apenas no submit; o retry está coberto pelo teste unitário de `withCompanyLifecycleTransaction` e pela corrida Mongo de submissão e cancelamento.
- Execução da suite do cliente e typecheck do cliente.
- Fluxo autenticado no browser.
- Os restantes achados F6-A03 a F6-A11.
- Códigos HTTP da corrida aprovação/rejeição no caso em que a rejeição vence; o teste aceita as duas ordens e, nesta execução, a aprovação venceu.

---

## 12. Recomendação para nova auditoria independente

F6-A01 e F6-A02 foram corrigidos e exercitados com testes Mongo concorrentes. A suite completa do servidor desta sessão passou.

Recomenda-se nova auditoria independente read-only antes de qualquer commit ou integração em `develop`. Essa auditoria deve voltar a ler o código, repetir os cenários concorrentes e não tratar este relatório como prova.

Não houve commit, push ou merge. `develop` permanece em `a615ab58a650c7bd7033f31c4fbd55f280701f0f`. A Fase 7 não foi iniciada. Aguardar autorização para a próxima auditoria independente.
