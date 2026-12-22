# Auditoria técnica — cadastro público, criação da empresa e confirmação de e-mail

**Data:** 14/12/2026  
**Tipo:** Somente leitura. Nenhum ficheiro de implementação foi alterado. Nenhum teste foi executado.  
**Branch:** `develop`, alinhada com `origin/develop`.  
**HEAD:** `9f125a103d525dafd0523203033cbebd3cf6538d` — 14/12/2026, "Mostra a lista de agendamentos em cartões densos abaixo de 1600px."  
**Working tree de código:** limpa. Dois relatórios desta conversa estavam por rastrear e não foram usados como prova:

- `docs/audits/company-registration-owner-access-commercial-audit.md`
- `docs/reports/schedulerpro-platform-administration-commercial-design.md`

A prova é o código em `develop`. O URL público `https://projeto-scheduler-pro.vercel.app/register` não foi chamado.

**Veredicto:** O cadastro público pode ser a base do SaaS. Empresa e OWNER nascem na mesma transação. A confirmação de e-mail é idempotente e é o único sítio onde `emailVerified` passa a verdadeiro, por isso serve para começar os 30 dias só na primeira confirmação. O registo ainda emite sessão antes dessa confirmação, não há reenvio do link, e não existem país, preço nem administrador global.

---

## 1. Identificação do repositório e estado do Git

| Item | Valor |
|------|--------|
| Branch | `develop` |
| HEAD | `9f125a103d525dafd0523203033cbebd3cf6538d` |
| Tracking | `develop...origin/develop`, sem ahead/behind |
| Código modificado | Nenhum |
| Testes executados nesta auditoria | Nenhum |

Não houve troca de branch nem operação de escrita no Git.

---

## 2. Resumo executivo

O cadastro público está implementado. `POST /auth/register` cria a empresa e o primeiro OWNER na mesma transação Mongo e, em seguida, tenta enviar o e-mail com o link de verificação. O teste de 30 dias ainda não existe.

A confirmação do e-mail já existe. O método é idempotente: a segunda utilização do link não volta a escrever. Esse ramo, e só a primeira passagem, é o gancho adequado para iniciar o teste.

O que não serve como está para as regras comerciais novas:

- O registo emite cookies e o frontend trata o OWNER como autenticado antes da confirmação.
- Não há forma de pedir outro e-mail de verificação.
- O prazo do link vem de `EMAIL_VERIFICATION_EXPIRES_IN` (omissão `1h`). A constante de 24 horas no código não é usada.
- Não há país, moeda, preço nem administrador global.
- O OWNER ainda activa e desactiva a própria empresa. A regra nova é um pedido ao administrador, com a loja a continuar a funcionar enquanto o pedido de inactivação está pendente.

---

## 3. Fluxo actual do cadastro — frontend

**Fato.** [`client/src/pages/RegisterPage.tsx`](../../client/src/pages/RegisterPage.tsx) é a página. A rota `/register` está em [`client/src/routes/AppRoutes.tsx`](../../client/src/routes/AppRoutes.tsx) (por volta da linha 72), dentro de `GuestRoute`. Quem já tem `isAuthenticated` é mandado para `/`.

Campos do formulário, e só estes: nome, e-mail, senha, confirmação, nome da empresa e fuso (`TimezonePicker`). Não há país, plano nem preço. O payload em [`client/src/api/endpoints/auth.api.ts`](../../client/src/api/endpoints/auth.api.ts) (linhas 5–14) tem a mesma forma.

Validação no cliente (`RegisterPage.tsx`, linhas 36–80): nome e empresa entre 3 e 120 caracteres, e-mail com um padrão simples, senha com pelo menos 8 caracteres, confirmação igual, fuso IANA. O fuso inicial é o da máquina; se falhar, `Europe/Lisbon` (linhas 24–34). O mesmo default existe no servidor em [`server/src/utils/timezone.ts`](../../server/src/utils/timezone.ts), linha 4 (`DEFAULT_TIMEZONE`).

