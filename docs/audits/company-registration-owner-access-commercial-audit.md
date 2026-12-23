# Auditoria técnica — cadastro de empresas, OWNER e controle de acesso

**Data:** 14/12/2026  
**Tipo:** Somente leitura. Nenhum ficheiro de implementação (`server/`, `client/`) foi alterado nesta auditoria.  
**Branch lida:** `develop` (HEAD da sessão `9f125a1` — lista de agendamentos em cartões densos).  
**Objetivo:** Descrever o comportamento real do cadastro público, da criação do OWNER, de `companyId`, de `isActive` e dos middlewares de acesso, e avaliar o que falta para um modelo comercial com teste de 30 dias, Pix manual e administração global.

**Veredicto:** O cadastro público já cria a empresa e o primeiro OWNER na mesma transação. `isActive` é o interruptor operacional da própria barbearia, e o OWNER pode desligá-lo e voltar a ligá-lo. Não existe estado comercial, período de teste, pagamento nem administrador da plataforma. Reutilizar `isActive = false` como “não pagou” é reversível por quem devia ficar suspenso.

Esta auditoria não implementa nada e não fecha o desenho da solução.

---

## 1. Resumo executivo

Qualquer pessoa abre `/register`, envia nome, e-mail, senha e nome da barbearia, e `POST /auth/register` cria a empresa e o usuário OWNER. O e-mail é único em toda a plataforma. O nome da empresa também, depois de gravado em minúsculas. A empresa nasce com `isActive: true`. Não há plano, preço, vencimento nem pagamento.

`isActive` responde a uma pergunta operacional: a barbearia está a funcionar? Com `false`, o link público deixa de aceitar marcações, os lembretes por e-mail param, e as rotas de agenda, clientes, serviços e equipa respondem 403. O OWNER continua a entrar, a ver a empresa e a reativá-la. Os outros papéis perdem o login.

Isto serve para a barbearia se suspender a si própria. Não serve para um administrador da plataforma cortar o acesso por falta de Pix: o OWNER tem `COMPANY_ACTIVATE` e a rota de reativação não exige empresa ativa.

Não há papel fora de uma empresa. `companyId` é obrigatório no usuário. Uma administração global precisa de um acesso que não seja um OWNER de tenant.

Classificação usada abaixo: **Crítico**, **Alto**, **Médio**, **Baixo**, **Informativo**. Problema confirmado no código e lacuna de produto estão distinguidos.

---

## 2. Arquitetura atual do cadastro público

O cadastro está aberto. O login aponta para `/register` em [`client/src/pages/LoginPage.tsx`](../../client/src/pages/LoginPage.tsx). [`client/src/routes/AppRoutes.tsx`](../../client/src/routes/AppRoutes.tsx) mostra essa página a quem não tem sessão.

A rota é `POST /auth/register`, em [`server/src/modules/auth/routes/AuthRoutes.ts`](../../server/src/modules/auth/routes/AuthRoutes.ts) (linhas 40–46): limite de 10 pedidos por janela (`authRegisterRateLimit` em [`server/src/middlewares/auth-rate-limit.middleware.ts`](../../server/src/middlewares/auth-rate-limit.middleware.ts), linhas 43–46), validator, controller. Não há autenticação.

O validator pede nome (3–120), e-mail, senha (mínimo 8), confirmação, `company.name` (3–120) e `company.timezone` opcional, IANA. Não pede telefone, documento, plano nem aceite de preço. Ficheiro: [`server/src/modules/auth/validators/register.validator.ts`](../../server/src/modules/auth/validators/register.validator.ts).

Proteções que existem:

- E-mail já usado devolve 409 (`AuthService.validateEmail`).
- Nome de empresa já encontrado por `findByName` devolve 409 (`AuthService.validateCompany`).
- Senhas diferentes devolvem 400.
- Timezone inválido devolve 400.

O índice único de e-mail está em [`server/src/modules/users/models/User.model.ts`](../../server/src/modules/users/models/User.model.ts) (linha 127, `unique: true`, `lowercase: true`). O de nome está em [`server/src/modules/companies/models/Company.model.ts`](../../server/src/modules/companies/models/Company.model.ts) (linhas 45–51, `unique: true`, `lowercase: true`).

