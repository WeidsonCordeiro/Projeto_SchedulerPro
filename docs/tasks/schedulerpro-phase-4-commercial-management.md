# Fase 4 — Gestão comercial

**Data:** 28/12/2026  
**Tipo:** Relatório de implementação.  
**Branch:** `feature/platform-phase-4-commercial-management`  
**HEAD:** `ee3249082ee5b492a4e8a052da3dd4777dc7fb80`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 5 não foi iniciada.

**Classificação:** **B — VALIDADA COM RESSALVAS.**

A classificação A não se aplica. O fluxo comercial principal está implementado e coberto por testes Mongo e unitários, mas o fluxo autenticado de OWNER e administrador global não foi exercido no browser; a autorização efectiva da Fase 5 continua desligada; e a suite completa do cliente voltou a falhar no flake F2-18, apesar da repetição isolada ter passado.

---

## 1. Estado Git inicial

Checkpoint executado antes de alterar código.

| Item | Valor confirmado |
|------|------------------|
| Branch inicial | `develop` |
| HEAD completo | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Último commit | `ee32490 Implementa os pedidos de desactivação e reactivação operacional da Fase 3.` |
| Working tree | limpa |
| Staged | nenhum |
| Unstaged | nenhum |
| Untracked | nenhum |

O estado descrito no pedido da Fase 4 estava desactualizado: a Fase 3 já estava em `develop`/`HEAD`. Os relatórios das Fases 1, 2 e 3, e a auditoria final da Fase 3, estavam presentes. Com a working tree limpa, foi criada a branch `feature/platform-phase-4-commercial-management` a partir deste `develop`.

---

## 2. Branch e HEAD

| Item | Valor |
|------|--------|
| Branch de trabalho | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Base | `develop` em `ee32490` |
| Commit da Fase 4 | nenhum |

---

## 3. Documentos consultados

- `docs/reports/schedulerpro-platform-administration-commercial-design.md` — secções 4, 6, 12 e 19
- `docs/reports/schedulerpro-phase-0-technical-design.md`
- `docs/tasks/schedulerpro-phase-1-foundations-corrections.md`
- `docs/tasks/schedulerpro-phase-2-registration-approval-trial.md`
- `docs/tasks/schedulerpro-phase-3-operational-management.md`
- `docs/reports/schedulerpro-phase-3-final-read-only-audit.md`

O plano técnico consolidado de 21/12/2026 continua sem ficheiro próprio no repositório. A ordem das fases foi lida na secção 19 da especificação.

---

## 4. Arquitectura existente encontrada

**Implementado e reutilizado**

- `Subscription` já tinha `status`, trial, `billingAnchorDay`, período, `agreedAmount`, `currency` e `founder`.
- `TrialStartService` continua a ser a única primeira activação.
- `TrialExtensionService.hasConfirmedPayment()` devolvia sempre `false`.
- `addCivilMonths(..., anchorDay)` já existia em `SCHEDULERPRO_CIVIL_TIME_V1`.
- `PLATFORM_PAYMENT_RECORD` e `PLATFORM_PRICE_UPDATE` já estavam declaradas, sem rotas.
- Transacções reutilizam `withCompanyLifecycleTransaction`.
- Cookies tenant e plataforma continuam separados. As rotas `/api/platform` não reutilizam o cookie tenant.
- `CompanyAccessPolicy` existe e **não** foi ligada às rotas. `IndependentOperationalBlockService.hasIndependentBlock` continua `false`.

**Ainda inexistente no início da Fase 4**

- `PriceBook`, `Payment`, `FounderCounter` e `BillingPeriodService`.

---

## 5. Modelos reutilizados e novos

**Reutilizado e completado**

- `Subscription`: `country`, `priceKind` (`founder|standard`), `graceEndsAt`, `billingAnchorAt`.

**Novos**

