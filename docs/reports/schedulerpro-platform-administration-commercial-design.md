# Desenho arquitetural — administração da plataforma e gestão comercial

**Data da revisão:** 21/12/2026, actualização complementar da última auditoria arquitetural.  
**Tipo:** Especificação consolidada para a auditoria final antes da implementação. Não autoriza implementação.  
**Versão de referência:** revisão de 21/12/2026, com 22 secções.  
**HEAD da auditoria de código citada:** `9f125a103d525dafd0523203033cbebd3cf6538d` (`develop`), valor histórico das auditorias de 14/12/2026. Esta revisão não executou Git, por isso o HEAD actual não foi reconfirmado.  
**Código:** nenhum ficheiro de `server/` ou `client/` foi alterado. A leitura anterior reconfirmou o registo, a confirmação de e-mail, `isActive`, `deletedAt`, `companyDeactivationSuspended`, o middleware operacional, o link público, os lembretes, o scheduler de expiração e o envio por Resend.

**Fontes**

- Comportamento actual, confirmado por leitura: [`docs/audits/public-registration-email-confirmation-audit.md`](../audits/public-registration-email-confirmation-audit.md), [`docs/audits/company-registration-owner-access-commercial-audit.md`](../audits/company-registration-owner-access-commercial-audit.md), e os trechos citados nas secções 12 e 17.
- Decisões de produto. As deste texto substituem as regras anteriores incompatíveis. O histórico da secção 21 marca o que foi substituído.

**Como ler cada afirmação**

- **Confirmado no código:** existe no código lido na revisão anterior desta especificação.
- **Decisão comercial aprovada:** requisito de negócio desta revisão.
- **Requisito funcional aprovado:** comportamento obrigatório da especificação.
- **Comportamento futuro:** ainda não está implementado.
- **Recomendação técnica:** não é decisão comercial.
- **Dependência de implementação:** o requisito está fechado; falta construir e testar.
- **Pendência legal:** P7.
- **Dependência técnica:** convenção de horário de verão, a documentar antes da implementação.
- **Ambiguidade técnica ou comercial:** registada na secção 16, sem regra inventada.

---

## 1. Visão geral e princípios

Dois ambientes, sem navegação, cookie nem papel em comum.

A **área da empresa** mantém o produto actual: agenda, papéis OWNER, ADMIN, MANAGER, EMPLOYEE e CLIENT, serviços, clientes, página pública, portal, lembretes de agendamento por e-mail, dashboard e relatórios. O cadastro público evolui. Não se reconstrói a transação que já cria a empresa e o primeiro OWNER.

A **administração da plataforma** é nova. O administrador global não é OWNER, não pertence a um tenant, não possui `companyId` e não integra o enum de papéis operacionais. Não abre agenda, clientes nem dados operacionais. Aprova registos quando a configuração o exige, aprova reentradas, configura preços, regista pagamentos manuais, suspende por decisão própria, remove essa suspensão por acção própria, concede excepção financeira temporária, concede extensão de teste, e decide pedidos operacionais do OWNER.

O acesso efectivo depende da combinação das dimensões da secção 6. Nenhum campo único, incluindo `Company.isActive` e `subscription.status`, representa todas as causas de bloqueio.

O ciclo comercial não elimina a empresa, funcionários, clientes, serviços, agendamentos, pagamentos, assinaturas nem auditoria. Não há eliminação automática por fim de teste, atraso, suspensão ou cancelamento. O `deletedAt` de [`CompanyService.delete`](../../server/src/modules/companies/services/CompanyService.ts) é capacidade técnica actual, fora deste ciclo, e esta especificação não a usa para o resolver. Retenção legal fica em P7.

Não há gateway, webhook, débito recorrente, cobrança automática, pagamento do corte, contratação pelo site, planos anuais nem WhatsApp. WhatsApp pode ser adicional pago no futuro e não entra no preço fundador.

O registo público não se disponibiliza em produção antes da checklist da secção 19.1.

### Tabela inicial aprovada

| País | Código | Moeda | Preço fundador | Preço standard |
|------|--------|-------|----------------|----------------|
| Brasil | BR | BRL | R$ 49,99/mês | R$ 79,99/mês |
| Portugal | PT | EUR | € 49,99/mês | € 79,99/mês |

São a primeira configuração da tabela global. Serviços e componentes leem a linha activa. Não comparam com estes números no código. Sem linha activa, o cadastro desse país não grava nada. Valores de moedas diferentes nunca se somam sem conversão explicitamente definida. Esta fase não define conversão.

### Contratação aprovada

Assinatura mensal, sem fidelização e com pagamento antecipado. Sem permanência mínima e sem penalização de cancelamento. A renovação ocorre quando existe pagamento confirmado para o período. Não se geram mensalidades em dívida de forma indefinida. A falta de pagamento não é cancelamento. O cancelamento pode ser pedido a qualquer momento. Com períodos pagos confirmados, produz efeito no fim do último período efectivamente pago. Sem período pago confirmado, é imediato. Não há plano anual nesta fase.

### O que já existe, o que se reaproveita, o que é novo

**Confirmado no código**

- `POST /auth/register` cria empresa e OWNER na mesma transação de [`AuthService.register`](../../server/src/modules/auth/services/AuthService.ts) e, hoje, emite cookies. O comportamento futuro retira esses cookies.
- Papéis em [`rbac.ts`](../../server/src/constants/rbac.ts). O OWNER executa hoje `PATCH /companies/:id/activate` e `deactivate`. O comportamento futuro substitui esses dois botões por pedido, excepto a primeira activação, que é automática. O cancelamento comercial é outra acção: o OWNER solicita-o sem aprovação discricionária.
- `isActive`, `deletedAt`, `suspendActiveNonOwnerStaffForCompanyDeactivation` e `restoreUsersSuspendedByCompanyDeactivation` em [`UserRepository.ts`](../../server/src/modules/users/repositories/UserRepository.ts).
- `companyDeactivationSuspended` distingue suspensão causada pela empresa de desactivação individual. Ver secção 12. Confirmado no código. Não modela, sozinho, várias causas de bloqueio da empresa ao mesmo tempo. A recuperação selectiva com bloqueios sobrepostos ainda não está implementada.
- `requireOperationalCompany` lê só `company.isActive`. Com a empresa inactiva, [`assertUserMayAuthenticateAgainstCompany`](../../server/src/modules/auth/utils/assert-company-active-for-auth.ts) deixa o OWNER entrar; os outros papéis não.
- Link público em [`PublicBookingEligibility.requireActiveCompany`](../../server/src/modules/public-booking/services/PublicBookingEligibility.ts), lembrete em [`ReminderService`](../../server/src/modules/reminders/services/ReminderService.ts) e expiração em [`AppointmentExpirationService`](../../server/src/modules/appointments/services/AppointmentExpirationService.ts) param ou ignoram a empresa quando `isActive` é falso. O scheduler usa [`findAllActiveNotDeleted`](../../server/src/modules/companies/repositories/CompanyRepository.ts).
- Confirmação de e-mail por JWT, idempotente, prazo efectivo `EMAIL_VERIFICATION_EXPIRES_IN`. A constante de 24 horas em [`token-expiration.ts`](../../server/src/constants/token-expiration.ts) não é usada.
- Fuso IANA da empresa, com omissão `Europe/Lisbon` em [`timezone.ts`](../../server/src/utils/timezone.ts). Luxon já está no servidor e no cliente. O cálculo comercial futuro usa esse fuso. O código actual ainda não calcula teste nem mensalidade.
- Schedulers in-process de expiração de agendamentos e de lembretes.
- Frontend React, Redux, Vite e Bootstrap.

**Reaproveitar**

- A transação empresa + OWNER, o `companyId`, o JWT de verificação, [`VerifyEmailPage.tsx`](../../client/src/pages/VerifyEmailPage.tsx), o bloqueio de login com e-mail por confirmar, o Resend, o fuso IANA já gravado, Luxon, e o par suspende/restaura de funcionários apenas para a desactivação operacional, com a salvaguarda da secção 12.
- `CompanyRepository.findAll`, que apesar do nome só devolve a empresa da sessão.
- O acesso especial actual do OWNER quando a empresa está inactiva: consulta administrativa, sem operações bloqueadas.

**Novo**

- Aprovação de registo, `requireCompanyApproval`, estado `not_required`, primeira activação automática, assinatura criada só quando o teste pode começar, várias assinaturas históricas, pagamentos por período, cinco vagas de fundador, tolerância de três dias de calendário, suspensão financeira, suspensão administrativa, excepção de 7 dias, cancelamento pelo OWNER, reentrada com nova assinatura e nova aprovação, administrador global e auditoria da plataforma.

---

## 2. Arquitectura dos dois ambientes

```mermaid
flowchart LR
  subgraph empresa [Area da empresa]
    Register[Cadastro publico]
    Pending[Email e analise]
    TenantApp[Agenda e operacao]
  end
  subgraph plataforma [Administracao global]
    PlatformLogin[Login do administrador]
    Review[Aprovacao precos e pagamentos]
  end
  Register --> Pending
  Pending -->|"condicoes de inicio do teste e primeira activacao"| TenantApp
  PlatformLogin --> Review
  Review -->|"aprova registo regista pagamento decide pedido"| TenantApp
```

**Confirmado no código:** o sucesso actual de `/register` ainda autentica. [`AuthController.register`](../../server/src/modules/auth/controllers/AuthController.ts) grava cookies, e [`RegisterPage.tsx`](../../client/src/pages/RegisterPage.tsx) chama `setCredentials` e navega para `/`. Não existem rota `/platform/login`, modelo `PlatformAdministrator`, token `PLATFORM_ACCESS` nem middleware `requirePlatformAdmin`.

