# SchedulerPro — Correcção controlada da Fase 1

**Data:** 22/12/2026  
**Tipo:** Correcção dos bloqueadores F1-01 a F1-05. A Fase 2 não foi iniciada.  
**Branch:** `feature/platform-phase-1-foundations`  
**HEAD:** `9f125a103d525dafd0523203033cbebd3cf6538d` — `Mostra a lista de agendamentos em cartões densos abaixo de 1600px.`  
**Git write:** não executado. Sem commit, push, merge, stash, reset ou clean.

O trabalho local da Fase 1 foi preservado. As 33 alterações rastreadas e os ficheiros untracked existentes no início desta tarefa permaneceram no working tree.

---

## 1. Âmbito

Esta tarefa corrigiu apenas os bloqueadores F1-01 a F1-05 e os testes directamente ligados a esses bloqueadores.

Ficou de fora, conforme o plano aprovado:

- F1-06 a F1-13, excepto os testes essenciais de F1-10 ligados a F1-01 a F1-05;
- recuperação de palavra-passe em `/platform/login`;
- recuperação de emergência com `PLATFORM_RECOVERY_SECRET`;
- qualquer trabalho da Fase 2.

O primeiro administrador continua a nascer só pelo comando operacional no servidor. Não há ecrã público de registo administrativo. A activação continua em `/platform/activate`, com token de uso único e MFA.

---

## 2. O que foi corrigido

### F1-01 — Falha de envio Resend sem recuperação

A criação inicial deixou de devolver sucesso quando o e-mail falha.

- Se o Resend envia o e-mail, `npm run create:platform-admin` termina com sucesso e indica que a activação segue por e-mail.
- Se o envio falha, a conta permanece `pending_mfa`, o comando termina com código diferente de zero e a mensagem indica que o administrador foi criado mas o envio falhou, com o comando de reemissão.
- O token em claro não aparece em logs, mensagens de erro nem stdout.

Foi criado o comando `npm run reissue:platform-activation` (`server/src/scripts/reissue-platform-activation.ts`).

Regras da reemissão:

- exige `PLATFORM_INITIAL_ADMIN_SECRET`;
- só corre se a criação inicial já tiver sido consumida, existir exactamente um administrador e o estado for `pending_mfa`;
- recusa conta `active` ou `disabled`;
- não cria outro administrador e não reabre a criação inicial;
- invalida tokens anteriores ainda não usados;
- gera token novo, grava só o hash, prazo de 24 h, finalidade `PLATFORM_MFA_ACTIVATION`;
- se o e-mail falhar, o comando falha de forma explícita;
- audita `PLATFORM_ACTIVATION_REISSUED`.

O e-mail de activação passa a incluir o link e o token para colar. Continua sem palavra-passe e sem segredo TOTP.

### F1-02 — Token expirado sem reemissão

A reemissão cobre token expirado e falha do Resend. O token antigo expirado continua recusado. O token novo permite iniciar a activação.

### F1-03 — Token exposto nos logs HTTP

O início da activação passou de `GET /api/platform/activate?token=` para `POST /api/platform/activate` com `{ token }` no corpo. A confirmação continua em `POST /api/platform/activate/confirm` com o token no corpo.

A página `/platform/activate` aceita o token da query do frontend ou colado no formulário. Depois de ler o token da URL, substitui o histórico por `/platform/activate`. A API recebe sempre o token no corpo.

A redacção de logs passou a cobrir qualquer `token=` residual na query, além do token do caminho público de agendamentos.

### F1-04 — Vitest não executava

Ver secção 3.

### F1-05 — Activação MFA sem transacção única

`PlatformActivationService.confirm` consome o token e passa a conta a `active` na mesma sessão MongoDB. Se a activação falhar, a transacção aborta e o token continua utilizável enquanto não expirar. Duas confirmações concorrentes: só uma conclui; a outra recebe recusa controlada. A auditoria `PLATFORM_MFA_CONFIRMED` fica depois do commit.

---

## 3. Causa do Vitest e alteração feita

A falha `Cannot read properties of undefined (reading 'config')` ocorria em `describe()`, antes dos testes, em ficheiros novos e antigos, no servidor e no cliente.

A investigação foi feita antes de alterar a configuração:

- o erro reproduzia-se com o directório de trabalho em `c:` minúsculo;
- o mesmo comando, no mesmo código, passava com `C:` maiúsculo;
- o Vitest 4.1.11 no Windows carregava duas cópias do runtime quando a letra da unidade não coincidia com o caminho canónico;
- `initSuite` lia `runner.config` com `runner` indefinido.