- `PriceBook` — `planCode: barbearia`, país, moeda, montantes fundador/standard, vigência, autor. Índice único parcial de preço activo por plano e país.
- `Payment` — empresa, assinatura, valor, moeda, método, referência, estado `submitted|confirmed|rejected`, períodos, `idempotencyKey`, `requestFingerprint`. Índices: chave de idempotência única; um `submitted` pendente por assinatura; `{ subscriptionId, periodStart }` único para confirmados.
- `FounderCounter` — singleton `global`, `usedSlots`, `maxSlots: 5`, histórico mínimo de atribuições.

---

## 6. Serviços implementados

- `PriceBookService` — seed inicial 49,99 / 79,99, leitura vigente, alteração administrativa, gate de preço no registo.
- `FounderPricingService` — atribuição atómica com `usedSlots < 5` dentro da transacção.
- `BillingPeriodService` — P2, P9, primeiro período em trial, tolerância de 3 dias civis.
- `PaymentService` — submissão OWNER, registo administrativo, confirmação, rejeição, idempotência.
- `SubscriptionService` — leitura comercial, `hasConfirmedPayment`, transições `trialing|active|past_due`, acordo e períodos.
- `CommercialNotificationService` — avisos mínimos de submissão, confirmação e rejeição.
- `SubscriptionStatusScheduler` — avaliação in-process de `past_due`, no padrão dos jobs actuais.

`TrialStartService` passa a persistir o país. `TrialExtensionService.hasConfirmedPayment` consulta pagamentos confirmados. `AuthService.register` recusa o registo público se não houver PriceBook activo para o país.

---

## 7. Regras comerciais implementadas

**Implementado**

- Pagamento manual: o OWNER submete método, referência e `idempotencyKey`. O backend calcula valor, moeda e período. Estado inicial `submitted`.
- Só o administrador com `PLATFORM_PAYMENT_RECORD` confirma ou rejeita. O frontend não envia `confirmed` como autoridade. O OWNER nunca confirma.
- O administrador também pode registar e confirmar um pagamento recebido, na mesma transacção de confirmação.
- Moeda e país vêm de `Company.country` persistido: `PT`→`EUR`, `BR`→`BRL`. Pedido com outra moeda é recusado. Sem conversão.
- Métodos: PT usa MB WAY ou transferência; BR usa Pix.
- Durante o trial, a UI mostra a proposta da tabela vigente. O acordo grava-se na primeira confirmação elegível. Renovações usam o acordo.
- Founder: 5 vagas globais. Sem vaga → standard. Reconfirmação do mesmo pagamento não consome outra vaga. Founder é recusado se já existir contratação anterior cancelada com pagamento.
- Primeiro pagamento em trial: período `[trialEndsAt, addCivilMonths(trialEndsAt, 1, tz, anchorDay))`. Não altera `trialStartedAt`/`trialEndsAt`. Status continua `trialing` até `trialEndsAt`.
- Antecipado: novo período começa em `currentPeriodEnd`.
- No vencimento ou na tolerância: começa no vencimento original.
- Depois da tolerância: começa no instante da confirmação; essa data passa a ser a âncora.
- A data de referência é o instante persistido da confirmação no backend.
- `past_due` persiste-se na leitura e no scheduler. A Fase 4 **não** aplica suspensão financeira nem altera `Company.isActive`.
- Empresas antigas sem país ou assinatura recebem erro controlado `COMMERCIAL_DATA_MISSING`, não 500.
- Seed inicial só cria a linha se ainda não existir qualquer PriceBook para o país, para não reactivar um preço desactivado.

**Dependência futura**

- Recuperação de Founder após cancelamento completo e reentrada: Fase 6. O serviço já recusa Founder quando há contrato anterior cancelado com pagamento, mas o ciclo completo de cancelamento não foi implementado.

---

## 8. APIs e permissões

**Tenant, só OWNER**