**Comportamento futuro:** o sucesso de `/register` não autentica e não emite cookies. A página de espera fica fora de [`ProtectedRoute.tsx`](../../client/src/routes/ProtectedRoute.tsx). O administrador entra em `/platform/login`. O token não traz `companyId`. Token de empresa em `/api/platform` recebe 403. Token de plataforma nas rotas de agendamento recebe 401. Não há "entrar como a empresa". Tokens e sessões de plataforma não servem nas APIs dos tenants, nem o contrário.

---

## 3. Cadastro, confirmação, aprovação e início do teste

### 3.1 Cadastro

O fluxo público mantém-se. **Confirmado no código:** na mesma transação nascem empresa e OWNER, com `companyId` e `emailVerified: false`. **Comportamento futuro:** o registo não cria sessão, cookies, assinatura nem vaga de fundador.

**Comportamento futuro:** `isActive` nasce falso. Hoje nasce verdadeiro, por omissão do schema. O link público e os lembretes de agendamento, que já respeitam `isActive`, ficam fechados até a primeira activação da secção 3.7. `isActive` sozinho não autoriza a operação futura: a política da secção 6 também se aplica.

O nome único em minúsculas e o 11000 não traduzido continuam como na auditoria. **Comportamento futuro:** normalizar o nome e mapear 11000 para 409.

País obrigatório: `PT` ou `BR`. Sem linha de preço activa, 400 e nada gravado.

Cada registo guarda a regra de aprovação que vigorava na criação, separada da configuração global actual. Proposta conceptual, por validar na implementação: um booleano `approvalRequired` copiado no momento do registo. Não é o valor vivo de `requireCompanyApproval`. Alterações posteriores da configuração global não modificam retroactivamente registos existentes.

### 3.2 E-mail

O prazo efectivo é só `EMAIL_VERIFICATION_EXPIRES_IN`, já lido por [`JwtProvider`](../../server/src/providers/security/JwtProvider.ts), omissão `1h` em [`env.ts`](../../server/src/config/env.ts). Não se aprova outra duração. A constante de 24 horas não passa a ser fonte.

A confirmação é idempotente, como [`AuthService.verifyEmail`](../../server/src/modules/auth/services/AuthService.ts) já faz quando o e-mail está verificado: não escreve outra vez. **Comportamento futuro:** a primeira confirmação marca o e-mail e avalia se o teste pode começar. Não cria `trialing` se ainda faltar aprovação obrigatória.

Reenvio público, resposta igual exista ou não a conta, novo JWT com o mesmo prazo, limite no estilo de [`auth-rate-limit.middleware.ts`](../../server/src/middlewares/auth-rate-limit.middleware.ts).

**Recomendação técnica:** comparar o `companyId` do token com o do utilizador. Não é decisão comercial.

O administrador global recebe notificação após o registo.

### 3.3 `requireCompanyApproval`

Valor inicial aprovado: `true`. Só um administrador global com permissão a altera. Mudar a configuração não aprova registos pendentes nem altera o `approvalRequired` já copiado em cada registo.

| Valor copiado no registo | Estado inicial de aprovação | Início do teste |
|--------------------------|-----------------------------|-----------------|
| `true` | `pending` | E-mail confirmado e aprovação `approved` |
| `false` | `not_required` | Só e-mail confirmado. O administrador recebe notificação informativa |

`not_required` representa a dispensa de aprovação. Não se usa `approved` para fingir uma decisão administrativa que não ocorreu.

Estados de aprovação, separados de `isActive`, da assinatura, da suspensão financeira, da suspensão administrativa e do cancelamento:

- `pending`
- `approved`
- `rejected`
- `not_required`

A confirmação e a aprovação podem ocorrer em qualquer ordem. A assinatura `trialing` só nasce quando as condições desse registo estão satisfeitas, numa única transação. O início acontece uma única vez, no instante em que a última condição necessária é satisfeita.

Exemplo aprovado: e-mail confirmado em 10/01 às 15h; administrador aprova em 12/01 às 10h; o teste começa em 12/01 às 10h.

Rejeitar impede o teste e o acesso operacional. Reconsiderar uma rejeição é acção autorizada e auditada. Se o e-mail já estiver confirmado, a reconsideração que passa a `approved` pode iniciar o teste na mesma transação.

### 3.4 Cálculo dos 30 dias — P1 aprovado

O teste dura **30 dias de calendário**. Não é 30 períodos fixos de 24 horas.

O fim calcula-se adicionando 30 dias à data e hora locais de início, no fuso IANA da empresa. Os instantes efectivos gravam-se em UTC. O fuso usado no cálculo também se grava. Uma alteração posterior do fuso da empresa não recalcula o teste.

Garantias:

- `trialStartedAt` é imutável.
- `trialEndsAt` calcula-se no início. Uma extensão aprovada antes do primeiro pagamento actualiza `trialEndsAt`. O pagamento antecipado não altera `trialStartedAt` nem `trialEndsAt`.
- Confirmações e aprovações repetidas não reiniciam o teste.
- Operações simultâneas não criam dois testes.
- Falha da transação não deixa assinatura parcial: e-mail e aprovação já gravados mantêm-se, a assinatura não aparece.

Horário local inexistente ou ambíguo por mudança de horário de verão não altera a duração comercial de 30 dias de calendário. A convenção determinística para esses dois casos não é decisão comercial. Fica na secção 16 como dependência técnica. **Recomendação técnica:** usar Luxon, já presente no servidor e no cliente, e documentar uma convenção única, consistente, com instantes UTC válidos, sem recalcular períodos históricos, antes de implementar o cálculo. A escolha exacta dessa convenção não se inventa neste texto. Os testes cobrem `Europe/Lisbon` e os fusos brasileiros suportados.

### 3.5 Extensão do teste — P3 aprovado

Só o administrador global concede extensão.

- Até 15 dias adicionais por autorização.
- Máximo acumulado de 30 dias adicionais.
- Motivo obrigatório, administrador identificado, auditoria e histórico preservado.
- Não se permite extensão depois do primeiro pagamento confirmado.
- Não se reinicia `trialStartedAt`.
- Operações simultâneas não podem ultrapassar o limite acumulado.

Exemplo: teste inicial de 30 dias; primeira extensão de 15; segunda de 15; total máximo de 60 dias.

A extensão soma dias de calendário ao fim vigente, no fuso gravado no início do teste. Se a extensão foi aprovada antes do primeiro pagamento, o primeiro período pago começa no `trialEndsAt` resultante dessa extensão. A dependência técnica de horário de verão da secção 3.4 aplica-se ao novo `trialEndsAt`.

### 3.6 Falha parcial

| Momento | Resultado |
|---------|-----------|
| País sem preço activo | Nada gravado |
| Falha na transação do registo | Abort. Sem empresa, sem OWNER, sem cookie |
| E-mail falha depois do commit | Conta existe, sem sessão, sem teste. Reenvio disponível |
| Falta aprovação obrigatória | E-mail pode ficar verificado. Sem assinatura. `isActive` continua falso |
| Transação de início do teste falha | Sem assinatura e sem primeira activação. Condições já satisfeitas podem repetir o início sem duplicar |
| Segunda confirmação ou segunda aprovação | Não altera `trialStartedAt` nem repete a primeira activação |

### 3.7 Primeira activação operacional

Decisão aprovada. Quando as condições de início do teste estão satisfeitas — e-mail confirmado, e aprovação administrativa concedida quando obrigatória — o sistema, na mesma transação:

1. Cria a assinatura experimental.
2. Regista `trialStartedAt`.
3. Calcula `trialEndsAt`.
4. Torna a empresa operacionalmente activa (`Company.isActive = true`).
5. Permite o acesso conforme a política de autorização efectiva.

Esta primeira activação não exige pedido adicional do OWNER.

Distinção obrigatória:

| Acção | Natureza |
|-------|----------|
| Primeira activação | Consequência automática da elegibilidade para iniciar o teste |
| Reativação operacional | Decisão administrativa sobre um pedido posterior do OWNER, depois de uma desactivação operacional aprovada |

A primeira activação é transacional e idempotente. Não reactiva uma empresa rejeitada, cancelada ou bloqueada por outra causa independente. Não remove suspensão administrativa nem outro bloqueio independente. Preserva `Company.isActive`, sem o usar como única fonte de autorização.

---

## 4. Preços, fundadores e pagamentos

### 4.1 Plano e tabela

Um plano, código `barbearia`, com a lista da secção 1. A tabela tem plano, país, moeda, preço standard, preço fundador, activo, vigência e histórico com autor e justificativa.

Durante o teste, a proposta mostrada é a tabela vigente e pode mudar. Não há preço acordado nem vaga reservada. O ecrã chama-lhe proposta, não acordo.

O preço acordado grava-se no primeiro pagamento elegível, no momento da confirmação. Alterar a tabela não o muda. Uma alteração pontual do acordo, com justificativa, é outra acção e não reescreve pagamentos.

Euro e real não se somam nem se convertem.

### 4.2 Cinco vagas

Cinco vagas na plataforma inteira, Brasil e Portugal juntos. Atribuídas no primeiro pagamento elegível da contratação, na mesma transação, com contador condicional. Cadastro e e-mail não reservam vaga. O preço fundador mantém-se enquanto essa contratação estiver elegível. Cancelamento efectivo perde o benefício. A reentrada não o recupera, mesmo com vagas livres, e usa o standard vigente. WhatsApp futuro não entra no preço fundador. A confirmação repetida do mesmo pagamento não consome outra vaga.

