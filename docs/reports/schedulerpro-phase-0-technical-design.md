# Fase 0 — Desenho técnico da administração da plataforma e gestão comercial

**Data da revisão:** 22/12/2026  
**Tipo:** Relatório da Fase 0. Desenho técnico actualizado. A Fase 1 fica autorizada depois da validação destes ajustes.  
**Fase autorizada neste documento:** Fase 0 fechada com os quatro ajustes. A implementação da Fase 1 segue o plano aprovado e não inicia a Fase 2.  
**Especificação:** [`schedulerpro-platform-administration-commercial-design.md`](schedulerpro-platform-administration-commercial-design.md)  
**Plano técnico:** consolidado de 21/12/2026, aprovado como referência de implementação. Não existia como ficheiro no repositório; a ordem das Fases 0 a 8 está reflectida na secção 19 da especificação.  
**Código nesta revisão documental:** nenhum ficheiro de `server/` ou `client/` é alterado por este relatório.

A especificação continua a ser a fonte de verdade das regras funcionais e comerciais. Este relatório fecha as decisões técnicas da Fase 0, incluindo os quatro ajustes de 22/12/2026.

---

## A. Resumo

A Fase 0 definiu o desenho técnico necessário para implementar as fundações sem reconstruir o SchedulerPro.

Ficaram definidos:

- a convenção `SCHEDULERPRO_CIVIL_TIME_V1` para horário de verão;
- a criação inicial do primeiro administrador global, com activação MFA por token de uso único;
- o contrato de `CompanyAccessPolicy`;
- os modelos mínimos;
- índices, transacções, idempotência e concorrência;
- schedulers in-process;
- segurança, incluindo a retirada da palavra-passe do e-mail;
- o bloqueio controlado das empresas antigas de teste.

Nenhuma regra comercial foi alterada. Os quatro ajustes de 22/12/2026 fecham lacunas técnicas sem reabrir o modelo comercial aprovado.

---

## B. Decisões técnicas

### B.1 Convenção de horário de verão — `SCHEDULERPRO_CIVIL_TIME_V1`

**Decisão:** o cálculo comercial usa o fuso IANA gravado no início do teste ou da contratação. Os instantes persistem em UTC. A conversão civil ↔ UTC segue uma convenção própria, sem depender do comportamento implícito do Luxon.

O Luxon continua a ser a biblioteca de cálculo, porque já existe em `server/src/utils/timezone.ts`. A implementação futura deve resolver explicitamente os dois casos de horário de verão.

**Algoritmo**

1. Converter o instante UTC de referência para data e hora civis no fuso gravado.
2. Somar dias ou meses de calendário sobre esses componentes civis, preservando hora, minuto, segundo e milissegundo.
3. Resolver o instante local resultante:
   - se existir um único instante UTC, usá-lo;
   - se o horário local não existir, avançar até ao primeiro horário local válido seguinte;
   - se o horário local for ambíguo, escolher o instante UTC mais cedo.
4. Gravar o resultado em UTC.
5. Não recalcular períodos já gravados se o fuso da empresa mudar depois.

**Justificação**

- Avançar no horário inexistente produz um instante válido, não antecipa o fim comercial e mantém a data civil pretendida sempre que o salto ocorre no mesmo dia. Em `Europe/Lisbon`, a passagem de 01:00 para 02:00 torna 01:30 inexistente; o resultado é 02:00 desse dia.
- Escolher o instante mais cedo no horário ambíguo é determinístico e não prolonga teste, tolerância ou período pago para além da primeira vez em que o relógio local atinge essa hora.

**Alternativas rejeitadas**

| Alternativa | Motivo |
|---|---|
| Recuar para o último horário válido | Anteciparia o fim do teste ou do período pago |
| Escolher o instante ambíguo mais tarde | Prolongaria o acesso em até uma hora |
| Usar só o default do Luxon | O default pode mudar e não fica documentado como regra do produto |
| Somar 24 h ou 72 h fixas | Contraria P1 e P8 |