Foi tentado `--pool=vmForks` como contorno. Isso fazia `describe()` correr, mas partia `vi.mock` no servidor. A alteração de pool foi revertida. O servidor manteve o pool original. O cliente manteve `pool: "threads"`.

A correcção mínima foi um wrapper em `server/scripts/run-vitest.mjs` e `client/scripts/run-vitest.mjs`:

- `fs.realpathSync.native` obtém o caminho canónico, com a letra da unidade em maiúsculas;
- o processo muda para esse directório;
- o Vitest arranca a partir daí, com os argumentos originais.

Os scripts `test`, `test:watch` e `test:coverage` passaram a usar esse wrapper. Os testes não foram enfraquecidos, saltados nem alterados nos asserts para passar.

---

## 4. Testes executados e resultados

Typecheck:

- `server`: `npm run typecheck` — passou
- `client`: `npm run typecheck` — passou

Suites completas, com o wrapper e cwd em `c:` minúsculo:

| Pacote | Comando | Resultado |
|--------|---------|-----------|
| servidor | `npm test` | 130 ficheiros, **1592 testes passaram** |
| cliente | `npm test` | 150 ficheiros, **1711 testes passaram** |

Na primeira execução completa do cliente, `src/app/App.test.tsx` falhou por timeout de carregamento da rota principal. O mesmo ficheiro passou isolado. A segunda execução completa do cliente passou na totalidade. Os testes da Fase 1 e os asserts não foram alterados por causa dessa falha intermitente.

Casos essenciais cobertos e executados:

- criação inicial única e recusa da segunda execução;
- falha de e-mail na criação inicial, com a conta a permanecer `pending_mfa`;
- reemissão sem criar outro administrador e com invalidação do token anterior;
- falha de e-mail na reemissão;
- recusa de reemissão depois da conta activa;
- token expirado e token reutilizado;
- token de activação recusado nas APIs administrativas;
- isolamento de tokens tenant/plataforma;
- login, refresh e logout tenant;
- pedido de activação sem token na query string da API (`GET` recusado);
- confirmações MFA concorrentes;
- redacção de `token=` nos logs;
- página de activação com colagem do token e com token da URL retirado do histórico.

Verificação no browser, em `http://localhost:5173`:

- `/platform/activate` mostra o campo para colar o token;
- um token inválido colado devolve «Token de activação inválido.»;
- `/platform/activate?token=...` inicia o pedido e a URL passa a `/platform/activate`;
- `/platform/login` continua sem registo público e sem recuperação de palavra-passe;
- `/login` da empresa continua a mostrar «Esqueceu a palavra-passe?» e «Criar conta».

Pedido directo à API em execução:

- `GET /api/platform/activate?token=abc` → 404;
- `POST /api/platform/activate` sem token → 400;
- `POST /api/platform/activate` com token inválido → 400.

---

## 5. Riscos restantes

Estes pontos ficaram deliberadamente fora desta correcção:

| ID | Estado |
|----|--------|
| F1-06 | Login administrativo sem bloqueio de conta. Endurecimento antes de produção. |
| F1-07 | Inconsistências da `CompanyAccessPolicy`. Corrigir antes da Fase 5. |
| F1-08 | Cancelamento público ainda sem consulta à empresa. Fase 5. |
| F1-09 | Token de definição de palavra-passe guardado em claro. Endurecimento de segurança. |
| F1-10 | A cobertura essencial ligada a F1-01 a F1-05 foi completada. Restam casos de fases seguintes, incluindo concorrência de aprovação, pagamentos e política comercial ligada. |
| F1-11 | Refresh da plataforma sem invalidar o refresh anterior; o cliente não renova a sessão em 401. Antes de produção. |
| F1-12 | Enumeração limitada do estado `pending_mfa` no login administrativo. Antes de produção. |
| F1-13 | `PLATFORM_RECOVERY_SECRET` continua inexistente. Antes de produção. |

A recuperação de palavra-passe do administrador global fica adiada. `/platform/login` continua sem esse fluxo até ao endurecimento antes de produção.

A suite do cliente continua sujeita a timeouts intermitentes de carregamento de rotas sob carga. Isso não foi tratado nesta tarefa.

O aviso do Vite sobre `vitest.config.ts` em CommonJS permanece. Não impediu a execução da suite.

---

## 6. Confirmação de paragem

- A Fase 2 não começou.
- Não houve commit, push nem merge.
- O HEAD permanece `9f125a1`.
- Esta tarefa pára aqui e aguarda autorização.