### 4.3 Subscription e Payment

**Subscription** é uma contratação. **Payment** é um recebimento confirmado e o período liquidado. Uma assinatura tem vários pagamentos. Uma mensalidade não cria outra assinatura. Uma nova assinatura só nasce numa contratação nova, depois de cancelamento efectivo (secção 10).

Não há duas assinaturas vigentes incompatíveis para a mesma empresa. Proposta conceptual: no máximo uma assinatura cujo estado não seja `cancelled` efectivo.

Pagamento imutável: `companyId`, `subscriptionId`, valor, moeda, método, data de recebimento, `periodStart`, `periodEnd`, administrador, instante do registo, nota, auditoria, `correctsPaymentId` quando for correcção. Intervalo `[periodStart, periodEnd)`, sem sobreposição na mesma assinatura. Correcção é outro lançamento. Não se apaga o original.

| País | Métodos |
|------|---------|
| Brasil | Pix |
| Portugal | MB WAY ou transferência bancária |

Método fora do país da assinatura: recusado.

### 4.4 Cálculo mensal — P2 aprovado

A assinatura usa meses de calendário. Preserva-se o dia original de referência da cobrança paga. O fuso IANA aplicável à contratação entra no cálculo. Os instantes efectivos gravam-se em UTC. Os períodos usam `[periodStart, periodEnd)` e não se sobrepõem. O cálculo é determinístico e testável.

Quando o mês seguinte não tem o dia original, usa-se o último dia válido desse mês. Nos meses posteriores, tenta-se recuperar o dia original. O mês seguinte não se calcula a partir da data ajustada anterior.

| Início | Próximo vencimento |
|--------|--------------------|
| 10/01 | 10/02 |
| 29/01 | 28/02 em ano não bissexto |
| 30/01 | 28/02 em ano não bissexto |
| 31/01 | 28/02 em ano não bissexto |
| 31/01 | 29/02 em ano bissexto |

Sequência aprovada: `31/01 → 28/02 → 31/03 → 30/04 → 31/05`.

**Recomendação técnica, não decisão comercial:** a hora local do instante de referência acompanha o dia, para o vencimento ser um instante gravável em UTC e não só uma data. A convenção de horário de verão continua a dependência técnica da secção 3.4. Não se substituem dias de calendário por períodos fixos de 24 horas.

### 4.5 Tolerância e regularização — P8 e P9 aprovados

Sem pagamento do período seguinte, a assinatura entra em `past_due` no vencimento. A falta de pagamento não cancela.

O prazo normal de tolerância é de **três dias de calendário** após o vencimento. Não é 72 horas fixas em fusos com mudança de horário de verão. A contagem segue a referência temporal local da assinatura e o instante final converte-se para UTC.

Exemplo aprovado:

- 10/01 às 10h: vencimento.
- 10/01: a assinatura entra em `past_due`.
- Até 13/01 às 10h: tolerância. A empresa continua operacional se não existirem outros bloqueios.
- A partir de 13/01 às 10h: suspensão financeira, se não houver regularização.

A tolerância de três dias e a excepção de até sete dias são mecanismos independentes.

Regularização, opção B:

| Momento do pagamento | Início do novo período | Referência de renovação |
|----------------------|------------------------|-------------------------|
| Antes de terminar o período vigente | No fim do período já pago | Mantém-se |
| No vencimento, ou durante os três dias de tolerância | No vencimento original | Mantém-se |
| Depois da tolerância, com suspensão financeira já aplicada | Na data da regularização | A data da regularização passa a ser a nova referência |

Exemplos aprovados:

- Período actual 10/01 a 10/02. Pagamento em 05/02. Novo período 10/02 a 10/03. Sem sobreposição.
- Período anterior termina em 10/02. Pagamento em 12/02. Novo período 10/02 a 10/03. A empresa permaneceu operacional na tolerância.
- Período anterior termina em 10/02. Tolerância termina em 13/02. A empresa fica suspensa. Pagamento confirmado em 20/02. Novo período 20/02 a 20/03. O cliente recebe um mês completo a partir da regularização.

Dias de tolerância usados sem pagamento não geram cobrança retroactiva automática. O histórico da utilização e da regularização preserva-se.

Não se cobram automaticamente períodos indefinidos em que a empresa esteve suspensa.

Um cancelamento agendado impede a criação de períodos posteriores que ultrapassem `cancelEffectiveAt`.

### 4.6 Primeiro pagamento

O primeiro pagamento confirmado estabelece o preço acordado. A vaga de fundador, quando elegível, atribui-se na mesma transação.

**Primeiro pagamento durante o teste — opção B aprovada.** A primeira mensalidade paga começa apenas após o fim do teste.

Exemplo aprovado:

- Início do teste: 01/01/2027.
- Fim do teste: 31/01/2027.
- Primeiro pagamento confirmado: 20/01/2027.
- Início da primeira mensalidade: 31/01/2027.
- Fim da primeira mensalidade: 28/02/2027.

Regras:

1. O cliente mantém todos os dias gratuitos restantes.
2. O pagamento antecipado não encerra o teste.
3. O primeiro período pago começa em `trialEndsAt`.
4. Não existe sobreposição entre o teste e o período pago.
5. O preço acordado define-se no momento da confirmação do pagamento.
6. A vaga de fundador, quando elegível, atribui-se na mesma transação do pagamento.
7. O período pago regista-se com `periodStart` e `periodEnd`.
8. O cálculo mensal preserva o dia original de referência da contratação paga.
9. A confirmação repetida do pagamento não consome outra vaga nem cria outro período.
10. O pagamento antecipado não reinicia nem prolonga o teste. Não altera `trialStartedAt` nem `trialEndsAt`.

Durante os dias restantes do teste, o cliente continua com acesso experimental. Quando `trialEndsAt` é atingido, o período pago começa, desde que o pagamento esteja confirmado. A transição é idempotente e não depende exclusivamente da execução pontual de um scheduler. A autorização efectiva compara o instante actual com `trialEndsAt`.

Se existir extensão aprovada antes do primeiro pagamento, o primeiro período pago começa no `trialEndsAt` resultante dessa extensão. Depois do primeiro pagamento confirmado, novas extensões não são permitidas.

Depois do teste, aplica-se a lógica da secção 4.5: fim do teste, existência ou não de tolerância, existência ou não de suspensão financeira.

- Pagamento depois do fim do teste e ainda na tolerância: o período começa no fim do teste.
- Pagamento depois da suspensão financeira: o período começa na data da regularização, e essa data passa a ser a referência.

| Caso | Preço e vaga | Período coberto |
|------|----------------|-----------------|
| Primeiro pagamento em teste válido | Fundador se houver vaga; senão standard vigente | Começa em `trialEndsAt`. Sem sobreposição com o teste |
| Primeiro pagamento depois do teste, ainda na tolerância | A mesma regra de vaga, se ainda não foi consumida nesta contratação | Começa no fim do teste |
| Primeiro pagamento depois da suspensão financeira | A mesma regra de vaga, se ainda não foi consumida | Começa na regularização |
| Pagamento de renovação com acordo já gravado | O preço acordado, não a tabela nova | Secção 4.5 |
| Nova contratação após cancelamento efectivo e reentrada aprovada | Standard vigente. Sem vaga. Sem teste automático | Nova assinatura. O primeiro período começa na contratação paga |
| Dois pagamentos simultâneos pela última vaga | Um fica fundador. O outro, standard | Cada um no seu intervalo, sem sobreposição |
| Mesma chave de idempotência | O mesmo lançamento | Não duplica |

### 4.7 O que o pagamento não faz

- Não remove suspensão administrativa.
- Não desfaz desactivação operacional aprovada.
- Não reabre assinatura `cancelled`. Isso é reentrada, secção 10, com assinatura nova e nova aprovação.
- Não aprova registo pendente.
- Não reactiva funcionários individualmente desactivados.
- Não cria pagamento fictício.
- Não apaga auditoria.
- Não encerra o teste nem altera `trialStartedAt` ou `trialEndsAt`.
- Não prolonga um cancelamento agendado nem altera `cancelEffectiveAt`.
- Não altera `User.isActive` dos funcionários.

Regulariza só o bloqueio financeiro do período que o lançamento cobre e pode passar `past_due` a `active` nessa contratação.

Integridade: idempotência, ausência de períodos sobrepostos, ausência de pagamentos duplicados, ausência de duas assinaturas vigentes incompatíveis, ausência de consumo duplicado de vaga de fundador, correcções financeiras auditáveis.

---

## 5. Pedidos operacionais do OWNER

A desactivação operacional não é cancelamento comercial. A interface diz isso. A primeira activação da secção 3.7 não é um pedido do OWNER.

### 5.1 Desactivação

1. O OWNER pede.
2. Confirma e, quando aplicável, justifica.
3. Nasce um pedido `pending`. Outro `pending` do mesmo tipo para a mesma empresa é recusado, com índice único.
4. O administrador global é notificado.
5. Até à decisão, a empresa continua operacional, salvo bloqueio independente.
6. Aprovar põe a disponibilidade operacional em causa e pode aplicar o mecanismo `companyDeactivationSuspended` da secção 12. A assinatura não muda.
7. Rejeitar não altera a disponibilidade operacional.
8. Auditoria e notificação ao OWNER.

Enquanto a assinatura estiver vigente, a renovação da secção 4 continua a aplicar-se, salvo cancelamento agendado. Desactivar a loja não acaba com a contratação, não elimina dados e não interrompe automaticamente as obrigações comerciais.

### 5.2 Reativação operacional