O pré-check do nome em `AuthService.validateCompany` (linhas 468–476) procura o texto tal como veio, sem passar a minúsculas. "Barbearia X" não encontra "barbearia x". A gravação é que baixa as maiúsculas e esbarra no índice. Esse erro 11000 não é traduzido no registo. O único tratamento de 11000 visto no servidor está no convite de cliente. Dois cadastros simultâneos do mesmo nome passam os dois no pré-check; um fica com erro de base de dados. **Médio, confirmado.**

Não há convite, lista de espera nem flag a desligar o registo. **Informativo.**

---

## 3. Fluxo completo de criação da empresa e do OWNER

1. [`AuthController.register`](../../server/src/modules/auth/controllers/AuthController.ts) (linhas 35–45) chama `AuthService.register` e, no sucesso, grava os cookies de access e refresh.
2. O serviço valida timezone, senhas, e-mail e nome ([`AuthService.ts`](../../server/src/modules/auth/services/AuthService.ts), linhas 95–109).
3. Abre uma transação Mongo (linhas 111–121). Se a transação ainda não tiver sido confirmada, o `catch` faz `abortTransaction`.
4. `createCompany` (linhas 483–493) grava nome e timezone. `isActive` fica no default `true` do schema ([`Company.model.ts`](../../server/src/modules/companies/models/Company.model.ts), linhas 74–77). Não há `trialEndsAt` nem plano.
5. `createOwner` (linhas 496–513) grava o usuário com `companyId: company._id`, `role: Role.OWNER` e `mustChangePassword: false`. `emailVerified` fica no default `false` ([`User.model.ts`](../../server/src/modules/users/models/User.model.ts), linhas 209–212). `isActive` do usuário fica `true`.
6. A transação é confirmada. O e-mail de boas-vindas sai depois, fora da transação (linhas 124–126 e 624–662), com link de verificação. Se o Resend falhar, o erro é só registado. A empresa e o OWNER ficam criados. Com o remetente padrão `onboarding@resend.dev` ([`server/src/config/env.ts`](../../server/src/config/env.ts)), esse e-mail só chega à conta da Resend.
7. `authenticateWithSession` (linhas 162–181) abre uma sessão, emite JWT com `userId`, `companyId`, `role` e `sessionId` (linhas 194–209), e devolve o usuário. Este passo não verifica `emailVerified`.
8. O frontend ([`RegisterPage.tsx`](../../client/src/pages/RegisterPage.tsx), linhas 117–134) guarda a sessão e navega para `/`.

O pedido seguinte autenticado passa por `AuthMiddleware.authenticate`, que recusa e-mail não verificado com 403 ([`auth.middleware.ts`](../../server/src/middlewares/auth.middleware.ts), linhas 82–89). O cookie existe, mas a agenda e o `GET /companies` ficam fechados até `GET /auth/verify-email`. **Alto para o cadastro self-serve, confirmado:** o OWNER não usa o produto no mesmo passo em que se cadastra, e se o e-mail não sair ele fica com conta sem forma de a confirmar.

O OWNER do cadastro não é o único OWNER possível. `canAssignRole` usa hierarquia maior ou igual ([`server/src/constants/roles.ts`](../../server/src/constants/roles.ts), linhas 48–50). Um OWNER pode criar outro OWNER em `UserService.create` ([`UserService.ts`](../../server/src/modules/users/services/UserService.ts), linhas 66 e 253–259). `canManageUser` usa hierarquia estritamente maior (linhas 57–61), por isso ninguém altera nem apaga um OWNER depois. Contas `CLIENT` não nascem em `/users`; nascem pelo convite de cliente. **Médio, confirmado.**

Não há regra de "um OWNER por empresa" para além do que o cadastro faz na prática.

O `companyId` do JWT é o da base no momento da emissão. Em cada pedido autenticado o middleware relê o usuário e volta a preencher `req.user.companyId` e `req.user.role` a partir do documento, não do papel congelado no token ([`auth.middleware.ts`](../../server/src/middlewares/auth.middleware.ts), linhas 103–114).

---

## 4. Mapa do controle de acesso e middlewares