- `COMPANY_BILLING_READ`, `COMPANY_PAYMENT_SUBMIT`
- `GET /api/companies/:id/billing`
- `GET /api/companies/:id/payments`
- `POST /api/companies/:id/payments`
- Isolamento: `companyId` da sessão; `:id` alheio → 404
- Estas rotas **não** usam `requireOperationalCompany`, para o OWNER poder regularizar.

**Plataforma**, com `requirePlatformAdmin` e permissão

- `GET /api/platform/price-book` — `PLATFORM_PRICE_READ`
- `GET /api/platform/price-book/history` — `PLATFORM_PRICE_READ`
- `PATCH /api/platform/price-book` — `PLATFORM_PRICE_UPDATE`
- `GET /api/platform/subscriptions` — `PLATFORM_SUBSCRIPTION_READ`
- `GET /api/platform/payments` — `PLATFORM_PAYMENT_READ`
- `POST /api/platform/payments` — `PLATFORM_PAYMENT_RECORD`
- `POST /api/platform/payments/:paymentId/confirm` — `PLATFORM_PAYMENT_RECORD`
- `POST /api/platform/payments/:paymentId/reject` — `PLATFORM_PAYMENT_RECORD`
- `GET /api/platform/founder-counter` — `PLATFORM_FOUNDER_READ`

`ALL_PLATFORM_PERMISSIONS` inclui as novas permissões de leitura. ADMIN, MANAGER e EMPLOYEE tenant não recebem as permissões comerciais.

O pagamento não altera `Company.isActive`, pedidos operacionais, `User.isActive` nem suspensões.

---

## 9. Interfaces frontend

**OWNER em CompanyPage**, Bootstrap, textos em português:

- estado da assinatura, fim do trial, proposta ou preço acordado, moeda, período, vencimento
- histórico de pagamentos
- formulário de submissão
- pagamento `submitted` aparece como **Submetido**, nunca como confirmado

**Administrador em PlatformHomePage**, por permissão:

- vagas Founder
- PriceBook activo, alteração e histórico
- pagamentos pendentes, confirmar/rejeitar
- registo e confirmação de pagamento recebido
- lista de assinaturas
- 401 → login; 403/500/rede com retry, no padrão já usado

Sem dashboards financeiros extra. Tabelas com `table-responsive`. Sem Tailwind.

---

## 10. Transacções e concorrência

A confirmação corre numa transacção: Payment + Subscription + FounderCounter. A atribuição Founder usa `findOneAndUpdate({ usedSlots: { $lt: 5 } }, { $inc: { usedSlots: 1 } })`. Falha da transacção faz rollback; a vaga não fica consumida.

Auditoria e notificações correm depois do commit, com wrappers seguros. Falha de notificação não reverte o pagamento.

**Testado com persistência real e `Promise.all`**

- última vaga Founder entre duas empresas
- confirmação concorrente do mesmo pagamento

**Não testado de forma isolada**

- falha injectada a meio da transacção para provar o rollback da vaga Founder. O rollback depende da transacção Mongo já usada nas fases anteriores.

---

## 11. Idempotência

- `Payment.idempotencyKey` é único.
- A mesma chave com o mesmo fingerprint devolve o pagamento já gravado.
- A mesma chave com fingerprint diferente é recusada.
- Confirmar um pagamento já confirmado devolve o estado confirmado, sem segundo período nem segunda vaga Founder.
- Um único `submitted` pendente por assinatura.

**Testado:** repetição da mesma chave; confirmação concorrente do mesmo pagamento.

---

## 12. Testes executados e resultados

Typecheck:

- `server`: `tsc --noEmit` passou.
- `client`: `tsc -b --noEmit` passou.

Não houve `.skip`, `.only` nem aumento de timeout.

### Específicos da Fase 4