**Meses de calendário**

O dia âncora é o dia original da contratação paga. Se o mês de destino não tiver esse dia, usa-se o último dia válido. O mês seguinte volta a tentar o dia âncora. A sequência aprovada `31/01 → 28/02 → 31/03` não se calcula a partir da data ajustada anterior.

**Aviso de 24 horas**

O aviso de suspensão iminente é `instanteDeSuspensaoUtc - 24 horas`. É uma duração absoluta. A tolerância de três dias continua a ser de calendário.

**Fusos de teste**

- `Europe/Lisbon`, com mudança de hora.
- `Atlantic/Azores` e `Atlantic/Madeira`, se forem seleccionáveis.
- Fusos brasileiros suportados pelo selector actual, incluindo `America/Sao_Paulo`, `America/Manaus`, `America/Fortaleza`, `America/Recife`, `America/Belem`, `America/Cuiaba`, `America/Porto_Velho`, `America/Rio_Branco` e `America/Noronha`.

O selector actual aceita qualquer fuso IANA válido. A convenção aplica-se a qualquer fuso gravado na empresa. Os testes cobrem Lisboa e os fusos brasileiros.

**Critérios de teste futuros**

- 30 dias de calendário a atravessar mudança de hora em `Europe/Lisbon`.
- Horário local inexistente.
- Horário local ambíguo.
- `America/Sao_Paulo` sem mudança actual de hora.
- Tolerância de três dias de calendário, distinta de 72 horas.
- Período histórico inalterado após mudança posterior do fuso da empresa.

### B.2 Criação inicial do administrador global

**Decisão:** um comando de operação, executado uma vez no ambiente, cria o primeiro `PlatformAdministrator`. O administrador global não se regista em `/register` e não confirma e-mail como uma empresa.

**Fluxo de activação segura**

1. O comando seguro cria o primeiro `PlatformAdministrator`.
2. O administrador fica com estado `pending_mfa`.
3. É disponibilizado um fluxo de activação limitado, com token de utilização única e prazo de validade.
4. O token permite exclusivamente configurar e confirmar o MFA.
5. O administrador configura TOTP.
6. O sistema valida um código TOTP.
7. A conta passa para `active`.
8. Apenas depois disso pode ser criada uma sessão administrativa completa.

**Comando**

1. O comando lê `PLATFORM_INITIAL_ADMIN_EMAIL`, `PLATFORM_INITIAL_ADMIN_SECRET` e `PLATFORM_INITIAL_ADMIN_PASSWORD` do ambiente. Nenhum destes valores fica no código.
2. Recusa a execução se já existir qualquer administrador global.
3. Recusa a execução se a criação inicial já tiver sido consumida.
4. Cria o administrador com estado `pending_mfa`, palavra-passe definida no acto e hash bcrypt, no mesmo padrão de `PasswordProvider`.
5. Gera um token de activação com finalidade `PLATFORM_MFA_ACTIVATION`. Persiste apenas o hash do token, com `expiresAt` e `usedAt`.
6. Envia por Resend um e-mail para `PLATFORM_INITIAL_ADMIN_EMAIL` com o link `{FRONTEND_URL}/platform/activate?token=...`. O e-mail não contém palavra-passe nem segredo TOTP.
7. Grava auditoria da criação.
8. Marca a criação inicial como consumida.

**Segurança obrigatória do token de activação**

- O token de activação não pode aceder às APIs administrativas.
- O token deve ter finalidade específica: `PLATFORM_MFA_ACTIVATION`.
- O token deve expirar.
- O token deve ser de utilização única.
- O segredo TOTP deve ser protegido, cifrado em repouso.
- A confirmação do MFA deve ser auditada.
- A activação repetida não pode criar sessões ou administradores adicionais.
- Um token já usado, expirado ou com finalidade distinta é recusado.
- Enquanto o estado for `pending_mfa`, o login administrativo completo é recusado.