1. O OWNER pede, depois de uma desactivação operacional aprovada.
2. Pedido `pending`, sem duplicar.
3. O administrador notificado aprova ou rejeita.
4. Aprovar remove só esse impedimento operacional.

Não remove suspensão financeira, suspensão administrativa, cancelamento, nem desactivação individual de funcionário. O acesso volta quando todas as dimensões o permitirem.

---

## 6. Dimensões de estado e autorização efectiva

| Dimensão | Representação conceptual | Não é |
|----------|--------------------------|-------|
| Aprovação do registo | `pending`, `approved`, `rejected`, `not_required` | `isActive` |
| Estado comercial | `trialing`, `active`, `past_due`, `cancelled` | Autorização efectiva, por si só |
| Disponibilidade operacional | `Company.isActive` | Pagamento, tolerância ou cancelamento |
| Tolerância | Três dias de calendário após o vencimento, com a assinatura em `past_due` | Suspensão financeira |
| Suspensão financeira | Bloqueio depois da tolerância, se não houver regularização | Cancelamento. Não altera `User.isActive` |
| Excepção financeira | Autorização temporária, até 7 dias, lida por `expiresAt` | Tolerância. Não apaga a dívida |
| Suspensão administrativa | Marca com motivo, autor e data | Atraso. O pagamento não a remove. Não altera `User.isActive` |
| Cancelamento comercial | Pedido, data efectiva e, depois, `cancelled` | Desactivação operacional. Não altera `User.isActive` |
| Estado individual do funcionário | `User.isActive` e, na desactivação operacional, `companyDeactivationSuspended` | Bloqueio comercial da empresa |

Nenhuma destas dimensões se representa isoladamente por `Company.isActive` ou por `subscription.status`.

Cancelamento agendado não é um estado comercial incompatível com os períodos ainda pagos. Enquanto existir período pago confirmado, o estado mantém-se `active` até `cancelEffectiveAt`. Campos conceptuais, ainda inexistentes no código: `cancellationRequestedAt` e `cancelEffectiveAt`. Na data efectiva, o estado passa a `cancelled`.

Durante o teste, mesmo com o primeiro pagamento já confirmado, o estado permanece `trialing` até `trialEndsAt`. O período pago já está registado, mas ainda não começou.

### 6.1 Autorização efectiva

Não se usa apenas `subscription.status`, nem apenas `Company.isActive`, para autorizar ou bloquear o acesso.

A empresa pode continuar operacional em `past_due` durante os três dias de tolerância, se não existirem outros bloqueios. Também pode operar quando uma excepção financeira válida neutraliza o bloqueio financeiro, se os restantes requisitos estiverem satisfeitos. Durante o teste, o acesso experimental mantém-se até `trialEndsAt`, mesmo com pagamento antecipado confirmado.

A autorização efectiva considera, em conjunto:

1. Aprovação do registo (`approved` ou `not_required`).
2. Situação da assinatura.
3. Prazo de tolerância.
4. Suspensão financeira.
5. Excepção financeira válida, lida pelo instante actual e por `expiresAt`.
6. Suspensão administrativa.
7. Desactivação operacional.
8. Cancelamento efectivo.
9. Estado individual do utilizador.

Pode operar quando a aprovação está satisfeita ou dispensada, a assinatura permite uso (`trialing` dentro do prazo, `active` dentro de um período pago confirmado, ou `past_due` ainda na tolerância, ou bloqueio financeiro neutralizado por excepção válida), não há suspensão administrativa, não há desactivação operacional, não há cancelamento efectivo, e o utilizador está elegível.

O acesso termina no primeiro instante em que uma condição impeditiva se tornar efectiva. Essa verificação usa o instante actual, mesmo quando um scheduler está atrasado.

### 6.2 `Company.isActive` e superfícies de autorização

`Company.isActive` representa a disponibilidade operacional existente. Não identifica sozinho todas as causas de bloqueio. Não se propõe substituir o campo de forma indiscriminada.

**Confirmado no código:** hoje o bloqueio operacional, o link público, os lembretes e o scheduler de expiração olham para `isActive`. Uma empresa com `isActive` verdadeiro e bloqueio comercial futuro continuaria a operar se só esse campo fosse consultado.

**Requisito funcional aprovado:** a autorização efectiva avalia-se em:

- endpoints autenticados;
- endpoints públicos;
- página pública da empresa;
- criação e processamento de agendamentos;
- lembretes automáticos;
- schedulers e jobs;
- operações em background;
- middlewares operacionais.

Uma empresa suspensa não continua a executar operações comerciais só porque `isActive` permanece verdadeiro. Suspensão financeira, suspensão administrativa e cancelamento comercial aplicam-se por esta autorização, sem desactivar individualmente os funcionários.

**Recomendação técnica:** uma política centralizada de autorização operacional, integrada de forma incremental aos mecanismos existentes (`authenticate`, `assertUserMayAuthenticateAgainstCompany`, `requireOperationalCompany`, `PublicBookingEligibility`, `ReminderService`, `AppointmentExpirationService`). Não exige substituir de imediato toda a arquitectura.

O OWNER mantém o comportamento especial já existente quando necessário para consultar informação administrativa e comercial. Esse acesso não autoriza operações bloqueadas. Hoje isso corresponde a login e leitura da empresa com `isActive` falso, e a 403 nas rotas com `requireOperationalCompany`. O comportamento futuro conserva essa separação e passa a aplicar a autorização efectiva, não só `isActive`.

O administrador global permanece separado dos tenants.

---

## 7. Suspensão financeira e excepção de 7 dias

`past_due` é a situação comercial quando o período acaba sem pagamento do seguinte. Durante a tolerância de três dias de calendário, `past_due` não bloqueia a operação por si só.

A suspensão financeira é o bloqueio operacional depois dessa tolerância, se não houver regularização. A excepção de 7 dias não define a tolerância. A suspensão financeira não desactiva individualmente os funcionários. O bloqueio aplica-se pela autorização efectiva da empresa.

A excepção é decisão aprovada. O administrador global pode autorizar acesso temporário com pagamento por regularizar.

- Máximo de 7 dias por autorização.
- Motivo, administrador identificado, início, expiração e auditoria obrigatórios.
- A dívida mantém-se. Não há pagamento fictício nem alteração do histórico financeiro.
- Neutraliza só o bloqueio financeiro abrangido.
- Não remove suspensão administrativa, não desfaz desactivação operacional, não reabre assinatura cancelada.
- Pode existir enquanto há cancelamento comercial agendado.
- Não pode ultrapassar a data efectiva do cancelamento.
- Não altera pagamentos nem a data de cancelamento.
- Ao expirar, o bloqueio financeiro volta se a situação continuar irregular. Um atraso do scheduler não pode deixar a excepção a autorizar acesso depois de `expiresAt`. A leitura do acesso compara o instante actual com `expiresAt`, além de qualquer job.
- Nova autorização exige nova justificação e nova auditoria.
- Não contorna cancelamento efectivo.

---

## 8. Suspensão administrativa e reativação autónoma

O administrador pode suspender com motivo obrigatório mesmo em teste válido, pagamento em dia ou assinatura `active`. Dados e histórico financeiro mantêm-se. A suspensão administrativa não desactiva individualmente os funcionários. O bloqueio aplica-se pela autorização efectiva da empresa.

A permissão `PLATFORM_COMPANY_REACTIVATE` remove só essa suspensão, por acção autónoma, com motivo, autor, data, estado anterior, estado posterior e auditoria. O histórico da suspensão não se apaga.

Essa acção não altera pagamentos, não remove suspensão financeira, não remove desactivação operacional, não reabre assinatura cancelada, não contorna a aprovação do registo e não reactiva funcionários desactivados individualmente.

Quatro acções distintas:

| Acção | Remove |
|-------|--------|
| `PLATFORM_COMPANY_REACTIVATE` | Só a suspensão administrativa |
| Pagamento confirmado | Só o bloqueio financeiro do período regularizado |
| Aprovação do pedido de reativação do OWNER | Só a desactivação operacional |
| Reentrada aprovada | Não reabre a assinatura antiga. Cria outra, depois de nova aprovação |

A primeira activação da secção 3.7 não substitui nenhuma destas quatro acções.

---

## 9. Cancelamento comercial

Decisão aprovada. O OWNER pede o cancelamento a qualquer momento, sem aprovação discricionária do administrador. Suspensão financeira, suspensão administrativa ou desactivação operacional não impedem esse pedido. O cancelamento comercial não desactiva individualmente os funcionários.

### 9.1 Com períodos pagos confirmados

O último período pago determina-se pelos pagamentos confirmados e pelos respectivos intervalos `[periodStart, periodEnd)`, sem sobreposição. `cancelEffectiveAt` é o fim do último período efectivamente pago. Não se usa apenas o fim do período actualmente em utilização.

Exemplo aprovado:

- Período actual: 10/01 a 10/02.
- Cliente paga antecipadamente em 05/02.
- Novo período pago: 10/02 a 10/03.
- Cliente solicita cancelamento em 07/02.
- Resultado: `cancelEffectiveAt = 10/03`.

1. O sistema regista a intenção e a data original do pedido.
2. A assinatura fica marcada para cancelar em `cancelEffectiveAt`.
3. Consideram-se todos os períodos pagos confirmados.
4. Não se cortam antecipadamente períodos já pagos.
5. Não se prolonga automaticamente a assinatura depois de um cancelamento agendado.
6. Novas renovações que alterem `cancelEffectiveAt` ficam bloqueadas. Um pagamento posterior não cria período que ultrapasse essa data.
7. O acesso mantém-se até `cancelEffectiveAt`, salvo bloqueio independente.
8. Na data efectiva, o estado passa a `cancelled` e o acesso operacional fecha por cancelamento.
9. O histórico dos pagamentos e a data original do pedido preservam-se.