Depois do 201 (linhas 116–134): `setCredentials` marca a sessão como autenticada, tenta carregar a empresa e navega para `/`. [`loadSessionCompany`](../../client/src/app/loadSessionCompany.ts) (linhas 41–51) engole o erro da API e só limpa a empresa. Não desfaz a sessão.

**Teste de frontend, lido e não executado.** [`RegisterPage.test.tsx`](../../client/src/pages/RegisterPage.test.tsx) espera o payload com nome, e-mail, senhas e `company.name` / `company.timezone`. Não cobre país nem e-mail por confirmar.

O Redux não recebe `emailVerified`. [`AuthMapper.toAuthUser`](../../server/src/modules/auth/mapper/AuthMapper.ts) não inclui esse campo. A página de registo não tem o estado "confirme o e-mail".

---

## 4. Fluxo actual do cadastro — backend

**Fato.** `POST /auth/register` em [`server/src/modules/auth/routes/AuthRoutes.ts`](../../server/src/modules/auth/routes/AuthRoutes.ts), linhas 40–46: limite de 10 pedidos, [`register.validator.ts`](../../server/src/modules/auth/validators/register.validator.ts), `AuthController.register`. Sem autenticação.

Sequência em [`AuthService.register`](../../server/src/modules/auth/services/AuthService.ts), linhas 95–139:

1. Timezone inválido, senhas diferentes, e-mail já usado e nome de empresa já encontrado por `findByName` falham antes da transação (400 ou 409).
2. `startSession` e `startTransaction`.
3. `createCompany` e `createOwner`, ambos com a mesma `session`.
4. `commitTransaction`.
5. `sendWelcomeEmail`. O `catch` interno (linhas 656–662) regista a falha e não a propaga.
6. `authenticateWithSession` emite access, refresh e sessão. O controller grava os cookies ([`AuthController.ts`](../../server/src/modules/auth/controllers/AuthController.ts), linhas 35–45).

Se a criação falha antes do commit, há `abortTransaction` e o e-mail não sai. Se o commit já aconteceu, uma falha posterior não desfaz a empresa nem o OWNER. O teste unitário "não aborta transação após commit quando o welcome falha" ([`AuthService.test.ts`](../../server/tests/unit/auth/AuthService.test.ts), linhas 126–135) descreve esse contrato com mocks.

E-mail ou nome duplicados no pré-check: 409. O pré-check do nome não passa o texto a minúsculas. O schema grava `lowercase: true` e `unique: true` ([`Company.model.ts`](../../server/src/modules/companies/models/Company.model.ts), linhas 45–51). Dois nomes que só diferem na caixa, ou dois pedidos simultâneos, podem falhar no índice. O código 11000 só é traduzido no convite de cliente (`ClientInviteService`), não no registo.

**Inferência:** esse erro chega ao cliente como erro de servidor, não como 409. Não há teste deste caso.

Dados inválidos no validator: 400, antes do serviço. Falha de e-mail: conta criada na mesma, cookies emitidos na mesma.

---

## 5. Criação da empresa e do OWNER

**Fato.** Dentro da transação:

- Empresa: nome e timezone. `isActive` fica no default `true` ([`Company.model.ts`](../../server/src/modules/companies/models/Company.model.ts), linhas 74–77). Sem país, plano ou teste.
- OWNER: `companyId` é o `_id` da empresa acabada de criar, `role: Role.OWNER`, `mustChangePassword: false` ([`AuthService.createOwner`](../../server/src/modules/auth/services/AuthService.ts), linhas 496–513). `emailVerified` fica no default `false` ([`User.model.ts`](../../server/src/modules/users/models/User.model.ts), linhas 209–212). `isActive` do usuário fica `true`.

As duas escritas usam `Model.create([...], { session })`:

- [`CompanyRepository.create`](../../server/src/modules/companies/repositories/CompanyRepository.ts), linhas 126–132.
- [`UserRepository.create`](../../server/src/modules/users/repositories/UserRepository.ts), linhas 56–62.