**MFA:** TOTP. É a recomendação da especificação e não depende de e-mail como único factor. A Fase 1 implementa TOTP com `crypto` do Node, sem biblioteca nova. O segredo é cifrado com `PLATFORM_TOTP_ENCRYPTION_KEY`.

**Prevenção de duplicação:** índice único no e-mail do administrador e documento singleton da criação inicial.

**Acesso**

- Activação: `/platform/activate`.
- Login posterior: `/platform/login`, com e-mail, palavra-passe e código TOTP.
- Não há botão na página pública nem em `/login`.
- O prefixo da API é `/api/platform`.

**Recuperação**

O mecanismo de recuperação de emergência permanece separado da criação inicial.

- Um administrador activo pode repor o MFA de outro, com motivo e auditoria.
- A recuperação de emergência usa um segredo distinto, `PLATFORM_RECOVERY_SECRET`, de uso único, também fora do código.
- A recuperação não cria uma segunda criação inicial e não reabre o comando inicial.
- A recuperação não reutiliza o token de activação da criação inicial.

**Alternativa rejeitada:** criar o primeiro administrador por rota pública. A especificação proíbe criação pública de administradores.

### B.3 `CompanyAccessPolicy`

**Decisão:** uma política centralizada, com o nome `CompanyAccessPolicy`, devolve um resultado estruturado. Os middlewares e serviços existentes passam a consultá-la de forma incremental.

```ts
type CompanyAccessOperation =
  | "AUTHENTICATE"
  | "OWNER_ADMIN_READ"
  | "TENANT_OPERATE"
  | "PUBLIC_BOOK"
  | "PUBLIC_RESCHEDULE"
  | "PUBLIC_CANCEL_EXISTING"
  | "CLIENT_INVITE_ACCEPT"
  | "REMINDER_SEND"
  | "APPOINTMENT_EXPIRE";

type CompanyAccessDenialReason =
  | "COMPANY_NOT_FOUND"
  | "LEGACY_COMMERCIAL_DATA_MISSING"
  | "REGISTRATION_PENDING"
  | "REGISTRATION_REJECTED"
  | "EMAIL_NOT_VERIFIED"
  | "USER_INACTIVE"
  | "USER_SUSPENDED_BY_COMPANY"
  | "ADMIN_SUSPENSION"
  | "OPERATIONAL_DEACTIVATION"
  | "SUBSCRIPTION_CANCELLED"
  | "TRIAL_EXPIRED"
  | "FINANCIAL_SUSPENSION"
  | "NO_ACTIVE_ENTITLEMENT";

interface CompanyAccessDecision {
  allowed: boolean;
  operation: CompanyAccessOperation;
  reason: CompanyAccessDenialReason | null;
  reasons: CompanyAccessDenialReason[];
  companyId: string;
  evaluatedAt: Date;
  ownerLimitedAccess: boolean;
}
```

**Prioridade do motivo**, quando houver vários bloqueios:

1. Empresa inexistente ou eliminada.
2. Empresa antiga sem país, aprovação ou assinatura.
3. Registo rejeitado.
4. Registo pendente.
5. E-mail por confirmar.
6. Utilizador inactivo ou suspenso pela desactivação operacional.
7. Suspensão administrativa.
8. Desactivação operacional.
9. Cancelamento efectivo.
10. Teste expirado sem direito pago vigente.
11. Suspensão financeira sem excepção válida.
12. Ausência de direito operacional vigente.

A prioridade determina apenas o motivo principal apresentado ao utilizador. Não elimina nem ignora bloqueios independentes.

Requisitos:

- Avaliar todos os bloqueios relevantes.
- Preservar o estado de cada bloqueio.
- Não remover bloqueios por efeito indireto.
- Permitir identificar o motivo principal.
- Não autorizar acesso enquanto existir qualquer bloqueio impeditivo.

Exemplo: uma empresa com suspensão administrativa e suspensão financeira apresenta a suspensão administrativa como motivo principal. Quando essa suspensão é removida, a empresa continua bloqueada financeiramente.

**OWNER**

