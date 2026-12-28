# Relatório de correcções da Fase 4 — Gestão comercial

**Data:** 28/12/2026  
**Tipo:** Correcção consolidada com base na auditoria independente.  
**Branch:** `feature/platform-phase-4-commercial-management`  
**HEAD:** `ee3249082ee5b492a4e8a052da3dd4777dc7fb80`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 5 não foi iniciada. Não foram introduzidos gateway nem webhooks.

**Classificação:** **CORRECÇÕES PARCIAIS.**

As correcções de backend F4-C01 a F4-C05 estão implementadas e os testes Mongo novos passaram. A suite completa do servidor passou. A suite completa do cliente voltou a falhar por timeouts de 5000 ms, incluindo F2-18. A repetição isolada desses ficheiros passou. Os timeouts não foram aumentados.

A Fase 4 pode seguir para nova auditoria independente, com esta limitação da suite do cliente conhecida.

---

## 1. Estado Git inicial

| Item | Valor |
|------|--------|
| Branch | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Último commit | `ee32490 Implementa os pedidos de desactivação e reactivação operacional da Fase 3.` |
| Working tree | trabalho da Fase 4 sem commit, mais o relatório de auditoria |

As alterações existentes pertenciam à Fase 4 e à auditoria read-only. Não existia `SubscriptionRepository`. As escritas da Subscription estavam em `SubscriptionService`.

---

## 2. Problemas encontrados

Da auditoria independente, classificação C:

- **F4-A01 / F4-C01:** `evaluateAndPersistStatus` gravava `status` só por `_id`, a partir de um snapshot em memória. Uma avaliação atrasada podia persistir `past_due` depois de um pagamento confirmado. `past_due` não era reconciliado.
- **F4-A02 / F4-C02:** `PriceBookService.updateActivePrice` desactivava o preço actual e só depois criava o novo, fora de transacção.
- **F4-A07 / F4-C03:** não existia teste de rollback depois da reserva da vaga Founder.
- **F4-A08 / F4-A09 / F4-C04:** faltavam testes de fingerprint divergente e de empresas antigas nas rotas de billing.
- **F4-A10 / F4-A18 / F4-C05:** scheduler sem testes e sem claim atómico no Mongo.
- **F2-18:** `RegisterPage` instável na suite completa do cliente.

---

## 3. Ficheiros alterados

**Servidor**

- `server/src/modules/platform/services/SubscriptionService.ts`
- `server/src/modules/platform/services/PriceBookService.ts`
- `server/src/modules/platform/scheduler/SubscriptionStatusScheduler.ts`
- `server/src/modules/platform/models/PlatformSchedulerLock.model.ts` (novo)

**Testes**

- `server/tests/integration/platform/phase-4-corrections.mongo.test.ts` (novo)
- `client/src/pages/RegisterPage.test.tsx`

**Documentação**

- este relatório

O restante trabalho da Fase 4 já existente na branch foi preservado.

---

## 4. F4-C01 — solução e testes

`evaluateAndPersistStatus` passa a:

1. reler a Subscription persistida;
2. calcular o estado com o instante actual e os períodos relidos;
3. gravar com `findOneAndUpdate` condicionado a `_id`, `status`, `currentPeriodStart`, `currentPeriodEnd` e `trialEndsAt` observados;
4. se a escrita não coincidir, reler e reavaliar, até 4 tentativas;
5. reconciliar `past_due` → `active` quando `currentPeriodEnd > now`;
6. reconciliar `past_due` → `trialing` quando o trial ainda não terminou.

`PaymentService.confirm` continua a actualizar período e estado na mesma transacção. A avaliação interna usa a escrita condicional.

Testes em `phase-4-corrections.mongo.test.ts`:

- snapshot carregado antes da confirmação, avaliação depois;
- scheduler e confirmação em `Promise.all`;
- reavaliação idempotente depois da regularização.

Na primeira execução, 5 testes falharam porque o helper atrasava o período pago sem terminar o trial. A assinatura permanecia `trialing`. O helper passou a recuar também `trialStartedAt` e `trialEndsAt`. A repetição passou.

---

## 5. F4-C02 — solução e testes

`updateActivePrice` corre em `withCompanyLifecycleTransaction`:

- desactiva a linha activa com `findOneAndUpdate({ active: true })`;
- cria a nova linha activa na mesma sessão;
- o índice único parcial `{ planCode, country }` com `active: true` mantém-se;
- a auditoria corre depois do commit.

Os preços aprovados 49,99 / 79,99 não foram alterados.

Testes Mongo:

- alteração normal, histórico e autor;
- falha injectada em `PriceBook.create` após desactivar, com rollback e preço anterior ainda activo;
- duas alterações concorrentes, com um único preço PT/EUR activo;
- `agreedAmount` da Subscription permanece 49,99.

---

## 6. F4-C03 — solução e testes

A regra das cinco vagas globais não foi alterada. O teste espia `FounderPricingService.tryAssign`, executa a reserva real e lança depois dela.

Evidência do teste `faz rollback da vaga Founder se a confirmação falhar depois da reserva`:

- `usedSlots` permanece 4;
- o pagamento permanece `submitted`;
- a Subscription não recebe período nem `agreedAmount`;
- outra empresa elegível confirma a seguir e obtém a vaga, `usedSlots === 5`.

O mecanismo transaccional existente foi suficiente. Não foi alterado.

---

## 7. F4-C04 — solução e testes

**Fingerprint.** A Fase 0 menciona montante, moeda, período e assinatura. A implementação usa `companyId|subscriptionId|method|reference`. Montante, moeda e período são calculados no backend; o cliente não é autoridade comercial. O fingerprint actual foi mantido. Não se passou a confiar em valores enviados pelo cliente.

Testes:

- mesma chave e mesmo fingerprint devolve o mesmo pagamento;
- mesma chave com método diferente devolve 409 `PAYMENT_IDEMPOTENCY_CONFLICT`;
- repetição da confirmação não cria segundo período confirmado.

A confirmação concorrente do mesmo pagamento já existia em `phase-4-commercial-management.mongo.test.ts`.

**Empresas antigas.** Teste Mongo com OWNER autenticado, empresa sem país, aprovação e Subscription:

- `GET /billing` e `POST /payments` devolvem 409 `COMMERCIAL_DATA_MISSING`;
- nenhum 500;
- zero Subscription, zero Payment, Founder a 0;
- `Company.country`, `approvalStatus` e `isActive` inalterados.

---

## 8. F4-C05 — solução e testes

O scheduler usa um lease Mongo em `platform_scheduler_locks`, chave `subscription-status`:

- `run()` reclama o lease se estiver livre ou expirado;
- avalia com o instante actual;
- liberta o lease;
- a flag `running` continua a evitar sobreposição no mesmo processo;
- a correcção de estado depende das escritas condicionais de F4-C01.

`run()` ficou público para testes. O intervalo de produção não é arrancado nos testes. Não foi introduzido Redis.

Testes: execução e transição para `past_due`; repetição; falha injectada e recuperação; `now` atrasado; concorrência com confirmação; duas `evaluateAllCurrent` em paralelo; `Company.isActive` inalterado.

---

## 9. Investigação F2-18

1. Origem: na auditoria, o caso `calls register with the selected IANA timezone in the payload` esperava o botão transitório `Criando conta...`. Se o mock resolvia depressa, o botão desaparecia. Sob carga, a suite também excedia 5000 ms.
2. Não há evidência de defeito real de timezone em `RegisterPage.tsx`. O payload continua a enviar o IANA seleccionado. `RegisterPage.tsx` não foi alterado.
3. Isolado, `RegisterPage` passou 12/12 antes e depois da suite completa desta sessão. A suite completa falhou.
4. A Fase 4 não alterou o fluxo de timezone do registo. A instabilidade já existia nas Fases 2 e 3.
5. A causa observada nesta execução foi timeout de 5000 ms sob carga da suite completa, em `RegisterPage` e também em `CompanyPage.logo.test.tsx`.

Alteração feita no teste: o mock de `authApi.register` fica pendente até o teste afirmar o botão de carregamento e o payload IANA; só depois resolve e espera o ecrã de confirmação de e-mail. O timeout global não foi aumentado. Não se usou `.only` nem `.skip`.

Na suite completa posterior, o mesmo caso voltou a falhar por timeout de 5000 ms, juntamente com outros testes de `RegisterPage` e o upload de logo. Isolados, `RegisterPage` + `CompanyPage.logo` passaram **14/14**. F2-18 **não** fica declarada resolvida.

