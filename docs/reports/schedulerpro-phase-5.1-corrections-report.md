# Relatório de correcções da Fase 5.1 — Pós-auditoria

**Data:** 28/12/2026  
**Tipo:** Correcção da Fase 5 com base na auditoria independente read-only.  
**Branch:** `feature/platform-phase-5-access-policy`  
**HEAD:** `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean. `develop` não foi alterada.

A Fase 6 não foi iniciada.

**Classificação:** **CORRECÇÕES CONCLUÍDAS.**

As correcções pedidas foram implementadas e as suites completas desta sessão passaram. Esta conclusão não autoriza o commit. A Fase 5 deve passar por nova auditoria independente antes de qualquer decisão de integração.

O fluxo autenticado da interface não foi verificado no browser: a API em `http://localhost:3000` não estava em execução. Não se usou a base de produção.

---

## 1. Estado inicial da branch e HEAD

Checkpoint executado antes de alterar ficheiros:

| Item | Valor confirmado |
|------|------------------|
| Branch | `feature/platform-phase-5-access-policy` |
| HEAD | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| `origin/develop` | `c4c44f6abd8946ceaae591da8df1f95d8868a4e4` |
| Working tree | alterações não commitadas da Fase 5, relatório de implementação e relatório da auditoria |

As alterações preexistentes da Fase 5 foram preservadas. O relatório da auditoria não foi reescrito.

---

## 2. Problemas encontrados

A auditoria classificou a Fase 5 como **B — VALIDADA COM RESSALVAS**. Os itens tratados nesta fase:

| ID | Problema |
|----|----------|
| F5-C01 | Duas concessões simultâneas de excepção financeira eram aceites |
| F5-D01 | Divergência entre Fase 0 e desenho comercial sobre `TRIAL_EXPIRED` |
| F5-T01 | Cancelamento público sem HTTP com token real |
| F5-T02 | Rotas mockadas não exerciam a política real |
| F5-T03 | Reactivação com spy de `hasIndependentBlock` |
| F5-C02 | 11000 de suspensão administrativa podia devolver 500 |
| F5-C03 | `hasIndependentBlock` fora da sessão de reactivação |
| F5-U01 | Falha de `getAccess` silenciosa em `CompanyPage` |
| F5-U02 | Histórico administrativo desactualizado e códigos crus |
| F5-N01 | `ownerLimitedAccess` não lido pelas rotas |
| F5-N02 | Comentários desactualizados na expiração |
| F5-N03 | Auditoria depois do commit |

---

## 3. Correcções realizadas

### F5-C01

`FinancialException` passou a ter `closedAt`. Índice único parcial `{ companyId: 1 }` com `closedAt: null`. A concessão:

1. Toca a empresa na transacção, para serializar com suspensão e reactivação.
2. Recusa se existir excepção aberta ainda válida.
3. Fecha a excepção aberta já expirada, preservando o histórico.
4. Insere a nova excepção.
5. Mapeia 11000 para `FINANCIAL_EXCEPTION_EXISTS` e HTTP 409.

A validade de acesso continua a ser `startsAt <= now < expiresAt`. O scheduler não prolonga a excepção.

### F5-C02

`AdminSuspensionService.suspend` mapeia apenas o código 11000 para `ADMIN_SUSPENSION_EXISTS` e HTTP 409. Outros erros de persistência não são convertidos em conflito.

### F5-C03

`applyOperationalReactivation` toca a empresa na sessão, passa a sessão a `hasIndependentBlock` e a `CompanyAccessPolicy`. Suspensão, levantamento e concessão também tocam a empresa na mesma transacção. Assim, uma suspensão ou excepção concorrente com a reactivação gera conflito de escrita e a transacção repete ou falha, em vez de restaurar staff com um bloqueio entretanto criado.

A suspensão financeira derivada só de datas não é uma escrita. Esse caso continua a ser lido no instante da verificação transaccional.

### F5-U01

`CompanyPage` distingue carregamento, consulta concluída e erro. O erro de comunicação não é apresentado como bloqueio. Há nova tentativa.

### F5-U02

Depois de suspender, levantar ou conceder, a administração volta a consultar autorização e históricos. Os motivos são traduzidos. Se a actualização falhar, `runAction` mostra o erro.

### F5-N01