- Pode autenticar-se e consultar informação administrativa e comercial mesmo com a empresa bloqueada.
- Essa consulta não autoriza operação, agenda, link público nem criação de marcações.
- O e-mail por confirmar continua a impedir o login, como hoje.

**Excepção financeira**

- Só neutraliza o bloqueio financeiro.
- É válida se `evaluatedAt < expiresAt`.
- Um job atrasado não a prolonga.
- Não remove suspensão administrativa, desactivação operacional nem cancelamento efectivo.
- Não pode ultrapassar `cancelEffectiveAt`.

**Operações públicas**

- `PUBLIC_CANCEL_EXISTING`: a política comercial continua a permitir esta operação durante bloqueios comerciais.
- A autorização comercial não substitui a validação do agendamento.
- O serviço responsável pelo cancelamento deve validar:
  - token válido;
  - token associado ao agendamento correcto;
  - agendamento existente;
  - estado elegível para cancelamento;
  - prazo de cancelamento permitido;
  - regras de segurança existentes.
- A `CompanyAccessPolicy` determina apenas se o bloqueio comercial impede a operação.
- Empresas eliminadas não autorizam a operação nesta primeira implementação.
- A excepção não permite criação nem reagendamento de novos compromissos.
- `PUBLIC_BOOK` e `PUBLIC_RESCHEDULE`: bloqueados quando a empresa não pode operar.
- `CLIENT_INVITE_ACCEPT`: bloqueado durante indisponibilidade. O convite não é eliminado.

**Empresas antigas**

Sem país, aprovação ou assinatura: `LEGACY_COMMERCIAL_DATA_MISSING`. Sem erro 500. Sem assinatura automática.

**Integração incremental**

| Mecanismo actual | Operação futura |
|---|---|
| `auth.middleware.ts` + `assertUserMayAuthenticateAgainstCompany` | `AUTHENTICATE` |
| `requireOperationalCompany` | `TENANT_OPERATE` |
| `PublicBookingEligibility.requireActiveCompany` | `PUBLIC_BOOK` |
| `AppointmentService` criação e reagendamento | `TENANT_OPERATE` / `PUBLIC_RESCHEDULE` |
| `AppointmentService.cancelPublicByToken` | `PUBLIC_CANCEL_EXISTING` |
| `ClientInviteService.accept` | `CLIENT_INVITE_ACCEPT` |
| `ReminderService` | `REMINDER_SEND` |
| `AppointmentExpirationService` | `APPOINTMENT_EXPIRE` |

A expiração de agendamentos `scheduled` vencidos continua a ser higiene operacional e não depende de a empresa estar comercialmente activa.

**Fase 1:** implementar a fundação da política e os testes mínimos. A integração completa nos endpoints públicos, agendamentos e jobs pertence à Fase 5. Não activar parcialmente uma política que bloqueie ou liberte operações de forma inconsistente. O registo público novo continua fechado. A política mínima deve reconhecer empresas sem assinatura e sem dados comerciais, devolver motivos estruturados, preservar o acesso administrativo limitado do OWNER e não depender exclusivamente de `Company.isActive`.

### B.4 Modelos mínimos

O desenho para a Fase 1 e seguintes é este.