1. Unitários `BillingPeriodService`, `commercial-market`, `commercial-permissions` e `PriceBookService`: **14/14 passou**.
2. Fase 4 Mongo, primeira execução após o teste de registo administrativo: 12/13. O caso do primeiro pagamento em trial excedeu 5000 ms (5453 ms). Timeout não foi aumentado.
3. Fase 4 Mongo, repetição isolada: **13/13 passou**.
4. Fase 2 Mongo, depois de reutilizar a sessão administrativa no `beforeAll` para não ultrapassar o rate limit de `POST /platform/activate`: **25/25 passou**.
5. Fase 3 Mongo: **25/25 passou**.

### Suite completa do servidor

6. Primeira execução: **138 ficheiros, 1691 testes, passou**.
7. Segunda execução, depois do teste adicional de registo administrativo: **138 ficheiros, 1692 testes, passou**.

### Suite do cliente

8. Testes focados `RegisterPage` + `CompanyPage` + `PlatformHomePage` + `companyPermissions`: **67/67 passou**.
9. `PlatformHomePage` após histórico e registo administrativo: **11/11 passou**.
10. Suite completa, primeira execução desta sessão: processo terminou com segmentation fault depois de uma falha F2-18 em `RegisterPage`.
11. Suite completa, segunda execução: 151 ficheiros, 1725 testes, 4 falhas: três timeouts de 5000 ms em `RegisterPage` e `App` a não encontrar o heading do dashboard enquanto ainda mostrava `Carregando...`.
12. `App.test.tsx` isolado: **2/2 passou**.
13. `RegisterPage` isolado: primeira repetição 11/12 (F2-18, `Criando conta...` já ausente); segunda repetição **12/12 passou**.
14. Suite completa, terceira execução: 151 ficheiros, 1725 testes, **1 falha F2-18** no mesmo caso de timezone. Os testes comerciais de `CompanyPage` e `PlatformHomePage` passaram nesta execução.

### Distinção de evidência

**Testado com Mongo real**

- preços PT/BR, primeiro pagamento em trial, Pix/BRL, isolamento 404
- método/moeda inválidos, OWNER a confirmar → 401, admin sem permissão → 403
- última vaga Founder, confirmação concorrente, preço acordado imutável após alteração da tabela
- renovação antecipada, regularização após tolerância, rejeição, idempotência, registo administrativo
- gate de preço no registo e recusa de extensão de trial após pagamento confirmado

**Testado com mocks**

- `CompanyPage` e `PlatformHomePage` com API mockada
- `AuthService` unitário com `PriceBookService` mockado

**Não testado**

- fluxo autenticado no browser com OWNER ou administrador global
- primeiro pagamento depois do fim do trial, em Mongo
- pagamento no dia do vencimento e durante a tolerância, em Mongo (P9 no vencimento está coberto no unitário)
- falha injectada da transacção Founder
- empresa antiga sem país, em Mongo da Fase 4
- scheduler `past_due` em execução real do processo

### Browser

A API local não estava em execução. Sem criar credenciais:

- `/company` sem sessão redireccionou para `/login`
- `/platform` sem API mostrou o retry de rede
- `/platform/login` mostrou o formulário com email, palavra-passe e TOTP

O fluxo autenticado comercial não foi visto.

---

## 13. Problemas encontrados

- `isValidCommercialAmount(79.99)` falhava por vírgula flutuante; a validação passou a comparar cêntimos.
- O seed inicial recriava um PriceBook activo depois de o teste desactivar o preço PT. O seed passou a ignorar o país se já existir qualquer linha.
- O teste novo da Fase 2 elevou as activações administrativas acima do rate limit 20 de `POST /platform/activate`. A Fase 2 passou a criar o administrador uma vez no `beforeAll`. O limite de produção não foi alterado.
- A regularização tardia no teste Mongo sobrepunha o período ainda futuro do trial; o teste passou a recuar também os períodos do pagamento confirmado.
- A suite do cliente continua sensível a F2-18 e a timeouts de 5000 ms.

---

## 14. Riscos remanescentes