Se o primeiro pagamento ocorreu durante o teste, existe período pago confirmado a começar em `trialEndsAt`. O cancelamento não é imediato: produz efeito no fim do último período pago.

### 9.2 Sem período pago confirmado

O cancelamento é imediato.

- Durante o teste gratuito, se ainda não existir pagamento confirmado: imediato, porque não existe período pago a preservar.
- Em `past_due`, se não existir período pago vigente nem futuro confirmado: imediato.

### 9.3 Reversão

Qualquer reversão de cancelamento, se vier a ser permitida, exige regra específica, explícita, autorizada e auditada. Esta fase não introduz funcionalidade automática de reversão.

### 9.4 O que o cancelamento não faz

- Não remove dívidas legitimamente registadas.
- Não elimina pagamentos.
- Não elimina dados operacionais.
- Não apaga auditoria.
- Não reactiva a empresa.
- Não remove suspensões históricas.
- Não gera períodos novos depois do cancelamento efectivo.
- Não altera `User.isActive` dos funcionários.

O preço fundador perde-se. A reentrada segue o fluxo da secção 10.

---

## 10. Reentrada

Decisão aprovada (H2 e P10).

Uma empresa que cancelou e pretende regressar passa por nova aprovação administrativa. Não repete o registo público. A aprovação anterior do registo não substitui a aprovação da reentrada.

1. Mantém o mesmo `companyId`.
2. O OWNER solicita a reentrada.
3. O administrador global analisa.
4. O administrador aprova ou rejeita.
5. Se aprovado, nasce uma nova assinatura.
6. A nova contratação usa o preço standard vigente.
7. Não existe novo teste gratuito automático.
8. Os dados preservados continuam associados à empresa.

Funcionários, clientes, serviços e agendamentos elegíveis preservam-se. A assinatura cancelada não reabre. Os pagamentos novos ligam-se à assinatura nova. Os antigos ficam na anterior. No máximo uma assinatura vigente. O histórico das decisões de reentrada preserva-se. O preço fundador não regressa.

Decisões técnicas da Fase 6, sem alterar as regras acima:

- A nova assinatura de reentrada nasce `past_due`, sem datas de teste, com `founder` falso, `founderEligible` falso e `priceKind` standard. A empresa só opera quando o pagamento confirmado e os restantes requisitos de autorização estiverem cumpridos.
- `founderEligible` é o critério persistente de elegibilidade Founder. Uma assinatura cancelada, mesmo sem pagamento confirmado, torna a empresa inelegível. O cancelamento não devolve vaga Founder.
- Pedidos operacionais pendentes da Fase 3 não são aprovados, recusados nem apagados pela reentrada. Também não substituem a aprovação da reentrada e não alteram `isActive`.
- A autorização usa `cancelEffectiveAt` e o instante actual. O scheduler pode persistir `cancelled`, mas o acesso fecha na data mesmo que o scheduler atrase.

---

## 11. Painel global

Bootstrap de interface, sem Tailwind. Valores por moeda, nunca somados.

### 11.1 Dashboard

Total de empresas, registos `pending`, aprovadas, dispensadas (`not_required`), em teste, assinaturas `active`, em atraso, em tolerância, suspensões financeiras, suspensões administrativas, excepções financeiras activas, pedidos operacionais pendentes, reentradas pendentes, cancelamentos agendados, indicadores comerciais por moeda.

### 11.2 Empresas

Consultar, filtrar, ver OWNER, ver e decidir aprovação, reconsiderar rejeição, ver estado operacional e comercial, aplicar e remover suspensão administrativa, ver excepções. Sem agenda nem clientes do tenant.

### 11.3 Solicitações

Registos novos, pedidos de desactivação e de reactivação, pedidos de reentrada, histórico, reconsiderações. A primeira activação não aparece como pedido do OWNER.

### 11.4 Assinaturas

Actuais e históricas, preços acordados, períodos, testes, extensões, cancelamento agendado e efectivo, reentradas, ligação a pagamentos.

### 11.5 Pagamentos

Registo manual, histórico, atrasos, períodos cobertos, correcções, regularizações, associação à assinatura certa.

### 11.6 Administração

Administradores, permissões, `requireCompanyApproval`, auditoria, notificações internas, sessões. Sem CRM, facturação automática nem gateway.

Extensão de teste: só o administrador global, com os limites da secção 3.5.

---

## 12. Funcionários e `companyDeactivationSuspended`

**Confirmado no código**, não é proposta. A recuperação selectiva com bloqueios sobrepostos **não está implementada**.

- [`UserRepository.suspendActiveNonOwnerStaffForCompanyDeactivation`](../../server/src/modules/users/repositories/UserRepository.ts) (linhas 203–223): em quem está `isActive: true`, não é OWNER e não está apagado, grava `isActive: false` e `companyDeactivationSuspended: true`. Quem já está inactivo individualmente não entra.
- [`restoreUsersSuspendedByCompanyDeactivation`](../../server/src/modules/users/repositories/UserRepository.ts) (linhas 229–248): só quem tem a marca a verdadeiro volta a `isActive: true` e a marca a falso.
- [`UserRepository.deactivate`](../../server/src/modules/users/repositories/UserRepository.ts) (linhas 191–196), usado por [`UserService.deactivate`](../../server/src/modules/users/services/UserService.ts): grava só `isActive: false`. Não mexe na marca.
- [`UserRepository.activate`](../../server/src/modules/users/repositories/UserRepository.ts) (linhas 178–183): grava só `isActive: true`. Não mexe na marca.
- [`assertUserIsActiveForAccess`](../../server/src/modules/auth/utils/assert-user-access-active.ts): se `isActive` é verdadeiro, entra. Se é falso e a marca está ligada, o erro é suspensão pela empresa. Se é falso e a marca não está, o erro é desactivação individual.
- [`CompanyService.activate`](../../server/src/modules/companies/services/CompanyService.ts) e [`CompanyService.deactivate`](../../server/src/modules/companies/services/CompanyService.ts) chamam o restauro e a suspensão no ciclo actual de `isActive`.

### 12.1 Bloqueios que não alteram `User.isActive`

Decisão aprovada. Os bloqueios comerciais e administrativos não modificam indiscriminadamente `User.isActive`.

1. Suspensão financeira não desactiva individualmente todos os funcionários.
2. Suspensão administrativa não desactiva individualmente todos os funcionários.
3. Cancelamento comercial não desactiva individualmente todos os funcionários.
4. Esses bloqueios aplicam-se através da autorização efectiva da empresa.
5. Não é necessário alterar `User.isActive` para aplicar uma suspensão financeira.

Exemplo aprovado: cinco funcionários, quatro activos e um desactivado individualmente. A empresa sofre suspensão financeira. Quando o pagamento é regularizado, os quatro recuperam o acesso se não existirem outros bloqueios. O funcionário individualmente desactivado permanece inactivo. Os quatro não precisaram de ser desactivados nem restaurados, porque `User.isActive` não mudou.

### 12.2 Desactivação operacional

A desactivação operacional solicitada pelo OWNER pode continuar a utilizar `companyDeactivationSuspended`, quando compatível. O exemplo de um único ciclo suspende/restaura continua válido para essa desactivação: quatro activos recebem a marca e voltam; o que o OWNER desactivou antes, sem marca, continua inactivo.

**Não está no código** a separação das causas financeira, administrativa, operacional, cancelamento e individual. A alteração mínima evita usar a marca da desactivação operacional para os outros bloqueios.

### 12.3 Requisitos da recuperação

1. Funcionários anteriormente activos podem recuperar acesso quando todos os bloqueios impeditivos da empresa forem removidos.
2. Funcionários individualmente inactivos continuam inactivos.
3. Uma desactivação individual durante a suspensão prevalece.
4. Nenhum restauro ocorre enquanto existir outro bloqueio impeditivo.
5. A remoção de um bloqueio não elimina outros bloqueios independentes.
6. O pagamento não provoca restauro enquanto existir suspensão administrativa.
7. Não se alteram de forma indiscriminada os estados individuais.

**Alteração mínima proposta**, não implementada: preservar `companyDeactivationSuspended` para a desactivação operacional. Não o usar para suspensão financeira, suspensão administrativa ou cancelamento. Se a desactivação individual ocorrer com a marca operacional já verdadeira, gravar `companyDeactivationSuspended: false` para a decisão do OWNER não ser desfeita no restauro. Sem isso, o código actual reporia esse funcionário, porque `deactivate` não limpa a marca e o restauro só olha para a marca.

O restauro da marca operacional só corre quando a desactivação operacional deixa de impedir o acesso e nenhum outro bloqueio da empresa permanece. Não se altera o `isActive` individual de quem não tem a marca.

---

## 13. Administradores globais

**Confirmado no código:** o enum [`Role`](../../server/src/constants/roles.ts) contém só `OWNER`, `ADMIN`, `MANAGER`, `EMPLOYEE` e `CLIENT`. Todo o utilizador autenticado actual tem `companyId`. [`auth.middleware.ts`](../../server/src/middlewares/auth.middleware.ts) autentica a sessão de tenant. Não existem `PlatformAdministrator`, `PLATFORM_ACCESS`, `PLATFORM_REFRESH` nem `requirePlatformAdmin`.

**Comportamento futuro:** o administrador global não entra no enum de papéis nem em [`rbac.ts`](../../server/src/constants/rbac.ts). Modelo `PlatformAdministrator`, sem `companyId`. Tokens `PLATFORM_ACCESS` e `PLATFORM_REFRESH`. Cookies com outro nome. O middleware de tenant recusa o token de plataforma. `requirePlatformAdmin` recusa o token da empresa.