| Peça | Onde | Quando corre | O que lê | Empresa inativa |
|------|------|----------------|----------|-----------------|
| `authenticate` | [`auth.middleware.ts`](../../server/src/middlewares/auth.middleware.ts) | Toda rota autenticada | Cookie `accessToken`, sessão, usuário na base, empresa | Não-OWNER: 403 `COMPANY_INACTIVE_ACCESS`. OWNER: passa |
| `assertUserMayAuthenticateAgainstCompany` | [`assert-company-active-for-auth.ts`](../../server/src/modules/auth/utils/assert-company-active-for-auth.ts) | Login, refresh e `authenticate` | `company.isActive` e `user.role` | A mesma regra. Empresa inexistente ou apagada: 404 |
| `requireOperationalCompany` | [`require-operational-company.middleware.ts`](../../server/src/middlewares/require-operational-company.middleware.ts) | Módulos operacionais | Empresa na base | Qualquer papel, incluindo OWNER: 403 `COMPANY_INACTIVE_OPERATION` |
| `requirePasswordChangeCompleted` | [`require-password-change.middleware.ts`](../../server/src/middlewares/require-password-change.middleware.ts) | Quase todas as rotas autenticadas, excepto mudar a própria senha | `mustChangePassword` | Não olha para a empresa |
| `hasPermission` | [`permission.middleware.ts`](../../server/src/middlewares/permission.middleware.ts) | Rotas com permissão | `RolePermissions[req.user.role]` | Não olha para a empresa |
| `authorize` | [`role.middleware.ts`](../../server/src/middlewares/role.middleware.ts) | Dashboard, relatórios, notificações, alguns clientes e agendamentos | Papel já vindo da base | Não olha para a empresa |

`assertUserIsActiveForAccess` corre dentro de `authenticate` e de `validateUserStatus` no login. Conta de usuário inativa não autentica, independentemente da empresa. Conta `CLIENT` sem `clientId` é recusada (fail closed).

### Rotas autenticadas sem `requireOperationalCompany`

Em [`CompanyRoutes.ts`](../../server/src/modules/companies/routes/CompanyRoutes.ts):

- `GET /` e `GET /:id` — leitura da própria empresa.
- `PATCH /:id/activate` — reativação. Não exige empresa ativa.
- `DELETE /:id` — exclusão lógica. O OWNER de uma empresa inativa ainda pode apagá-la.

Em autenticação e utilizadores:

- `GET /auth/me` e `POST /auth/logout`.
- `PATCH /users/me/password` ([`UserRoutes.ts`](../../server/src/modules/users/routes/UserRoutes.ts), linhas 139–145) — só `authenticate`.

Agenda, clientes, serviços, disponibilidade, utilizadores, dashboard, relatórios, notificações, actualização da empresa e logo passam pelo middleware operacional.

### Rotas públicas

- Marcação pública: `PublicBookingEligibility.requireActiveCompany` ([`PublicBookingEligibility.ts`](../../server/src/modules/public-booking/services/PublicBookingEligibility.ts), linhas 83–100). Empresa apagada (`deletedAt` filtrado em `findById`): 404. Empresa inativa: 400 `COMPANY_INACTIVE`. O mesmo critério entra na criação e na alteração pública de agendamento ([`AppointmentService.ts`](../../server/src/modules/appointments/services/AppointmentService.ts)).
- `POST /auth/forgot-password` e `POST /auth/reset-password` não consultam `isActive` da empresa. Redefinir a senha não devolve o acesso a quem o login já bloqueia.
- `GET /auth/verify-email` também não olha para a empresa.

### Jobs

`CompanyRepository.findAllActiveNotDeleted` (linhas 82–86) lista empresas com `deletedAt: null` e `isActive: true`. A expiração de agendamentos usa essa lista. O lembrete por e-mail sai só se `company.isActive === true` ([`ReminderService.ts`](../../server/src/modules/reminders/services/ReminderService.ts), linhas 185–190).

---

## 5. Funcionamento real do `isActive`

Há três booleanos diferentes com o mesmo nome. O da empresa é o interruptor da barbearia. O do usuário é a conta. O do serviço ou do cliente é o cadastro daquele registo. O ecrã da empresa só conhece o primeiro.