As rotas continuam a escolher `AUTHENTICATE` ou `OWNER_ADMIN_READ`. `ownerLimitedAccess` permanece no contrato da política e não é uma segunda fonte de autorização.

### F5-N02

Comentário e log de `AppointmentExpirationService` passaram a `findAllNotDeleted`. As regras de expiração não foram alteradas.

### F5-N03

A auditoria de suspensão, levantamento e excepção passou a ser gravada na mesma transacção. `PlatformAuditService.record` aceita sessão. Continua append-only. Os restantes fluxos da plataforma mantêm o padrão anterior, fora deste âmbito.

---

## 4. Ficheiros alterados e justificações

### Servidor

- `FinancialException.model.ts` — `closedAt` e índice único parcial.
- `FinancialExceptionService.ts` — exclusividade, fecho de expiradas, 11000, auditoria transaccional.
- `AdminSuspensionService.ts` — 11000, toque da empresa, auditoria transaccional, sessão em `findActive`.
- `PlatformAuditService.ts` — sessão opcional.
- `CompanyAccessPolicy.ts` — leitura com sessão.
- `IndependentOperationalBlockService.ts` — sessão.
- `CompanyRepository.ts` — `touchAccessSerialization`.
- `CompanyService.ts` — verificação transaccional na reactivação.
- `AppointmentExpirationService.ts` — comentários e log.

### Cliente

- `CompanyPage.tsx` / `CompanyPage.test.tsx` — estados de autorização.
- `PlatformHomePage.tsx` / `PlatformHomePage.test.tsx` — refresh e tradução.

### Testes

- `CompanyAccessPolicy.test.ts`
- `CompanyService.lifecycle.test.ts`
- `AdminSuspensionService.duplicate.test.ts`
- `FinancialExceptionService.duplicate.test.ts`
- `phase-5.1-corrections.mongo.test.ts`

### Documentação

- `docs/reports/schedulerpro-phase-5-implementation-report.md`
- este relatório

Os mocks `assert-company-access-mock.ts` mantêm-se nos testes unitários e de rotas com repositórios simulados. A cobertura HTTP real ficou nos testes Mongo da Fase 5.1.

---

## 5. Decisão sobre F5-D01

A especificação original não era inequívoca:

- Fase 0, B.3: «Só neutraliza o bloqueio financeiro.» Prioridade 10, `TRIAL_EXPIRED`, sem «sem excepção válida». Prioridade 11, suspensão financeira «sem excepção válida».
- Desenho comercial 4.6: depois do teste aplica-se a 4.5, tolerância e suspensão financeira.
- Desenho comercial 6.1 e 7: a excepção autoriza acesso temporário com pagamento por regularizar e neutraliza só o bloqueio financeiro abrangido.

Foi pedida decisão. A opção aprovada: **manter o comportamento actual**. A excepção neutraliza `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION`, sem alterar `trialEndsAt`, `currentPeriodEnd`, `Subscription.status` ou `Payment`.

Testes: unitários da política neutralizam `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION` de contrato pago com excepção válida no instante anterior a `expiresAt`; o unitário volta a bloquear `TRIAL_EXPIRED` no instante `expiresAt`. O teste Mongo cobre empresa após o teste nos três instantes: antes de `expiresAt`, exactamente em `expiresAt` e depois. Não há teste Mongo dos três instantes em contrato pago.

---

## 6. Integridade concorrente de FinancialException

Não se confia só em leitura prévia seguida de insert. A garantia é o índice único parcial de documento aberto por empresa, dentro da transacção, com fecho da linha expirada antes da nova inserção.

O teste Mongo repetiu cinco rondas de duas concessões simultâneas. Em todas, uma foi aceite, a outra devolveu 409, e ficou uma única excepção válida e aberta. Empresas diferentes podem receber excepções ao mesmo tempo. Depois de expirar, uma nova concessão é aceite e o histórico permanece.

---

## 7. Testes adicionados