Não há empresa persistida sem OWNER, nem OWNER sem empresa, no caminho em que o commit só ocorre depois das duas criações. Se `createOwner` lança, o teste unitário confirma `abortTransaction` e ausência de e-mail.

Fora da transação ficam o cálculo do hash (dentro de `createOwner`, com a transação já aberta), o e-mail e a sessão/JWT. Um crash depois do commit e antes da resposta pode deixar empresa e OWNER gravados sem cookies. A sessão não entra na transação.

**Teste.** "cria company e owner na mesma sessão" verifica que os dois `create` recebem o mesmo objecto `session` e que há um commit. É mock. Não há teste de integração Mongo do registo.

**Inferência:** uma transação Mongoose com várias colecções exige replica set. O cluster não foi inspecionado. O código pede a transação; esta auditoria não prova que o Mongo de produção a honra.

Permissões iniciais são as de `Role.OWNER` em [`server/src/constants/rbac.ts`](../../server/src/constants/rbac.ts), incluindo `COMPANY_ACTIVATE` e `COMPANY_DEACTIVATE`. O OWNER executa as duas em [`CompanyRoutes.ts`](../../server/src/modules/companies/routes/CompanyRoutes.ts). Isso está em conflito com a regra nova: o OWNER pede activação ou inactivação, e o administrador decide. Enquanto o pedido de inactivação está pendente, a empresa continua a funcionar.

---

## 6. Confirmação de e-mail

**Fato.** O token é um JWT, não uma linha na base. [`JwtProvider.generateEmailVerificationToken`](../../server/src/providers/security/JwtProvider.ts), linhas 145–153, assina com `EMAIL_VERIFICATION_SECRET` e expira com `EMAIL_VERIFICATION_EXPIRES_IN`. O default em [`env.ts`](../../server/src/config/env.ts) é `"1h"`.

A constante `TokenExpiration.EMAIL_VERIFICATION_TOKEN` (24 horas) em [`token-expiration.ts`](../../server/src/constants/token-expiration.ts) não é referenciada em mais nenhum ficheiro. O comentário desse ficheiro diz que serve a verificação de e-mail. O código de assinatura não a usa.

O payload leva `userId`, `companyId`, `role` e `type: email-verification`. O link é `{FRONTEND_URL}/verify-email?token=...`, no template [`welcome.template.ts`](../../server/src/providers/mail/templates/welcome.template.ts). O mesmo padrão é usado quando um OWNER cria outro usuário ([`UserService.ts`](../../server/src/modules/users/services/UserService.ts), linhas 95–110).

`GET /auth/verify-email` é público, com limite de 30 pedidos. [`AuthService.verifyEmail`](../../server/src/modules/auth/services/AuthService.ts), linhas 670–688:

- token expirado: `JwtProvider.verify` devolve 401 `TOKEN_EXPIRED` (linhas 37–38 do provider);
- tipo diferente de `email-verification`: 401;
- usuário inexistente: 404;
- já verificado: retorno imediato, sem segunda escrita;
- caso contrário: `UserRepository.verifyEmail` põe `emailVerified: true` (linhas 355–358).

Não há `usedAt` nem lista de tokens gastos. Reutilizar o link, dentro do prazo, só repete a mesma verificação. Não confirma outra conta: o `userId` vem da assinatura. O serviço não compara o `companyId` do token com o do usuário. Não há endpoint para reenviar o e-mail.

[`VerifyEmailPage.tsx`](../../client/src/pages/VerifyEmailPage.tsx) está fora do login. No sucesso mostra um link para entrar. No erro, links para login e recuperação de senha. Recuperar a senha não marca o e-mail como verificado.

**Teste unitário, lido e não executado.** "verifica email, rejeita tipo inválido/usuário inexistente e é idempotente" cobre o primeiro sucesso, o tipo errado, o usuário em falta e a segunda chamada. Não cobre token expirado nesse método (a expiração está no `jwt.verify`) nem reenvio.