| Modelo | Campos mínimos | Fase |
|---|---|---|
| `PlatformAdministrator` | email único, passwordHash, status `pending_mfa` / `active` / `disabled`, totpSecret cifrado, permissions, createdAt | 1 |
| `PlatformSession` | administratorId, startedAt, lastActivityAt, revokedAt | 1 |
| `PlatformActivationToken` | administratorId, tokenHash, purpose `PLATFORM_MFA_ACTIVATION`, expiresAt, usedAt | 1 |
| `PlatformInitialAdmin` | singleton, consumedAt | 1 |
| `PlatformSettings` | `requireCompanyApproval` inicial `true` | 1 |
| `PriceBook` | planCode `barbearia`, country, currency, founderAmount, standardAmount, active, vigência, autor | 4 |
| `Company` | acrescentar `country`, `approvalRequired`, `approvalStatus` | 1 e 2 |
| `Subscription` | companyId, status, timezone, trialStartedAt, trialEndsAt, billingAnchorDay, currentPeriodStart, currentPeriodEnd, agreedAmount, currency, founder, cancellationRequestedAt, cancelEffectiveAt | 1 mínima; 4 completa |
| `Payment` | companyId, subscriptionId, amount, currency, method, receivedAt, periodStart, periodEnd, administratorId, recordedAt, note, idempotencyKey, requestFingerprint, correctsPaymentId | 4 |
| `FounderCounter` | singleton, usedSlots, maxSlots = 5 | 4 |
| `AdminSuspension` | companyId, reason, actorId, startedAt, endedAt | 5 |
| `FinancialException` | companyId, reason, actorId, startsAt, expiresAt | 5 |
| `OperationRequest` | companyId, type, status, requestedBy, decidedBy | 3 |
| `PlatformAudit` | actor, company, subscription, type, at, reason, before, after, requestId, paymentId | 1 mínima |
| `PlatformNotification` | recipientType, recipientId, eventType, milestoneKey, status, sentAt | 2 para registo; 7 para o calendário |

`Company.isActive` mantém-se como disponibilidade operacional. Não passa a representar o estado comercial.

Os campos comerciais de `Company` entram na Fase 1 como opcionais. Empresas antigas não recebem país, aprovação nem assinatura fictícios. A cópia de `requireCompanyApproval` para `approvalRequired` ocorre no registo futuro, na Fase 2. O fluxo público actual de registo não muda na Fase 1.

A colecção actual `notifications` continua exclusiva dos tenants. As notificações da plataforma usam colecção própria, porque o administrador global não tem `companyId`. A auditoria permanece separada das notificações.

### B.5 MongoDB e concorrência

**Transacções:** manter o padrão actual de `mongoose.startSession()`. Exigem replica set, já usado nos testes com `MongoMemoryReplSet`.

**Protecção de concorrência.** Utilizar conjuntamente:

- transacções MongoDB;
- índices únicos;
- operações condicionais;
- controlo de versões quando necessário.

**Índices únicos conceptuais**

- `PlatformAdministrator.email`
- `PlatformActivationToken.tokenHash`
- `Subscription`: no máximo uma assinatura vigente por `companyId`, com índice parcial sobre documentos não `cancelled`
- `Payment.idempotencyKey`
- `Payment`: um período por `{ subscriptionId, periodStart }`
- `OperationRequest`: um `pending` por `{ companyId, type }`
- `PlatformNotification`: `{ recipientType, recipientId, eventType, milestoneKey }`
- `FounderCounter`: um único documento `global`

**Operações condicionais**

- Início do teste: criar assinatura só se ainda não existir assinatura vigente.
- Primeira activação: `isActive: false → true` só nessa transacção.
- Vaga de fundador: `usedSlots < 5` na mesma transacção do primeiro pagamento.
- Extensão de teste: recusar se já existir pagamento confirmado, ou se o acumulado ultrapassar 30 dias.
- Activação MFA: consumir o token só se `usedAt` for nulo e `expiresAt` ainda for futuro; passar o administrador a `active` só a partir de `pending_mfa`.
- Bootstrap: criar o primeiro administrador só se o singleton ainda não estiver consumido.

**Idempotência**

Uma chave de idempotência deve estar associada:

- ao tipo de operação;
- ao identificador do recurso;
- ao conteúdo relevante da operação.

Se a mesma chave for reutilizada com dados diferentes, devolver um conflito controlado. O segundo pedido não pode criar outro efeito nem devolver silenciosamente o primeiro.

Exemplo:

Primeiro pedido:

```json
{
  "idempotencyKey": "payment-123",
  "amount": 49.99
}
```

Segundo pedido:

```json
{
  "idempotencyKey": "payment-123",
  "amount": 79.99
}
```

O segundo pedido produz um erro de conflito.