- Unidade: 11000 de suspensão e de excepção; outros erros não viram 409.
- Unidade: política neutraliza `TRIAL_EXPIRED` e `FINANCIAL_SUSPENSION` com excepção; no `expiresAt` o bloqueio volta.
- Mongo HTTP: cancelamento público com token real durante bloqueio comercial; token inválido ou inexistente; empresa eliminada.
- Mongo HTTP: dashboard bloqueado, OWNER consulta, staff não autentica nem lê autorização, convite recusado sem consumo, lembrete não enviado.
- Mongo: reactivação operacional com bloqueio financeiro e suspensão administrativa reais; staff individualmente inactivo não restaurado; só `companyDeactivationSuspended` seria restaurável; assinatura, pagamentos e excepções inalterados.
- Mongo: concorrência de excepções e de suspensões.
- Cliente: erro de `getAccess`; refresh e tradução após suspender.

Ficheiros que usam `assert-company-access-mock.ts`: testes unitários de autenticação, agendamentos, lembretes/notificações e middlewares; testes de rotas mockadas de disponibilidade, convites, marcações públicas, dashboard, relatórios e isolamento multi-tenant. Esses mocks continuam necessários onde o repositório já é simulado. Não substituem a política real nos testes Mongo novos.

---

## 8. Comandos executados e resultados

Sem aumento de timeout, sem `.only` e sem `.skip`. Sem base de produção.

| Comando | Resultado |
|---------|-----------|
| `npx tsc --noEmit` no servidor | exit 0 |
| `npx tsc -b --noEmit` no cliente | exit 0 |
| Unitários política, duplicados e lifecycle | 4 ficheiros, 18 testes, exit 0 |
| `CompanyPage` e `PlatformHomePage` | 2 ficheiros, 52 testes, exit 0 |
| Mongo Fase 5 + 5.1, primeira execução conjunta | 17/18; falha de fixture por e-mail duplicado no segundo `seedAppointment` |
| Mongo Fase 5.1 isolado após correcção da fixture | 6/6, exit 0 |
| Suite completa do servidor | **143 ficheiros, 1730 testes, 1730 aprovados**, 404,37 s, exit 0 |
| Suite completa do cliente | **151 ficheiros, 1727 testes, 1727 aprovados**, 520,88 s, exit 0 |
| `npm run build` no cliente | exit 0 |

A primeira falha Mongo foi da fixture de teste, não da regra de cancelamento. O cancelamento HTTP com token real já tinha devolvido 200 antes dessa falha.

---

## 9. Falhas encontradas

- Typecheck inicial do servidor: import `Logger` não usado em `FinancialExceptionService.ts`. Removido. Typecheck seguinte: exit 0.
- Mongo 5.1: `seedAppointment` reutilizava o e-mail do funcionário. Corrigido. Repetição: 6/6.
- A suite completa do servidor e a do cliente passaram nesta sessão. Os flakes de timeout de 5000 ms observados na auditoria não se repetiram aqui. Os limites não foram aumentados.

---

## 10. Riscos residuais

- A suspensão financeira depende de datas. Uma mudança só temporal, sem escrita, não serializa com a reactivação; a verificação lê o instante actual dentro da sessão.
- `PaymentService.confirm` não toca a empresa. Um pagamento concorrente com a reactivação remove o bloqueio financeiro; não cria um bloqueio novo.
- Os restantes fluxos de auditoria da plataforma continuam a gravar depois do commit.
- `DELETE /api/companies/:id` continua sem middleware operacional, dívida da Fase 4.
- Lease de 55 segundos do scheduler de estado, herdado (`F4-R01`).
- Browser autenticado não verificado nesta sessão.
- Mocks de política nas rotas unitárias/mockadas permanecem; a prova HTTP real está nos testes Mongo.

---

## 11. Itens não implementados e justificações

- Relabelar `TRIAL_EXPIRED` para `FINANCIAL_SUSPENSION`: a decisão aprovada manteve os dois motivos e a neutralização pela excepção.
- Alterar `PaymentService` para tocar a empresa: fora do âmbito mínimo; o pagamento não cria bloqueio independente novo.
- Mover toda a auditoria da plataforma para transacção: alteração transversal; só os fluxos da Fase 5 foram incluídos.
- Arrancar a API contra a base local de produção: recusado.
- Fase 6: não autorizada.

---

## 12. Git

Não houve commit, push nem merge. `develop` e `origin/develop` permanecem em `c4c44f6abd8946ceaae591da8df1f95d8868a4e4`.

---

## 13. Fase 6

A Fase 6 não foi iniciada.