Permissões: `PLATFORM_COMPANY_READ`, `PLATFORM_PAYMENT_RECORD`, `PLATFORM_COMPANY_SUSPEND`, `PLATFORM_COMPANY_REACTIVATE`, `PLATFORM_TRIAL_EXTEND`, `PLATFORM_PRICE_UPDATE`, `PLATFORM_OPERATION_REQUEST_REVIEW`, `PLATFORM_REGISTRATION_REVIEW`, `PLATFORM_REENTRY_REVIEW`, `PLATFORM_FINANCIAL_EXCEPTION`, `PLATFORM_METRICS_READ`, `PLATFORM_SETTINGS`. O cancelamento comercial é o pedido do OWNER, secção 9, e não depende de aprovação discricionária. Não há permissão para o administrador cancelar no lugar do OWNER. `PLATFORM_REENTRY_REVIEW` é o nome conceptual da decisão de reentrada; a implementação pode agrupá-la com a revisão de registo, desde que a reentrada continue a exigir decisão própria.

**Requisito aprovado:** MFA obrigatório nas operações administrativas. **Recomendação técnica, não aprovada como produto:** segundo factor TOTP, não código fixo nem só e-mail. Sem credenciais no código.

**Requisito aprovado:** sessões administrativas revogáveis, bloqueio e desactivação de administrador, limite a tentativas, auditoria das operações críticas, recuperação de acesso sem senha no repositório.

### 13.1 Primeiro administrador — P5

**Requisitos aprovados**

- Procedimento seguro de criação inicial.
- Sem credenciais fixas.
- Sem senhas no código.
- Sem criação pública de administradores.
- MFA obrigatório.
- Auditoria da criação.
- Protecção contra execução indevida ou repetida da criação inicial.
- Recuperação segura de acesso.

**Recomendação técnica, não decisão comercial:** um comando de operação, corrido uma vez no ambiente, lê o e-mail e um segredo de uso único a partir do ambiente ou de um cofre, cria o primeiro `PlatformAdministrator` inactivo até o MFA ficar configurado, grava auditoria e recusa nova execução se já existir administrador. A recuperação posterior passa por outro administrador activo ou por um procedimento de emergência igualmente auditado, sem senha no repositório. O mecanismo concreto continua recomendação. Não se implementa nesta tarefa.

---

## 14. Notificações

A regra anterior que excluía o OWNER das notificações comerciais está substituída. O OWNER recebe as comunicações comerciais relevantes. O administrador global recebe os alertas necessários à gestão da plataforma.

### 14.1 Calendário aprovado

| Evento | Notificação |
|--------|-------------|
| Fim do teste | 7, 3 e 1 dia antes |
| Vencimento mensal | 7, 3 e 1 dia antes |
| Pagamento em atraso | No vencimento |
| Suspensão financeira iminente | 24 horas antes do instante previsto para a suspensão |
| Suspensão financeira aplicada | Imediatamente |
| Excepção financeira concedida | Na autorização |
| Excepção financeira expirada | Na expiração |
| Cancelamento solicitado | Na solicitação |
| Cancelamento efectivo | Na efectivação |

O aviso de suspensão iminente calcula-se a partir do instante efectivo de suspensão, não só da data de vencimento.

Exemplo aprovado:

- 10/01 às 10h: vencimento.
- 12/01 às 10h: aviso de suspensão iminente.
- 13/01 às 10h: suspensão financeira, caso não exista regularização.

O prazo de tolerância continua a ser de três dias de calendário. A excepção administrativa continua limitada a sete dias por autorização. O aviso de 24 horas não define nem substitui esses prazos.

### 14.2 Destinatários

OWNER:

- Fim do teste.
- Vencimentos.
- Atrasos.
- Suspensões.
- Regularizações.
- Cancelamentos.
- Decisões sobre pedidos operacionais.
- Aviso de suspensão financeira iminente, por e-mail.

Administrador global:

- Novos registos.
- Aprovações pendentes.
- Pedidos operacionais.
- Pagamentos em atraso.
- Suspensões.
- Excepções.
- Cancelamentos.
- Aviso de suspensão financeira iminente, no módulo administrativo.
- Eventos administrativos relevantes, incluindo aprovação, rejeição, reconsideração, reentrada, extensão de teste e remoção de suspensão administrativa.

### 14.3 Outros eventos já previstos

Início do teste, pedido de desactivação, pedido de reactivação, pedido de reentrada, rejeição e reconsideração continuam a gerar notificação. O canal interno do painel global mantém-se. O e-mail complementa, pelo Resend já usado. Não se introduz WhatsApp nesta fase.

### 14.4 Requisitos técnicos

- Notificações internas no painel global.
- E-mails através do mecanismo existente.
- Idempotência.
- Reenvio em caso de falha.
- Prevenção de duplicações.
- Auditoria separada das notificações.

Requisitos do aviso de suspensão iminente:

- Evitar notificações duplicadas.
- Não enviar o aviso se a situação já estiver regularizada.
- Respeitar alterações legítimas no vencimento e, por isso, no instante de suspensão.
- Preservar auditoria e histórico de notificações.
- O aviso não provoca suspensão.
- A suspensão depende exclusivamente das regras comerciais e temporais aprovadas.

Cada evento gera no máximo uma notificação lógica por destinatário e por marco do calendário. A auditoria regista a decisão. A notificação regista o aviso. Não são o mesmo registo.

---

## 15. Auditoria

Operações críticas gravam administrador, empresa, assinatura, tipo, data, motivo, estado anterior e posterior, pedido, pagamento, período e identificador de correcção, quando existirem. Inclui aprovação, rejeição, reconsideração, primeira activação, reentrada, extensão de teste, suspensão, excepção, reactivação administrativa, cancelamento e regularização. Nada disto se apaga para "limpar" o estado corrente. O histórico financeiro e administrativo preserva-se. A auditoria é independente das notificações.

---

## 16. Decisões pendentes e ambiguidades

P1–P6 e P8–P12 estão aprovadas. Não se apresentam como recomendações em aberto.

| ID | Estado | Tema |
|----|--------|------|
| P1 | Aprovada | 30 dias de calendário, início na última condição, fuso IANA, UTC, sem recálculo se o fuso mudar |
| P2 | Aprovada | Mês de calendário, dia original preservado, último dia válido quando o mês não tem esse dia |
| P3 | Aprovada | Extensão até 15 dias por autorização, máximo acumulado de 30, sem extensão após o primeiro pagamento |
| P4 | Aprovada | Calendário de avisos; OWNER e administrador global como destinatários |
| P5 | Requisitos aprovados; mecanismo técnico recomendado | Bootstrap do primeiro administrador |
| P6 | Aprovada | Com período pago, efeito no fim do último período pago; sem período pago, imediato |
| P7 | Pendente | Retenção e anonimização em Portugal e no Brasil |
| P8 | Aprovada | Tolerância de três dias de calendário |
| P9 | Aprovada | Regularização: antecipado, tolerância, ou data da regularização após suspensão |
| P10 | Aprovada | Reentrada exige nova aprovação administrativa |
| P11 | Aprovada | `not_required` quando a aprovação foi dispensada no registo |
| P12 | Aprovada | Excepção permitida com cancelamento agendado, sem ultrapassar a data efectiva |

### 16.1 P7 — retenção e anonimização

Continua pendente. Depende de definição legal e operacional. Não se inventam prazos legais. Não se introduz eliminação automática.

A política deverá considerar Portugal e Brasil, RGPD e LGPD, obrigações fiscais e contabilísticas, retenção contratual, direitos dos titulares e anonimização quando aplicável.

### 16.2 Decisões complementares agora fechadas

- Primeiro pagamento durante o teste: o período pago começa em `trialEndsAt`.
- Primeira activação operacional: automática após elegibilidade, sem pedido do OWNER.
- Recuperação selectiva sem alterar indiscriminadamente `User.isActive`.
- Cancelamento considera o último período pago confirmado.
- Aviso de suspensão iminente: 24 horas antes do instante de suspensão.
- Checklist de preparação para produção, secção 19.1.

### 16.3 Dependência técnica preservada

**Horário de verão.** P1 e P8 exigem dias de calendário no fuso local e recusam tratar a duração como 24 horas ou 72 horas fixas. A convenção para hora local inexistente ou ambígua continua dependência técnica, não decisão comercial em aberto. Deve ser documentada antes da implementação, com Luxon, aplicação consistente, instantes UTC válidos, preservação do calendário local, sem recálculo de períodos históricos, e testes para `Europe/Lisbon` e fusos brasileiros suportados. Este texto não escolhe a convenção exacta.

Não restam as ambiguidades anteriores sobre o início do período pago durante o teste nem sobre o instante do aviso de suspensão iminente.

---

## 17. Rastreabilidade