Desativar pela aplicação chama `CompanyService.deactivate` ([`CompanyService.ts`](../../server/src/modules/companies/services/CompanyService.ts), linhas 385–426):

- Confirma que o `:id` é o `companyId` da sessão (`ensureTenant`).
- Põe `company.isActive = false`.
- Na mesma transação, marca os usuários que não são OWNER com `isActive: false` e `companyDeactivationSuspended: true` ([`UserRepository.ts`](../../server/src/modules/users/repositories/UserRepository.ts), linhas 203–220).
- O OWNER fica ativo.

Reativar faz o inverso e restaura só quem foi suspenso por essa desativação (`CompanyService.activate`, linhas 346–377). Quem já estava inativo por outro motivo não volta.

Apagar a empresa grava `deletedAt` e força `isActive: false` (`CompanyRepository.softDelete`, linhas 189–197). `findById` ignora documentos com `deletedAt` preenchido, por isso uma empresa apagada aparece como inexistente (404), não como inativa. A exclusão recusa-se enquanto houver agendamentos abertos.

O OWNER vê o estado em [`CompanyPage.tsx`](../../client/src/pages/company/CompanyPage.tsx) (linhas 314–369): badge "Inativa", nota de que o link público não aceita marcações, e o botão de reativar se tiver `COMPANY_ACTIVATE`. As outras páginas usam `company.isActive` para não disparar operações. As mensagens estão em [`client/src/api/errors.ts`](../../client/src/api/errors.ts) (linhas 79–94):

- Operação recusada: pede para reativar a empresa.
- Acesso recusado: "Contacte o OWNER da empresa para reativar a conta."

Não há texto de pagamento, teste ou vencimento.

Permissões do OWNER, em [`server/src/constants/rbac.ts`](../../server/src/constants/rbac.ts) (linhas 17–48): utilizadores, empresa (ler, editar, apagar, ativar, desativar), clientes, serviços, agendamentos e disponibilidade. ADMIN edita a empresa, mas não ativa, desativa nem apaga. Não há permissão de plano, pagamento ou lista global de empresas.

`CompanyRepository.findAll` (linhas 66–72) filtra `_id: companyId`. Apesar do nome, devolve só a empresa da sessão. Não é uma consola da plataforma.

---

## 6. Comportamento de sessões após suspensão

Desativar a empresa não revoga sessões. `SessionService.revoke` só aparece no logout ([`AuthService.ts`](../../server/src/modules/auth/services/AuthService.ts), linha 277; [`SessionService.ts`](../../server/src/modules/auth/services/SessionService.ts)).

O bloqueio acontece no pedido seguinte, porque `authenticate` relê o usuário e a empresa:

- **OWNER.** A sessão continua válida. Login e refresh também passam (`assert-company-active-for-auth.ts`, linhas 20–22: empresa ativa ou papel OWNER). Ele abre a ficha da empresa, muda a senha, reativa ou apaga. Agenda, clientes e o resto respondem 403 `COMPANY_INACTIVE_OPERATION`.
- **ADMIN, MANAGER, EMPLOYEE e CLIENT.** Se a desativação passou por `CompanyService.deactivate`, a conta do usuário também fica inativa e o acesso falha em `assertUserIsActiveForAccess`, antes da regra da empresa. Se alguém pusesse só `company.isActive = false` na base, sem esse serviço, o usuário continuaria ativo, mas `assertUserMayAuthenticateAgainstCompany` recusaria o login na mesma. O cookie antigo falha no pedido seguinte. Não fica válido até o JWT expirar, porque `isActive` não viaja no token.

O frontend não tem uma página "empresa suspensa por falta de pagamento". [`ProtectedRoute.tsx`](../../client/src/routes/ProtectedRoute.tsx) só olha para sessão e `mustChangePassword`. O OWNER suspenso continua dentro da aplicação, na área que ainda responde.

---

## 7. Arquitetura de isolamento multiempresa

Cada usuário tem `companyId` obrigatório ([`User.model.ts`](../../server/src/modules/users/models/User.model.ts), linhas 171–175). Os serviços de empresa comparam o `:id` da URL com o `companyId` da sessão (`CompanyService.ensureTenant`). Os repositórios de agenda, clientes e serviços recebem esse `companyId` a partir de `req.user`, não de um campo livre do cliente.