| Operação | Chave | Impressão do conteúdo relevante |
|---|---|---|
| Confirmação de e-mail | `userId` já verificado não volta a escrever | estado de verificação |
| Aprovação | `companyId + approvalStatus` já decidido não repete o início | decisão e empresa |
| Início do teste | `companyId + currentSubscription` | empresa e instante de início |
| Pagamento | `idempotencyKey` fornecida no registo manual | montante, moeda, período, assinatura |
| Notificação | destinatário + evento + marco | conteúdo do marco |
| Activação MFA | token de activação | administrador e finalidade |

**Testes obrigatórios de concorrência**

- Duas aprovações simultâneas. Fase 2, quando a aprovação funcional existir.
- Dois pagamentos simultâneos. Fase 4.
- Duas tentativas de criar assinatura vigente. Fase 1, com o índice e a escrita condicional mínimos.
- Duas tentativas de consumir a última vaga de fundador. Fase 4.
- Dois pedidos operacionais pendentes. Fase 3.
- Reutilização de chave de idempotência com dados diferentes. Fase 4 para pagamentos; o contrato fica fechado nesta Fase 0.

Os testes de funcionalidades ainda não implementadas preparam-se apenas quando a infraestrutura necessária existir.

### B.6 Schedulers

**Decisão:** manter os schedulers in-process de `server.ts`. Não introduzir Redis nem fila.

**Estratégia**

- Arranque imediato e intervalo fixo, como `ReminderScheduler`.
- Claim atómico no MongoDB, no padrão do lease dos lembretes.
- Marca de conclusão persistida, para o reinício não duplicar o efeito.
- Várias instâncias competem pelo mesmo claim; só uma conclui.
- A autorização efectiva lê o instante actual e não espera pelo job.

O atraso do job não prolonga excepção, não mantém acesso após cancelamento, não autoriza operação depois da tolerância, não duplica pagamento e não duplica notificação.

### B.7 Segurança

**Tokens e cookies**

| Ambiente | Access | Refresh | Cookies |
|---|---|---|---|
| Tenant | `ACCESS` / `REFRESH` actuais | actuais | `accessToken` / `refreshToken` |
| Plataforma | `PLATFORM_ACCESS` / `PLATFORM_REFRESH` | próprios | `platformAccessToken` / `platformRefreshToken` |
| Activação MFA | token opaco de finalidade `PLATFORM_MFA_ACTIVATION` | não aplicável | nenhum cookie de sessão |

Segredos distintos. O middleware de tenant recusa token de plataforma. `requirePlatformAdmin` recusa token de tenant. O payload de plataforma não leva `companyId`. O token de activação não é aceite por `requirePlatformAdmin` nem pelo middleware de tenant.

**Sessões:** colecção própria, revogáveis, com idle e timeout absolutos no mesmo espírito de `SessionConfig`. Uma sessão revogada não pode ser reutilizada.

**Rotas:** prefixo `/api/platform`, rate limit próprio, MFA obrigatório depois da criação inicial. Não existe rota pública de criação de administrador.

**Palavra-passe em claro**

Confirmado no código:

- `AuthService.register` envia `dto.password` a `sendWelcomeEmail`.
- `welcome.template.ts` mostra `temporaryPassword`.
- `UserService.create` também envia `dto.password`.

**Decisão:** o e-mail de boas-vindas passa a levar só o link de confirmação. No registo, o OWNER já escolheu a palavra-passe. Na criação interna de utilizador, o sistema envia um link de definição de palavra-passe, reutilizando o padrão já existente de recuperação: token com prazo, uso único e hash. A autenticação actual mantém-se.

Esta correcção entra na Fase 1, antes de qualquer novo registo público.

### B.8 Empresas antigas

Todas as empresas existentes são de testes.