| Ponto | Situação | Onde |
|-------|----------|------|
| H1 | Resolvido na especificação. `PLATFORM_COMPANY_REACTIVATE` só remove suspensão administrativa | Secção 8 |
| H2 | Resolvido na especificação. Várias assinaturas históricas. Reentrada cria outra, mantém `companyId` e exige nova aprovação | Secções 4.3 e 10 |
| H3 | Mecanismo actual reconfirmado para a desactivação operacional e para a desactivação individual prévia. Suspensão financeira, administrativa e cancelamento não alteram `User.isActive`. A recuperação selectiva **não está implementada** | Secção 12 |
| M1 | Resolvido na especificação. Aprovação com `pending`, `approved`, `rejected`, `not_required` e `requireCompanyApproval` | Secção 3 |
| M2 | Resolvido na especificação. Primeiro pagamento durante o teste começa em `trialEndsAt`. Renovação e regularização seguem P2 e P9 | Secções 4.5 e 4.6 |
| M3 | Resolvido na especificação. Pagamento ligado à assinatura, intervalo `[periodStart, periodEnd)`, dia original preservado, regularização da opção B | Secções 4.3, 4.4 e 4.5 |
| M4 | Requisito de MFA, sessões e auditoria documentado. Factor concreto e criação inicial são recomendação técnica | Secção 13 |
| M5 | Critérios de concorrência na secção 18. Não foram executados | Secção 18 |
| C1 | `past_due` durante a tolerância não bloqueia o acesso | Secções 4.5 e 6.1 |
| C2 | `Company.isActive` separado da autorização efectiva, em APIs, páginas públicas e jobs | Secção 6.2 |
| C3 | Recuperação selectiva de funcionários, ainda por implementar | Secção 12 |
| C4 | Notificações comerciais ao OWNER | Secção 14 |
| C5 | Primeiro pagamento durante o teste não consome dias gratuitos | Secção 4.6 |
| C6 | Primeira activação automática, distinta da reactivação pedida pelo OWNER | Secções 3.7 e 5 |
| C7 | Cancelamento no fim do último período pago | Secção 9.1 |
| C8 | Aviso de suspensão 24 horas antes do instante de suspensão | Secção 14.1 |
| C9 | Checklist de produção antes do registo público | Secção 19.1 |

H3 não está tecnicamente implementado.

---

## 18. Casos e critérios de teste

Não foram executados. São critérios futuros. Esta tarefa não cria ficheiros de teste.

**Calendário.** Teste de 30 dias a atravessar mudança de mês. Mudança de horário de verão em `Europe/Lisbon` e nos fusos brasileiros suportados, depois de a convenção técnica estar documentada. Alteração posterior do fuso da empresa, sem recálculo. Renovação nos dias 29, 30 e 31. Fevereiro em ano bissexto e não bissexto. Recuperação do dia original: `31/01 → 28/02 → 31/03`. Instantes UTC válidos. Períodos históricos não recalculados.

**Cadastro e aprovação.** Confirmação repetida. Aprovação repetida. E-mail e aprovação em simultâneo criam uma só assinatura. Início no instante da última condição. Mudar `requireCompanyApproval` não aprova pendentes nem muda a regra já copiada. Registo com aprovação dispensada fica `not_required`. Rejeição e reconsideração. Reenvio. Notificação duplicada não duplica auditoria. Falha de envio permite reenvio. Extensão de 15 dias, tecto acumulado de 30, recusa depois do primeiro pagamento, e duas extensões simultâneas não ultrapassam o tecto.

**Primeira activação.** Aprovação antes da confirmação do e-mail. Confirmação antes da aprovação. Aprovação dispensada. Operações simultâneas. Falha transacional. Empresa rejeitada. Empresa com bloqueio administrativo independente. A primeira activação não exige pedido do OWNER e não remove bloqueios independentes.

**Primeiro pagamento durante o teste.** Pagamento no primeiro dia. Pagamento a meio do teste. Pagamento no último dia. Pagamento após extensão. Confirmação duplicada. Pagamentos simultâneos. Última vaga de fundador. Transição automática do teste para o período pago. Scheduler atrasado. Ausência de sobreposição entre períodos. `trialStartedAt` e `trialEndsAt` inalterados pelo pagamento. Dias gratuitos restantes preservados.

**Pagamentos.** Pagamento antecipado. Pagamento no vencimento. Pagamento durante a tolerância, com período a começar no vencimento original. Pagamento após suspensão financeira, com período a começar na regularização e nova referência. Pagamentos simultâneos. Pagamento duplicado. Correcção financeira. Pagamento com suspensão administrativa, sem a remover e sem alterar `User.isActive`. Primeiro pagamento depois do teste, na tolerância e depois da suspensão. Última vaga de fundador.

**Acesso.** `past_due` dentro da tolerância, com operação permitida se não houver outro bloqueio. `past_due` após a tolerância. Excepção financeira válida. Excepção expirada, mesmo com job atrasado. Excepção com cancelamento agendado, sem ultrapassar `cancelEffectiveAt`. Suspensão administrativa simultânea. Empresa operacionalmente desactivada. Assinatura cancelada. OWNER com acesso limitado à consulta. Endpoints públicos. Jobs e lembretes. Operações em background. `isActive` verdadeiro com bloqueio comercial não autoriza a operação. Autorização efectiva verificada com scheduler atrasado.

**Funcionários.** Suspensão financeira sem alterar `User.isActive`. Suspensão administrativa sem alterar `User.isActive`. Cancelamento sem alterar `User.isActive`. Recuperação selectiva. Desactivação individual anterior. Desactivação individual durante a suspensão. Bloqueios sobrepostos. Restauro simultâneo à remoção de bloqueios. Pagamento com suspensão administrativa ainda activa não altera decisões individuais.

**Cancelamento e reentrada.** Cancelamento durante o teste sem pagamento confirmado, imediato. Cancelamento durante o teste com pagamento já confirmado, no fim do último período pago. Cancelamento sem pagamento futuro. Cancelamento com um período futuro pago. Cancelamento com vários períodos futuros pagos. Tentativa de renovação após cancelamento agendado. Pagamento e cancelamento simultâneos. Preservação de `cancelEffectiveAt` e da data original do pedido. Cancelamento em `past_due` sem período pago, imediato. Cancelamento com suspensão. Reentrada aprovada. Reentrada rejeitada. Nova assinatura. Histórico anterior preservado. Ausência de recuperação do preço fundador. Ausência de novo teste automático.

**Notificações.** Aviso 24 horas antes da suspensão, calculado a partir do instante de suspensão. Regularização antes do aviso. Regularização após o aviso. Notificação duplicada. Falha de envio. Reenvio. Mudança do instante de suspensão. O aviso não suspende a empresa.

**Suspensões.** Financeira e administrativa juntas: o pagamento não apaga a administrativa. `PLATFORM_COMPANY_REACTIVATE` não autoriza a operação se a suspensão financeira ou a desactivação operacional continuam. Pedido de reactivação do OWNER também não.

**Regressão já existente.** Login antes do e-mail continua 403. Token de empresa e token de plataforma não se misturam. O link público e o lembrete actuais, que hoje olham para `isActive`, passam a ter de respeitar a autorização efectiva.

---

## 19. Fases

A ordem de implementação desta secção foi actualizada para reflectir o Plano técnico consolidado de 21/12/2026. O plano técnico é a referência para dependências, ficheiros afectados, riscos e critérios de aceitação de cada fase. A presente especificação continua a ser a fonte de verdade das regras funcionais e comerciais.

O plano técnico consolidado foi aprovado como referência de implementação. Nesta revisão ainda não existe como ficheiro próprio no repositório; a ordem abaixo reproduz essa referência, sem duplicar o plano.

Ordem para um plano futuro. Não é autorização de implementação. As decisões comerciais de P1, P2, P8 e P9 estão definidas. P7 continua a exigir análise específica e não bloqueia o desenho das fases abaixo, desde que nenhuma fase introduza eliminação automática. A convenção de horário de verão documenta-se na Fase 0, antes do cálculo comercial. Os testes e as verificações de segurança acompanham todas as fases, e não apenas a Fase 8.

| Fase | Nome | Objectivo |
|------|------|-----------|
| 0 | Preparação técnica | Fechar as decisões técnicas antes de programar |
| 1 | Fundações técnicas | Criar estruturas mínimas e segurança administrativa |
| 2 | Registo, aprovação e início do teste | Implementar o fluxo de entrada de empresas |
| 3 | Gestão operacional | Pedidos de desactivação e reactivação do OWNER |
| 4 | Gestão comercial | Assinaturas, pagamentos e renovações |
| 5 | Suspensões e autorização efectiva | Bloqueios financeiros e administrativos |
| 6 | Cancelamento e reentrada | Completar o ciclo comercial |
| 7 | Notificações e auditoria | Completar o calendário comercial e a rastreabilidade |
| 8 | Integração, concorrência e regressão | Validar o funcionamento integrado |

Regras da sequência:

1. A Fase 0 é obrigatória antes de iniciar a implementação. Esta revisão não a declara concluída.
2. A Fase 1 cria as fundações mínimas de assinatura, aprovação e autorização, e a segurança administrativa.
3. A Fase 2 depende das fundações administrativas e da autenticação global.
4. A Fase 3 adapta os mecanismos operacionais existentes.
5. A Fase 4 implementa pagamentos e períodos comerciais.
6. A Fase 5 completa as suspensões e a autorização efectiva.
7. A Fase 6 implementa cancelamento e reentrada.
8. A Fase 7 completa as notificações e a auditoria. As notificações críticas de registo e aprovação entram nas fases correspondentes.
9. A Fase 8 executa a validação integrada.

Dependências importantes:

- O novo registo público não pode ser disponibilizado antes de existir administração global funcional, MFA, preços activos e autorização efectiva mínima.
- As empresas existentes são apenas de testes e podem ficar bloqueadas, sem migração comercial automática.
- A ausência de país, aprovação ou assinatura numa empresa antiga deve produzir bloqueio controlado, nunca erro 500.
- A autorização efectiva mínima deve impedir utilização operacional sem teste válido, período pago ou outra condição explicitamente autorizada.
- Os pagamentos não podem ser interpretados isoladamente como autorização operacional.
- Os mecanismos comerciais completos só ficam disponíveis nas fases correspondentes.
- Nenhuma fase pode introduzir um estado intermédio que permita contornar aprovações ou suspensões.