Um OWNER não lê nem altera outra empresa por estas rotas: o id tem de ser o da própria sessão, e o papel usado na autorização é o gravado na base.

O único varrimento de todas as empresas encontrado é `findAllActiveNotDeleted`, usado pelo scheduler de expiração, não por um ecrã.

Consultas globais futuras não podem reutilizar `findAll` nem o papel OWNER. Precisam de um caminho que não receba o `companyId` do token como filtro. As rotas de tenant continuam a ignorar qualquer id de outra empresa.

---

## 8. Estrutura atual do frontend

- Cadastro: [`RegisterPage.tsx`](../../client/src/pages/RegisterPage.tsx). Campos: nome, e-mail, senha, confirmação, nome da empresa, timezone. No sucesso grava a sessão Redux e vai para `/`.
- Sessão: cookies httpOnly mais o estado Redux. `ProtectedRoute` exige `isAuthenticated`. Se `mustChangePassword`, manda para `/change-password`. Não consulta `isActive` nem situação comercial.
- Empresa depois do login: [`CompanyPage.tsx`](../../client/src/pages/company/CompanyPage.tsx) mostra Ativa ou Inativa e os botões de desativar, reativar e zona de exclusão quando a empresa está ativa.
- Páginas operacionais (agenda, clientes, serviços, funcionários, disponibilidade, dashboard) leem `company.isActive` para não chamar operações que o backend recusaria e para mostrar a mensagem de [`errors.ts`](../../client/src/api/errors.ts).

Não existem ecrãs de teste, plano, preço, vencimento, Pix ou pagamento. **Lacuna confirmada.** O frontend não distingue empresa em teste, empresa pagante e empresa suspensa por pagamento. Só distingue o booleano operacional.

---

## 9. Lacunas identificadas para o modelo comercial

O que falta é lacuna de produto, salvo onde o comportamento actual impede o modelo.

| Achado | Classe | Tipo |
|--------|--------|------|
| O OWNER reativa a própria empresa. `PATCH /companies/:id/activate` não exige empresa ativa e exige `COMPANY_ACTIVATE`, que o OWNER tem. Usar `isActive = false` como "não pagou" é reversível por quem devia estar suspenso. | Alto | Bloqueio confirmado do modelo |
| Não há data de início, fim de teste, situação comercial, plano, preço, próximo vencimento, pagamento nem histórico. Nada disso está em `ICompany`. | Alto | Lacuna confirmada |
| Não há administrador global. Todo usuário pertence a uma empresa (`companyId` obrigatório). Os papéis são OWNER, ADMIN, MANAGER, EMPLOYEE e CLIENT, todos dentro do tenant. | Alto | Lacuna confirmada |
| O registo não inicia 30 dias de teste. A empresa nasce ativa, sem prazo. | Alto | Lacuna confirmada |
| O e-mail de verificação é obrigatório para qualquer rota autenticada, e a falha de envio não desfaz o cadastro. | Médio | Confirmado |
| O OWNER de empresa inativa ainda pode apagá-la (`DELETE` sem middleware operacional). | Médio | Confirmado |
| Pode existir mais do que um OWNER por empresa, e o segundo não pode ser despromovido. | Médio | Confirmado |
| O pré-check do nome não normaliza maiúsculas; a colisão real fica no índice único, sem tradução de 11000 no registo. | Baixo | Confirmado |
| Não há registo de auditoria de quem ativou ou desativou a empresa. | Informativo | Lacuna |
| O frontend não distingue teste, pagante e suspensa por pagamento. | Informativo | Lacuna |

`isActive` deve continuar a significar "a barbearia está operacional". A suspensão por falta de pagamento é outra decisão. Se as duas forem o mesmo campo, o botão que a barbearia usa para reabrir a loja também anula o corte comercial.

Três responsabilidades que não devem partilhar o mesmo campo:

1. **Estado operacional** — o `isActive` e o `deletedAt` que já existem. Pertencem ao Company Management da própria barbearia.
2. **Estado comercial** — teste, em dia, suspenso por pagamento, com início, fim e vencimento. Pertence à administração da plataforma.
3. **Histórico de pagamentos** — cada Pix confirmado à mão, com valor e data, sem apagar os anteriores.