- Podem ficar bloqueadas.
- Não recebem assinatura, teste, preço, vaga nem aprovação fictícia.
- Não há migração comercial automática.
- Não se eliminam dados.
- A política devolve `LEGACY_COMMERCIAL_DATA_MISSING`.
- O OWNER pode autenticar-se e consultar.
- A operação, o link público e os lembretes ficam bloqueados quando a política estiver integrada na Fase 5.
- O cancelamento público de marcação existente continua permitido, sujeito à validação do agendamento.
- A reutilização posterior exige procedimento administrativo explícito, ainda por definir.

Na Fase 1, a política reconhece estas empresas sem erro 500. A integração que bloqueia a operação actual fica para a Fase 5, para não deixar um bloqueio parcial e inconsistente.

---

## C. Ficheiros

**Criados na entrega original do relatório:** este ficheiro.

**Actualizado em 22/12/2026:** este mesmo ficheiro, com os quatro ajustes. Não existe um segundo relatório concorrente.

**Código criado ou modificado nesta revisão documental:** nenhum.

**Reutilizados como base do desenho**

- `server/src/utils/timezone.ts`
- `server/src/modules/auth/services/AuthService.ts`
- `server/src/providers/mail/templates/welcome.template.ts`
- `server/src/modules/users/services/UserService.ts`
- `server/src/middlewares/auth.middleware.ts`
- `server/src/middlewares/require-operational-company.middleware.ts`
- `server/src/modules/public-booking/services/PublicBookingEligibility.ts`
- `server/src/modules/appointments/services/AppointmentService.ts`
- `server/src/modules/reminders/services/ReminderService.ts`
- `server/src/modules/appointments/services/AppointmentExpirationService.ts`
- `server/src/modules/client-invites/services/ClientInviteService.ts`
- `server/src/providers/security/CookieProvider.ts`
- `server/src/modules/auth/services/SessionService.ts`
- `server/src/modules/auth/models/PasswordReset.model.ts`

---

## D. Testes

**Executados na revisão documental da Fase 0:** nenhum. Esta revisão não altera código.

**Testes a criar na Fase 1**

- Administrador sem `companyId`.
- Token de tenant recusado em `/api/platform`.
- Token de plataforma recusado nas APIs operacionais.
- Token de activação recusado nas APIs administrativas.
- MFA obrigatório antes do login administrativo.
- Bootstrap recusado na segunda execução.
- Sessão revogada não reutilizável.
- `requireCompanyApproval = true` por omissão.
- Estados de aprovação válidos.
- Empresa antiga sem assinatura: bloqueio controlado, sem 500.
- Duas assinaturas vigentes incompatíveis impedidas.
- E-mail de boas-vindas sem palavra-passe.
- Criação interna de utilizador sem envio de credenciais em claro.
- Empresa sem dados comerciais recebe motivo controlado.
- Suspensão administrativa tem prioridade de apresentação sobre financeira.
- Remover um bloqueio não remove outro.
- Operação pública de cancelamento não ignora validação de token.
- Empresa eliminada não autoriza `PUBLIC_CANCEL_EXISTING`.
- Regressão de login, refresh, logout e RBAC de tenant.

Os testes de calendário, pagamentos, aprovação simultânea, vagas de fundador e calendário de notificações pertencem às fases seguintes. A convenção `SCHEDULERPRO_CIVIL_TIME_V1` já tem critérios definidos em B.1. Os testes de concorrência listados em B.5 seguem a fase em que a infraestrutura existir.

---

## E. Riscos

| Risco | Mitigação |
|---|---|
| Cálculo comercial com default implícito do Luxon | Convenção explícita `SCHEDULERPRO_CIVIL_TIME_V1` |
| Mês seguinte calculado a partir da data ajustada | Dia âncora original preservado |
| Política a devolver só booleano | Contrato com motivo, lista de motivos e operação |
| Empresa antiga a provocar 500 | Motivo `LEGACY_COMMERCIAL_DATA_MISSING` |
| Palavra-passe no e-mail | Remoção desenhada para a Fase 1 |
| Job atrasado a autorizar acesso | Autorização pelo instante actual |
| Duas assinaturas vigentes | Índice parcial e escrita condicional |
| Token cruzado | Segredos, cookies e middlewares separados |
| Administrador `pending_mfa` sem caminho de activação | Token de uso único, com prazo e finalidade exclusiva |
| Token de activação a abrir APIs administrativas | Finalidade distinta; `requirePlatformAdmin` recusa o token |
| Cancelamento público a ignorar o agendamento | A política não substitui a validação do token e do estado |
| Idempotência a esconder pedido diferente | Conflito quando a mesma chave chega com conteúdo distinto |
| Prioridade a apagar bloqueios independentes | Avaliar todos os bloqueios; a prioridade só escolhe o motivo apresentado |
| Política parcial a bloquear empresas de teste na Fase 1 | Fundação testada; integração operacional na Fase 5 |