### 19.1 Preparação para produção

Antes de disponibilizar o registo público:

- Primeiro administrador global criado.
- MFA administrativo configurado.
- Tabela de preços activa para Portugal.
- Tabela de preços activa para o Brasil.
- Cinco vagas globais de fundador configuradas.
- `requireCompanyApproval = true`.
- Serviço Resend configurado.
- E-mails de confirmação funcionais.
- Notificações administrativas funcionais.
- Autorização efectiva aplicada às APIs e aos processos operacionais.
- Políticas de segurança e rate limiting configuradas.
- Testes críticos de registo e aprovação executados.
- Envio de palavras-passe em claro eliminado.
- Empresas antigas sem assinatura tratadas de forma controlada.
- Isolamento entre sessões administrativas e sessões dos tenants validado.
- Idempotência das operações comerciais críticas validada.
- Testes de regressão das funcionalidades operacionais existentes concluídos.

O registo público não se disponibiliza em produção antes de essas condições estarem satisfeitas. Esta checklist não autoriza a implementação.

---

## 20. Impacto e riscos

**Confirmado por leitura e reutilizável:** transação de registo, JWT de e-mail e o seu prazo, idempotência de `verifyEmail`, `isActive`, fuso IANA, Luxon, suspende/restaura com `companyDeactivationSuspended` para a desactivação operacional, middleware operacional, acesso especial do OWNER à consulta, link público, Resend, schedulers in-process, papéis de tenant.

**Proposta, ainda inexistente no código:** `requireCompanyApproval` e a cópia por registo, estados de aprovação incluindo `not_required`, primeira activação automática, `Subscription`, `Payment`, tabela de preços, administrador global, tolerância, excepção financeira, cancelamento agendado, várias assinaturas por empresa, política centralizada de autorização efectiva.

**Fluxos actuais que mudam:** o 201 do registo deixa de gravar cookies. A primeira confirmação de e-mail deixa de ser, sozinha, o início do teste quando a aprovação é obrigatória. A elegibilidade do teste activa a empresa sem pedido do OWNER. `activate` e `deactivate` da empresa deixam de ser a acção directa do OWNER. O cancelamento é pedido do OWNER e respeita o último período pago. O pagamento não levanta suspensão administrativa e, durante o teste, não encerra os dias gratuitos. `past_due` deixa de poder ser lido como bloqueio imediato. Jobs e páginas públicas deixam de poder confiar só em `isActive`. Suspensão financeira, administrativa e cancelamento deixam de poder ser modelados como desactivação individual de todos os funcionários.

**Riscos:** usar a mesma marca de funcionário para vários bloqueios da empresa. Tratar reentrada como update da assinatura cancelada. Copiar o valor vivo de `requireCompanyApproval` em vez do valor do registo. Deixar a excepção válida só porque o job atrasou. Gravar preços no frontend. Autorizar operação só com `subscription.status` ou só com `isActive`. Encerrar o teste no primeiro pagamento. Cancelar no fim do período actual quando já existe período futuro pago. Calcular o aviso de suspensão só pela data de vencimento. Disponibilizar o registo público antes da checklist da secção 19.1.

---

## 21. Histórico

Regras substituídas, que não são o comportamento desta especificação. Cada linha indica a regra obsoleta e a regra que a substituiu.

- Teste iniciado só pela confirmação do e-mail, mesmo quando a aprovação é obrigatória. Substituída pelo início na última condição aplicável, secção 3.
- Pagamento que remove suspensão administrativa e religa a empresa. Substituída pela secção 8: o pagamento só regulariza o bloqueio financeiro.
- Cancelamento comercial só com aprovação discricionária do administrador, ou que fecha o acesso de imediato havendo período pago. Substituída pelas secções 9.1 e 9.2.
- Cancelamento no fim apenas do período actualmente em utilização, mesmo com período futuro já pago. Substituída pela secção 9.1: `cancelEffectiveAt` é o fim do último período pago.
- Cancelamento imediato durante o teste mesmo depois de um pagamento confirmado. Substituída pela secção 9.1: se existe período pago confirmado, o efeito é no fim do último período pago.
- Primeiro pagamento durante o teste com início do período pago indefinido. Substituída pela opção B, secção 4.6: o período começa em `trialEndsAt`.
- Primeira activação tratada como ambígua face a `isActive` falso no registo e aos pedidos do OWNER. Substituída pela secção 3.7: activação automática após elegibilidade.
- Suspensão financeira, administrativa ou cancelamento a desactivar individualmente os funcionários. Substituída pela secção 12.1: esses bloqueios usam a autorização efectiva.
- Aviso de suspensão iminente sem instante definido. Substituído pela secção 14.1: 24 horas antes do instante de suspensão.
- Reentrada que reabre a mesma assinatura ou devolve o preço fundador. Substituída pela secção 10.
- Reentrada sem nova aprovação administrativa. Substituída por P10, secção 10.
- Nova assinatura a cada mensalidade. Substituída pela secção 4.3.
- 30 períodos de 24 horas, ou mês pago como 30 vezes 24 horas. Substituída por P1 e P2.
- Indefinição do limite dos 30 dias no fuso da empresa. Substituída por P1, secção 3.4.
- Indefinição dos dias 29, 30 e 31. Substituída por P2, secção 4.4.
- Indefinição do prazo de tolerância, ou tolerância tratada como zero ou como os 7 dias da excepção. Substituída por P8: três dias de calendário, independentes da excepção.
- Interpretação de que `past_due` bloqueia imediatamente o acesso. Substituída pelas secções 4.5 e 6.1: durante a tolerância a empresa pode continuar operacional.
- Ausência de regra para pagamentos após suspensão, e regularização tratada como indefinida. Substituída por P9, secção 4.5.
- Indefinição do cancelamento sem período pago. Substituída por P6, secção 9.2.
- Indefinição da aprovação na reentrada. Substituída por P10, secção 10.
- Dispensa de aprovação tratada como pendência, ou `approved` usado para fingir decisão. Substituída por P11: `not_required`.
- Excepção financeira indefinida perante cancelamento agendado. Substituída por P12, secção 7.
- Extensão de teste sem limites. Substituída por P3, secção 3.5.
- Ausência de notificações comerciais ao OWNER. A revisão de 15/12/2026 destinava esses avisos só ao administrador global. Substituída por P4, secção 14.
- Pix como método de Portugal. Substituída por MB WAY ou transferência.
- Preços por aprovar, ou tabela R$ 49,00 / R$ 79,00 sem cêntimos. Substituída pela tabela da secção 1.
- `Company.isActive` como representação única da situação da empresa. Substituída pela autorização efectiva da secção 6.
- Passagem de consistência de 21/12/2026: a excepção financeira passa a dimensão própria; o login actual do registo e a ausência de autenticação de plataforma ficam marcados como código actual.

Mantêm-se, entre outras: tabela R$ 49,99 / R$ 79,99 e € 49,99 / € 79,99, cinco vagas globais, 30 dias de calendário, `EMAIL_VERIFICATION_EXPIRES_IN` como única duração do link, Pix no Brasil, MB WAY ou transferência em Portugal, pagamento manual, preço acordado estável face à tabela, administrador global fora dos papéis de tenant, pagamento que não remove suspensão administrativa, tolerância de três dias e excepção de até sete dias.

- Revisão de alinhamento do planeamento técnico: a sequência anterior de implementação foi substituída pelas Fases 0 a 8 do Plano técnico consolidado de 21/12/2026. Não foram alteradas regras comerciais ou funcionais.

---

## 22. Conclusão

O modelo comercial está aprovado nas matérias P1–P6 e P8–P12, e nas decisões complementares desta actualização: primeiro pagamento durante o teste, primeira activação, recuperação selectiva, último período pago no cancelamento, aviso de 24 horas e checklist de produção.

A especificação funcional e comercial permanece aprovada. O Plano técnico consolidado de 21/12/2026 está aprovado como referência de implementação. A Fase 0 ainda precisa de ser concluída. A implementação continua não autorizada.

P7 continua pendente e não autoriza eliminação automática. Não bloqueia a auditoria do restante desenho.

A convenção técnica de horário de verão continua por definir e deve ser documentada na Fase 0, antes do cálculo comercial. Não é decisão comercial em aberto.

A criação inicial do primeiro administrador e o contrato de `CompanyAccessPolicy` precisam de detalhamento técnico na Fase 0.

H3 continua por implementar. Não se afirma que todos os fluxos estão prontos para implementação sem ressalvas.

### Decisões incorporadas

- Primeiro pagamento durante o teste: opção B, período pago a começar em `trialEndsAt`.
- Primeira activação operacional automática após elegibilidade.
- Bloqueios comerciais e administrativos sem alteração indiscriminada de `User.isActive`.
- Cancelamento no fim do último período pago confirmado.
- Aviso de suspensão iminente 24 horas antes do instante de suspensão.
- Checklist de preparação para produção.

### Dependências técnicas

- Convenção determinística de horário de verão, com Luxon, a documentar na Fase 0, antes da implementação.
- Mecanismo concreto de criação inicial do primeiro administrador, ainda recomendação, a detalhar na Fase 0.
- Contrato de `CompanyAccessPolicy`, a detalhar na Fase 0.
- Implementação e testes de H3, autorização efectiva, transições idempotentes e aviso de 24 horas.

### Pendências não resolvidas

- P7, retenção e anonimização.

Nenhum código, configuração, schema, dado, migração, dependência, teste ou operação Git foi alterado nesta tarefa.