Quem está em teste ou com pagamento em dia continua com `isActive: true`. Quem não pagou depois do prazo fica impedido de operar. A reativação comercial não pode ser a mesma permissão `COMPANY_ACTIVATE` do OWNER.

---

## 10. Ficheiros e módulos que provavelmente precisarão ser ampliados

Mapa apenas. Não é desenho fechado nem lista de tarefas de implementação.

- [`Company.model.ts`](../../server/src/modules/companies/models/Company.model.ts) e [`CompanyRepository.ts`](../../server/src/modules/companies/repositories/CompanyRepository.ts) — campos comerciais e uma listagem que não esteja presa ao tenant. Essa listagem não deve substituir o `findAll` actual, que está correcto para o tenant.
- [`AuthService.register`](../../server/src/modules/auth/services/AuthService.ts) e [`register.validator.ts`](../../server/src/modules/auth/validators/register.validator.ts) — gravar o início do teste no momento do cadastro.
- [`assert-company-active-for-auth.ts`](../../server/src/modules/auth/utils/assert-company-active-for-auth.ts), [`auth.middleware.ts`](../../server/src/middlewares/auth.middleware.ts) e [`require-operational-company.middleware.ts`](../../server/src/middlewares/require-operational-company.middleware.ts) — passar a olhar também para a situação comercial, sem deixar o OWNER contornar a suspensão por pagamento.
- [`CompanyRoutes.ts`](../../server/src/modules/companies/routes/CompanyRoutes.ts) e [`CompanyService.ts`](../../server/src/modules/companies/services/CompanyService.ts) — a reativação comercial fora das rotas que o OWNER já usa para `activate`.
- [`roles.ts`](../../server/src/constants/roles.ts), [`permissions.ts`](../../server/src/constants/permissions.ts) e [`rbac.ts`](../../server/src/constants/rbac.ts) — um acesso de plataforma que não herde as permissões de OWNER.
- [`User.model.ts`](../../server/src/modules/users/models/User.model.ts) — hoje `companyId` é obrigatório; um administrador global não cabe neste formato sem uma decisão explícita.
- [`RegisterPage.tsx`](../../client/src/pages/RegisterPage.tsx), [`CompanyPage.tsx`](../../client/src/pages/company/CompanyPage.tsx), [`ProtectedRoute.tsx`](../../client/src/routes/ProtectedRoute.tsx) e [`errors.ts`](../../client/src/api/errors.ts) — teste, vencimento e a mensagem de suspensão por pagamento, em vez de "contacte o OWNER".
- Rotas públicas ([`PublicBookingEligibility.ts`](../../server/src/modules/public-booking/services/PublicBookingEligibility.ts)) e [`ReminderService.ts`](../../server/src/modules/reminders/services/ReminderService.ts) — já respeitam `isActive`; teriam de respeitar também a suspensão comercial, para o link e o lembrete pararem quando o teste acaba.

---

## 11. Riscos técnicos e de segurança

- **Alto, confirmado.** Tratar a falta de pagamento como `isActive: false` entrega ao OWNER o botão de reativar e, hoje, também o de apagar a empresa.
- **Alto, confirmado.** Um papel novo metido dentro de `RolePermissions` de uma empresa, com `companyId` de uma barbearia, mistura administração da plataforma com dados de um tenant. O isolamento actual depende de o `companyId` da sessão ser o único filtro.
- **Médio, confirmado.** O cadastro público continua a criar empresas grátis e ativas. Enquanto não houver prazo, divulgar `/register` entrega o produto sem Pix.
- **Médio, confirmado.** O segundo OWNER não pode ser despromovido pelo primeiro. Uma administração comercial que dependa de "o OWNER" fica ambígua.
- **Baixo, confirmado.** Empresa inativa no link público responde 400, não 404, e portanto confirma que aquele id existe. O comentário em `PublicBookingEligibility.ts` (linhas 29–36) trata isto como intencional para recurso do tenant no estado errado.
- **Informativo.** Sessões não são revogadas na suspensão. O efeito prático é no pedido seguinte, porque a base é relida. Não há janela em que o JWT antigo ignore `isActive`.