Não existe evento, fila ou campo `emailVerifiedAt`. A primeira confirmação é o ramo em que `emailVerified` ainda é falso, imediatamente antes do `update`. É aí que o início do teste tem um único ponto fiável. A segunda chamada já não entra nesse ramo.

---

## 7. Login, autenticação e sessão

1. **O cadastro conclui-se sem confirmar o e-mail.** Sim. A API responde 201, grava cookies e o Redux fica autenticado. `authenticateWithSession` não lê `emailVerified`.
2. **Login antes da confirmação.** Não. [`validateUserStatus`](../../server/src/modules/auth/services/AuthService.ts), linhas 387–389, lança 403 "Confirme seu e-mail antes de acessar." O teste de login inclui `emailVerified: false` nesse 403.
3. **Área autenticada.** [`authenticate`](../../server/src/middlewares/auth.middleware.ts), linhas 82–89, recusa qualquer rota com cookie se o e-mail não estiver verificado, inclusive `GET /auth/me`. O refresh também chama `validateUserStatus`. No mesmo pedido de registo, o frontend já navegou para `/` com `isAuthenticated: true`. `GET /companies` falha com 403 e a falha é ignorada. O utilizador vê a aplicação sem empresa carregada. As chamadas seguintes recebem 403. O interceptor em [`apiClient.ts`](../../client/src/api/apiClient.ts), linhas 152–156, não trata 403 de e-mail como fim de sessão. Só um reload passa por [`SessionBootstrap`](../../client/src/app/SessionBootstrap.tsx): `getMe` falha, o `catch` limpa o Redux e a pessoa deixa de aparecer autenticada. Os cookies podem continuar no browser. Não há página a explicar que falta confirmar o e-mail.
4. **Falha no envio.** Empresa, OWNER e cookies ficam criados. Não há segundo envio. Sem o link, essa conta não confirma o e-mail, não faz login e não iniciaria um teste que dependa dessa confirmação.
5. **Confirmar mais tarde.** Dentro do prazo do JWT (por omissão, 1 hora), `verifyEmail` marca o usuário e o login passa a funcionar. Depois do prazo, 401 de token expirado, sem outro link. Não há teste de integração deste intervalo. O comportamento do JWT expirado está no `JwtProvider`.
6. **Acção no instante da primeira confirmação.** Não existe. Só o `update` de `emailVerified`. A idempotência impede um segundo efeito se o gancho for colocado antes do retorno antecipado.

`ProtectedRoute` olha para o Redux, não para `emailVerified`.

---

## 8. Testes existentes

Análise estática. Nenhum teste foi corrido, para não tocar em base de dados nem em serviços externos.

| O que está coberto | Onde | Limite |
|--------------------|------|--------|
| Empresa e OWNER criados com a mesma `session`, commit, e-mail disparado | `server/tests/unit/auth/AuthService.test.ts` | Repositórios e sessão Mongo são mocks |
| Senha diferente, e-mail duplicado, nome encontrado, timezone inválido | O mesmo | O duplicado é o pré-check, não o índice |
| Abort se o `create` do usuário falha; e-mail não enviado | O mesmo | Não é Mongo real |
| Commit mantido se a geração do token de e-mail lança | O mesmo | O serviço engole o erro dentro de `sendWelcomeEmail` |
| Login 403 com e-mail por confirmar | O mesmo | Não percorre o middleware HTTP |
| `verifyEmail` feliz, tipo errado, usuário ausente, segunda chamada | O mesmo | Não cobre JWT expirado nem reenvio |
| Payload e validação da `RegisterPage` | `client/src/pages/RegisterPage.test.tsx` | Não afirma o que acontece com 403 depois do 201 |
| 403 não dispara refresh de sessão | Comentário e ramo em `client/src/api/apiClient.ts`; testes de 401 em `apiClient.test.ts` | Não foi visto um teste com a mensagem de e-mail por confirmar |

**Não coberto:** registo Mongo de ponta a ponta, índice único 11000, empresa sem OWNER num Mongo real, falha do Resend com conta órfã, reenvio, país, preço, início de teste na primeira confirmação. O e-mail é único em toda a plataforma. O nome único isola empresas pelo nome, não por um identificador de negócio.