- A autorização efectiva continua na Fase 5. Um pagamento confirmado **não** bloqueia nem desbloqueia o uso operacional.
- `past_due` fica persistido, mas a empresa pode continuar `isActive: true`.
- Empresas antigas sem país ou assinatura ficam com erro comercial controlado; não há migração automática.
- O valor proposto na submissão usa as vagas Founder ainda livres; a atribuição definitiva só ocorre na confirmação. Duas submissões simultâneas podem ambas mostrar preço fundador; só uma confirmação obtém a vaga.
- As suites do cliente continuam flaky sob carga.

---

## 15. Dependências das Fases 5, 6, 7 e 8

- **Fase 5:** ligar `CompanyAccessPolicy`, suspensão financeira e administrativa, bloqueio operacional após tolerância. `hasIndependentBlock` continua `false`.
- **Fase 6:** cancelamento e reentrada completos; a recusa de Founder após contrato anterior pago já está preparada no serviço, sem o ciclo completo.
- **Fase 7:** calendário comercial completo de notificações. A Fase 4 só envia avisos de submissão, confirmação e rejeição.
- **Fase 8:** integração, concorrência e regressão. Validar o funcionamento integrado das fases anteriores. Os pagamentos permanecem manuais: Portugal com MB WAY ou transferência bancária, Brasil com Pix, e confirmação administrativa.

Não foram implementados: suspensão financeira efectiva, suspensão administrativa, `CompanyAccessPolicy` nas rotas, cancelamento, reentrada, planos anuais, WhatsApp, P7. Gateway, webhooks, débito recorrente e cobrança automática ficam fora do âmbito aprovado.

---

## 16. Estado Git final

| Item | Valor |
|------|--------|
| Branch | `feature/platform-phase-4-commercial-management` |
| HEAD | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| `develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` (inalterada) |
| `origin/develop` | `ee3249082ee5b492a4e8a052da3dd4777dc7fb80` |
| Commit | nenhum |
| Push | nenhum |
| Working tree | alterações da Fase 4 por commitar, incluindo este relatório |

Aguardar autorização explícita antes de commit, push, merge ou início da Fase 5.

---

## 17. Classificação da Fase 4

**B — VALIDADA COM RESSALVAS.**

Evidência a favor: modelos, serviços, APIs, permissões, UI comercial, transacção de confirmação, Founder concorrente, P9 e preservação do trial estão implementados; a suite completa do servidor passou; os testes Mongo da Fase 4 passaram na repetição isolada; as Fases 2 e 3 passaram em isolamento.

Ressalvas que impedem A:

- o fluxo autenticado não foi visto no browser;
- a Fase 5 continua por ligar, pelo que o pagamento ainda não governa o acesso operacional;
- a suite completa do cliente não fechou verde nesta sessão por F2-18;
- alguns casos do pedido original (vencimento exacto em Mongo, falha injectada da transacção, empresa antiga) não têm teste dedicado.

---

## 18. Pontos de atenção para retomar depois da Fase 4

**Data:** 28/12/2026  
**Tipo:** Registo dos pontos de atenção depois das correcções e da auditoria read-only posterior.  
**Decisão:** **B — VALIDADA COM RESSALVAS.** Recomendação: apta para commit com ressalvas documentadas.  
**Âmbito:** estes pontos não reabrem a gestão comercial já implementada. Ficam registados para uma retoma posterior. A Fase 5 não está autorizada por este registo.

A primeira auditoria independente, anterior às correcções, está em `docs/reports/schedulerpro-phase-4-final-read-only-audit.md` e classificou a Fase 4 como **C**. As correcções estão em `docs/reports/schedulerpro-phase-4-corrections-report.md`. A auditoria posterior às correcções classificou a Fase 4 como **B**. Esse segundo relatório não foi gravado em ficheiro, porque o caminho da auditoria final já existia e não foi sobrescrito.