---

## 10. Testes completos executados

Timeouts não foram aumentados. Sem `.only` e sem `.skip`.

| Execução | Resultado |
|----------|-----------|
| Typecheck servidor `tsc --noEmit` | passou |
| Typecheck cliente `tsc -b --noEmit` | passou |
| Unitários comerciais | 4 ficheiros, **14/14** |
| Mongo correcções, primeira execução | 13 testes, **5 falhas** (setup do trial) |
| Mongo correcções, repetição | **13/13** |
| Mongo Fase 4 original, na mesma corrida da primeira execução das correcções | **13/13** |
| `RegisterPage` isolado após alteração do teste | **12/12** |
| Cliente focado: `CompanyPage`, `PlatformHomePage`, `RegisterPage`, `companyPermissions` | 4 ficheiros, **68/68** |
| Suite completa do servidor | **139 ficheiros, 1705 testes, 0 falhas, 0 ignorados** |
| Suite completa do cliente | **151 ficheiros, 1725 testes, 4 falhas, 1721 aprovados, 0 ignorados**, exit 1 |
| Isolado depois da suite completa: `RegisterPage` + `CompanyPage.logo` | 2 ficheiros, **14/14** |

Falhas da suite completa do cliente, todas por timeout de 5000 ms:

1. `RegisterPage` › `searches and selects a timezone different from the default`
2. `RegisterPage` › `calls register with the selected IANA timezone in the payload` (F2-18)
3. `RegisterPage` › `wraps the pending confirmation page in a container to avoid horizontal overflow`
4. `CompanyPage logo` › `uploads the logo and updates the global company state`

A suite completa do cliente durou 843,82 s, contra cerca de 558 s na auditoria. A carga do ambiente foi maior.

---

## 11. Problemas que permanecem

- A suite completa do cliente continua instável por timeout de 5000 ms. F2-18 não está resolvida.
- Browser autenticado OWNER/admin continua por validar, como na auditoria.
- `registerByAdministrator` continua a submeter e só depois confirmar.
- `hadPreviousPaidContract` continua sem sessão da transacção. O cancelamento completo é Fase 6.
- A confirmação concorrente do mesmo pagamento ainda pode devolver 409 no perdedor; o teste existente exige 200 e passou na suite do servidor.
- `CompanyAccessPolicy` continua desligada. A suspensão financeira é Fase 5.
- O relatório de implementação da Fase 4 ainda descreve a Fase 8 com gateway e webhooks. A especificação aprovada não inclui isso.

---

## 12. Riscos técnicos

- A escrita condicional depende da igualdade exacta das datas persistidas. Uma escrita concorrente que altere o período faz a avaliação reler, em vez de gravar o estado antigo.
- O lease do scheduler expira em 55 s. Uma avaliação mais longa pode sobrepor-se a outra instância; as escritas condicionais continuam a proteger o estado.
- A criação do lease usa `upsert`. Duas instâncias no primeiro arranque podem competir; o índice único de `key` trata a duplicação.
- A suite do cliente pode voltar a falhar sob carga, mesmo com os testes isolados verdes.

---

## 13. Estado Git final

| Item | Valor |
|------|--------|
| Branch | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Commit | nenhum |
| Push | nenhum |

Alterações desta correcção, além do trabalho já existente da Fase 4:

- modificados: `SubscriptionService.ts`, `PriceBookService.ts`, `SubscriptionStatusScheduler.ts`, `RegisterPage.test.tsx`
- novos: `PlatformSchedulerLock.model.ts`, `phase-4-corrections.mongo.test.ts`, este relatório

---

## 14. Recomendação para nova auditoria

**CORRECÇÕES PARCIAIS.**

Os problemas de backend pedidos (estado comercial concorrente, PriceBook atómico, rollback Founder, idempotência, empresas antigas e scheduler) têm implementação e testes Mongo que passaram. A suite completa do servidor passou.

A Fase 4 pode ir a nova auditoria independente. A auditoria deve tratar como limitação aberta a falha da suite completa do cliente e F2-18. Não fazer commit, push, merge nem iniciar a Fase 5 sem autorização explícita.