---

## 9. Comparação com os requisitos comerciais futuros

| Requisito | Situação | O que existe | O que precisará mudar |
|-----------|----------|--------------|------------------------|
| Cadastro público | Já existe | `/register` e `POST /auth/register` | Manter. Deixar de tratar o 201 como entrada na aplicação antes da confirmação |
| Seleção de país | Não existe | Só nome, e-mail, senha, empresa e fuso | Campo obrigatório PT/BR no formulário, no validator e na empresa |
| Criação de empresa e OWNER | Já existe | Transação com os dois `create` e `companyId` | Acrescentar país na mesma transação. Assinatura, quando existir, na mesma transação do início do teste |
| Confirmação de e-mail | Parcialmente existente | JWT, template, `GET /auth/verify-email`, `emailVerified` | Reenvio, um único prazo, e não emitir sessão útil antes da confirmação |
| Início dos 30 dias após a confirmação | Não existe | Nenhum campo de teste. O desenho comercial anterior fazia o teste começar no cadastro; a regra de negócio passou a ser depois da confirmação | Na primeira transição de `verifyEmail`, gravar início e fim. A segunda chamada não reinicia o prazo |
| Preços configuráveis | Não existe | Nenhum valor de assinatura no código | Tabela editável pelo administrador. O registo não pode trazer preço fixo |
| Preço fundador global | Não existe | Nada conta clientes pagantes | Contagem única Brasil+Portugal dos cinco primeiros pagantes, congelada na assinatura quando a empresa passa a pagante, não no clique do e-mail |
| Associação da assinatura à empresa | Não existe | Só `Company` e `User` | Assinatura com `companyId`, criada quando o teste começa (na confirmação), não antes |
| Administração global | Não existe | O OWNER tem `COMPANY_ACTIVATE` e `COMPANY_DEACTIVATE` e executa-as | Área à parte. O OWNER abre um pedido. Com pedido de inactivação pendente, `isActive` mantém-se verdadeiro |

WhatsApp como adicional pago também não existe no código. Não entra no preço fundador.

---

## 10. Lacunas técnicas identificadas

- Sessão emitida no registo apesar de todas as rotas autenticadas recusarem e-mail por confirmar. O ecrã de "conta criada, confirme o e-mail" não existe.
- Sem reenvio, uma falha do Resend ou um link de 1 hora inutiliza a conta e, no modelo novo, impede o teste de começar.
- Dois prazos escritos: default `1h` na variável de ambiente e constante de 24 horas não usada.
- `emailVerified` não sai na resposta de autenticação. O frontend não distingue "falta confirmar" de outro 403.
- Nome de empresa: pré-check e índice único não tratam maiúsculas da mesma forma. O 11000 do registo não é traduzido.
- O OWNER ainda liga e desliga a própria empresa. A regra nova (pedido ao administrador, loja a funcionar enquanto o pedido de inactivação está pendente) não tem modelo nem rota.
- Nada no código representa preço, fundador, país ou os 30 dias.

---

## 11. Riscos e pontos que exigem decisão

- **Risco confirmado.** Começar o teste no `verifyEmail` actual é seguro quanto à idempotência, e frágil na operação: sem reenvio, o teste pode nunca começar.
- **Risco confirmado.** Se o registo continuar a fazer `setCredentials`, o OWNER entra na shell antes do teste existir. As APIs respondem 403 por e-mail, não por teste.
- **Inferência.** O erro 11000 no registo não está mapeado. Dois cadastros simultâneos do mesmo nome podem responder 500, com um dos dois gravado ou com nenhum, conforme quem ganhou o índice.
- **Conflito com a regra nova, confirmado no código.** O pedido de inactivação do OWNER não pode passar por `CompanyService.deactivate`. Esse método põe `isActive` a falso na hora e suspende quem não é OWNER.
- **Dois momentos, ainda por separar no desenho.** A confirmação do e-mail inicia o teste. O preço fundador conta quando o cliente paga (os cinco primeiros pagantes, Portugal e Brasil juntos) e fica nessa assinatura enquanto ela existir. Não se decide no clique do e-mail. WhatsApp, quando existir, é adicional e não entra nesse preço.
- **Não verificado.** Se o Mongo de produção aceita transações com várias colecções. O código pede-as. O cluster e o URL de produção não foram abertos.