Nessa auditoria posterior, as suites completas passaram: servidor 139 ficheiros / 1705 testes; cliente 151 ficheiros / 1725 testes. F4-D01 foi corrigido neste documento: a Fase 8 é validação integrada, e os pagamentos permanecem manuais.

### Ordem sugerida de retoma

1. Verificação manual autenticada da Fase 4.
2. Residuais da Fase 4, se se decidir fechá-los antes das fases seguintes.
3. Fase 5, com autorização própria.
4. Fases 6, 7 e 8, cada uma com autorização própria.

### Verificação manual pendente

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F4-BROWSER | Os fluxos autenticados de OWNER e administrador global não foram exercidos no browser. Falta a passagem manual: billing, submissão de pagamento, PriceBook, confirmação, rejeição, vagas Founder e isolamento entre empresas. | Antes de produção, ou na próxima sessão com OWNER e administrador de teste |

### Residuais da Fase 4

Estes pontos não reabrem o ciclo comercial já implementado. Ficam registados para uma retoma posterior.

| ID | Ponto | Quando retomar |
|----|--------|----------------|
| F4-R01 | O lease do scheduler expira em 55 segundos e não é renovado. Uma execução mais longa pode sobrepor-se a outra instância. As escritas de estado continuam condicionais. | Endurecimento do scheduler, antes de produção multi-instância |
| F4-R02 | `hadPreviousPaidContract` é lido fora da sessão da transacção. A atribuição Founder continua atómica. Falta um teste da corrida e o ciclo completo de cancelamento. | Fase 6, ou endurecimento da Fase 4 |
| F4-R03 | `registerByAdministrator` submete o pagamento e só depois o confirma, em duas operações. Se a confirmação falhar, o pagamento pode ficar `submitted`. | Endurecimento da Fase 4 |
| F4-R04 | Na confirmação concorrente do mesmo pagamento, o pedido perdedor pode receber 409. Uma repetição posterior devolve o pagamento já confirmado. Não há período duplicado. | Contrato HTTP, se se decidir uniformizar a resposta |
| F4-R05 | O valor proposto na submissão usa as vagas Founder ainda livres. A atribuição definitiva só ocorre na confirmação. | Comportamento conhecido; rever se a proposta tiver de reservar a vaga |
| F2-18 | O teste de timezone de `RegisterPage` pode exceder 5000 ms sob carga. Na auditoria posterior, a execução isolada e a suite completa do cliente passaram. | Estabilização de testes |
| Timeouts | Suites e ficheiros Mongo podem falhar por timeout de 5000 ms sob carga e passar na repetição isolada. Os timeouts de produção e de teste não foram aumentados. | Estabilização de testes |

### Fases seguintes

| ID | Ponto | Fase |
|----|--------|------|
| Fase 5 | Ligar `CompanyAccessPolicy`. Persistir suspensão financeira e administrativa. `past_due` ainda não altera `Company.isActive` nem a autorização efectiva. `hasIndependentBlock` continua `false`. | 5 |
| Fase 6 | Cancelamento e reentrada. A recusa de Founder após contrato anterior pago já está no serviço, sem o ciclo completo. | 6 |
| Fase 7 | Completar o calendário de notificações comerciais e a rastreabilidade. A Fase 4 só avisa submissão, confirmação e rejeição. | 7 |
| Fase 8 | Validação integrada, concorrência e regressão. Pagamentos manuais: Portugal com MB WAY ou transferência; Brasil com Pix; confirmação administrativa. | 8 |
| Fases 1 a 3 | Pontos de atenção anteriores, incluindo F3-BROWSER e os residuais da secção P da Fase 3, permanecem abertos. | Antes de produção / retoma própria |

### Paragem desta documentação

- Os pontos de atenção ficam registados para retoma posterior.
- A classificação da Fase 4 permanece **B — VALIDADA COM RESSALVAS**.
- A Fase 5 não foi iniciada.