Não foi encontrado papel global, consola de plataforma, nem campo de assinatura. Isso é ausência, não uma falha do Company Management actual, que foi desenhado para a própria empresa.

---

## 12. Recomendações arquiteturais

Manter o Company Management como gestão da própria barbearia: perfil, logo, desligar a operação, apagar a conta. A administração global fica noutro módulo, com outras rotas e outro papel, sem `COMPANY_ACTIVATE` do tenant.

O teste de 30 dias grava-se no cadastro, junto da empresa, e o acesso operacional passa a depender de "empresa ativa e situação comercial em dia". A confirmação manual do Pix grava um pagamento e empurra o vencimento. Não substitui `isActive` nem apaga o histórico.

As rotas de tenant continuam a filtrar pelo `companyId` da sessão. A lista de todas as barbearias, os pagamentos e a reativação comercial só existem nas rotas do administrador da plataforma.

O OWNER suspenso por pagamento não deve poder chamar a mesma `activate` que usa hoje para reabrir a loja por decisão própria. São duas acções.

---

## 13. Pontos que precisam de decisão de produto

- O teste de 30 dias conta a partir do cadastro, e o OWNER já precisa de confirmar o e-mail antes de usar o sistema. Os 30 dias correm durante essa espera?
- No fim do teste, o link público e os lembretes param no mesmo instante em que a agenda deixa de abrir, ou a agenda fecha e o link ainda mostra uma mensagem?
- A barbearia suspensa pode ver a ficha e a data de vencimento, como o OWNER vê hoje a empresa inativa, ou o login fica fechado para todos, incluindo o OWNER?
- Quem confirma o Pix é uma conta à parte, sem barbearia, ou uma empresa interna da plataforma?
- Pode haver mais do que um OWNER? Hoje pode.
- O preço fica gravado por empresa no momento do acordo, ou é um valor global nas configurações comerciais?
- A página `/register` permanece pública durante o período em que só existe a barbearia de teste, ou fica fechada até o fluxo de 30 dias existir?

---

## 14. Conclusão e próximos passos

1. **Como uma barbearia cria a própria empresa hoje?** Em `/register`, que chama `POST /auth/register`. Não há autenticação prévia nem plano.
2. **Como o primeiro OWNER é criado?** Na mesma transação Mongo, com `role: OWNER`, `companyId` igual ao `_id` da empresa acabada de criar, `mustChangePassword: false` e `emailVerified: false`.
3. **Como o `companyId` é associado ao usuário?** É o `_id` dessa empresa, gravado no usuário e copiado para o JWT. Cada pedido autenticado relê esse valor na base.
4. **Como o sistema bloqueia uma empresa inativa?** Login e refresh recusam quem não é OWNER. O middleware operacional recusa toda a gente, incluindo o OWNER, nas rotas de trabalho. O link público responde 400 e o lembrete por e-mail não sai. O OWNER continua a ler a empresa, a reativá-la e a apagá-la.
5. **O que acontece com sessões já existentes?** Não são revogadas. No pedido seguinte a base é consultada de novo e a regra acima aplica-se. O JWT não transporta `isActive`.
6. **Quais rotas precisam de respeitar a situação comercial?** Agenda, clientes, serviços, equipa, disponibilidade, dashboard, relatórios, notificações, logo e marcação pública. Leitura da própria empresa e logout podem continuar disponíveis para o OWNER ver o motivo da suspensão, se essa for a decisão da secção 13.
7. **Como introduzir uma administração global sem comprometer o RBAC e o isolamento?** Com um acesso novo, fora do OWNER e fora do `companyId` de uma barbearia. As rotas de tenant não passam a aceitar esse papel como se fosse dono da loja. `findAll` do tenant mantém-se filtrado pela sessão.
8. **O que ampliar para o modelo comercial?** O modelo da empresa (estado comercial e prazos), o registo (iniciar o teste), os middlewares de acesso (sem o OWNER se reativar sozinho quando a suspensão for comercial), um módulo de pagamentos manuais e o frontend, que hoje só conhece Ativa e Inativa.

Nenhuma funcionalidade foi implementada. O desenho definitivo fica para depois das decisões da secção 13.