---

## F. Compatibilidade

O produto operacional actual permanece a base. A Fase 1 não deve abrir o novo registo público nem alterar a agenda, os clientes ou o portal.

Quando a política for integrada na Fase 5, as empresas de teste sem dados comerciais podem ficar bloqueadas. Isso está aprovado. O histórico operacional mantém-se.

`Company.isActive`, `User.isActive` e `companyDeactivationSuspended` mantêm-se. A marca de desactivação operacional só será ajustada na Fase 3.

O login, o refresh, o logout e o RBAC de tenant mantêm-se. Os cookies de plataforma usam nomes distintos e não substituem os cookies actuais.

---

## G. Pendências

- P7, retenção e anonimização.
- Procedimento administrativo futuro para reutilizar uma empresa antiga.
- Nomes definitivos de ficheiros e colecções, desde que o contrato desta fase se mantenha.
- Recuperação de emergência completa, separada da criação inicial, a detalhar quando for autorizada.
- Integração da `CompanyAccessPolicy` nos endpoints, na Fase 5.

Nenhuma destas pendências impede o desenho da Fase 1. A TOTP fica resolvida na Fase 1 com `crypto` do Node.

---

## H. Próxima fase

A Fase 1, autorizada depois desta validação, poderá criar:

- `PlatformAdministrator`, sessão, MFA, criação inicial e activação;
- settings e `requireCompanyApproval`;
- modelo mínimo de assinatura e aprovação;
- `CompanyAccessPolicy` mínima;
- auditoria mínima;
- retirada da palavra-passe do e-mail;
- tratamento controlado das empresas antigas;
- páginas mínimas `/platform/activate` e `/platform/login`.

A Fase 1 não autoriza o registo público novo, pagamentos, suspensões completas, cancelamento comercial nem o calendário comercial. A Fase 2 não começa sem autorização explícita.

---

## I. Validação dos quatro ajustes

1. Activação segura do primeiro administrador: incorporada em B.2 e B.7.
2. Cancelamento público: incorporado em B.3. A política não substitui a validação do agendamento. Empresas eliminadas não autorizam.
3. Idempotência e concorrência: incorporadas em B.5, incluindo conflito por chave reutilizada com dados diferentes.
4. Prioridade dos motivos: incorporada em B.3. A prioridade só escolhe o motivo apresentado.

Não há contradição com a especificação: o administrador continua sem criação pública, o MFA continua obrigatório, `/platform/login` continua o ponto de entrada, e as regras comerciais de preço, teste, aprovação, fundador, tolerância e cancelamento permanecem as da especificação.

Não há impedimento técnico real que bloqueie a Fase 1. Replica set já existe nos testes. Resend já existe. TOTP pode ser feito com `crypto`. A integração da política na operação actual fica deliberadamente na Fase 5.

---

## J. Confirmação de integridade desta revisão documental

- Nenhum código alterado por este relatório.
- Nenhum schema criado por este relatório.
- Nenhum dado modificado.
- Nenhuma migração executada.
- Nenhuma dependência instalada.
- Nenhum teste executado nesta revisão documental.
- A especificação comercial não foi modificada nesta entrega.
- Nenhuma operação Git realizada por este relatório.
- A Fase 2 não foi iniciada.

A Fase 0 fica concluída como desenho técnico, com os quatro ajustes incorporados.