---

## 12. Componentes que podem ser reaproveitados

- Página, validator, rota e serviço de registo, incluindo a transação empresa + OWNER.
- `companyId` no usuário e no JWT, papéis e `hasPermission`.
- JWT de verificação, template de boas-vindas, `VerifyEmailPage`, `UserRepository.verifyEmail` e o ramo idempotente de `AuthService.verifyEmail`.
- Bloqueio de login e de `authenticate` enquanto `emailVerified` é falso.
- Resend e o default de fuso `Europe/Lisbon`.
- Ausência de preços no código, que encaixa na regra de a tabela viver só na administração da plataforma.

---

## 13. Recomendações para actualização da arquitectura

O desenho em [`docs/reports/schedulerpro-platform-administration-commercial-design.md`](../reports/schedulerpro-platform-administration-commercial-design.md) ficou desalinhado com as regras confirmadas depois dessa redacção. A actualização deve fixar o seguinte.

1. O teste começa na primeira confirmação de e-mail, dentro de `AuthService.verifyEmail`, no ramo em que `emailVerified` ainda é falso. Não começa no `commit` do registo.
2. O 201 do registo não abre a área autenticada. A resposta e a `RegisterPage` ficam no aviso para abrir o e-mail. Login e `authenticate` já recusam a conta por confirmar. Esse comportamento mantém-se.
3. Entra um reenvio do link, porque hoje não existe. O prazo efectivo tem de ser um só. A constante de 24 horas e o default de 1 hora não podem continuar os dois como fontes.
4. `COMPANY_ACTIVATE` e `COMPANY_DEACTIVATE` deixam de ser acções directas do OWNER. Passam a pedido. Enquanto o pedido de inactivação não for aceite, `isActive` permanece verdadeiro.
5. Preços ficam numa tabela editável pelo administrador global. Nenhum valor fica fixo no código. O preço fundador é a contagem dos cinco primeiros pagantes, Portugal e Brasil juntos, gravada na assinatura no pagamento. WhatsApp fica adicional e não entra nesse preço.
6. País `PT` ou `BR` entra no formulário e na mesma transação da empresa. A moeda da assinatura sai desse país.

---

## 14. Conclusão e próximos passos

1. **O cadastro actual pode ser reaproveitado.** Sim. Rota, validação, transação e OWNER com `companyId` ficam.
2. **O que adaptar.** País no formulário e no validator. Não autenticar no 201. Reenvio e um único prazo de link. Na primeira confirmação, criar a assinatura em teste. Preços só na configuração do administrador. O OWNER pede activação ou inactivação em vez de as executar.
3. **A confirmação serve de base para os 30 dias.** Sim, no ramo idempotente de `verifyEmail`, que só corre na primeira vez. Falta o reenvio para essa base ser utilizável quando o e-mail não chega.
4. **Riscos na transação.** Dentro do commit, empresa e OWNER vão juntos e o abort está coberto por teste unitário com mocks. Fora do commit ficam e-mail, sessão e um possível 11000 não traduzido. Não há teste Mongo deste fluxo.
5. **Decisões antes de actualizar o documento de arquitectura.** Prazo único do link. O que a API devolve no 201, sem cookies de sessão. Se a assinatura em teste é criada na mesma escrita que `emailVerified: true`. Como o pedido de inactivação fica pendente sem mexer em `isActive`.
6. **Prontos para actualizar o documento de arquitectura.** Sim, com as correcções da secção 13. Não está pronto para implementar: o desenho ainda diz que o teste começa no cadastro, e o código ainda entrega sessão antes da confirmação.

Nenhuma funcionalidade foi implementada nesta auditoria.
