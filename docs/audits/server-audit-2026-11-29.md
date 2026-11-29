# Auditoria completa — backend (somente leitura)

| Campo | Valor |
|-------|--------|
| **Data** | 29/11/2026 |
| **Âmbito** | `server/` (Express 5, Mongoose, JWT/cookies, multi-tenant) |
| **Método** | Revisão estática de `src/`, configs e testes; `npm audit --omit=dev` |
| **Alterações no código** | Nenhuma nesta fase de auditoria |

---

## Veredicto

**Sem falha CRITICAL** evidente no desenho actual: isolamento de `companyId` via JWT, tokens públicos com hash SHA-256, sessões validadas em cada request, RBAC encadeado, rate limits nas rotas públicas.

**Quatro temas HIGH** para hardening: brute-force em `/auth`, escalada ADMIN→OWNER, `trust proxy` + rate limit por IP, segredos de reset/verify fora da validação de boot.

**MVP:** aceitável com ressalvas de segurança operacional e hierarquia de utilizadores.

---

## Pontos fortes

| Área | Comportamento |
|------|----------------|
| Multi-tenant | `companyId` do JWT; `ensureTenant`; repositórios com escopo |
| Sessão | Access 15m, refresh 8h; cookies httpOnly + sameSite strict; idle 2h / absoluto 8h |
| Auth middleware | Utilizador activo, e-mail verificado, empresa operacional, CLIENT com `clientId` |
| Público | Token 256 bits, só hash na BD; AES lembretes; 404 homogéneo; rate limits por rota |
| Upload | Auth + permissão; 5 MB; magic bytes JPEG/PNG/WebP |
| Erros 500 | Mensagem genérica ao cliente (excepção: Cloudinary — ver abaixo) |
| Repositório | `.env` ignorado; sem credenciais hardcoded em `src/` (amostragem) |

---

## Achados por severidade

### CRITICAL

Nenhum confirmado.

### HIGH

| # | Tema | Evidência / notas |
|---|------|-------------------|
| H1 | Sem rate limit nem lockout no login | `/auth/*` sem limiter; `incrementFailedLogin` / `lockUser` existem mas não são chamados |
| H2 | ADMIN pode comprometer OWNER | `UserService.update` / activate / deactivate sem checar role do alvo |
| H3 | `trust proxy` ausente | Rate limits públicos em `req.ip`; atrás de proxy todos partilham bucket |
| H4 | Segredos reset/verify fora do boot | `REQUIRED_ENV_VARIABLES` incompleto; risco em `register` pós-commit |

### MEDIUM (resumo)

- Refresh sem rotação nem detecção de reuso
- Reset de senha não revoga sessões; token em texto na BD
- Enumeração (registo 409, timing login, verify-email na query → logs)
- `express-mongo-sanitize` instalado mas comentado em `app.ts`
- CORS default; rate limit só memória e só rotas públicas
- Reserva pública sem CAPTCHA/confirmação de e-mail
- Reuso de `Client` por e-mail em booking público
- Cloudinary `replace` remove antes de upload
- ADMIN pode editar CLIENT e mudar role
- `.env.example` desalinhado (`APP_NODE_ENV`, segredos em falta)

### LOW / INFO

- JWT sem `algorithms` fixo; 403 vs 404 entre tenants; health público; logs locais com tokens antigos
- Testes: bom em multi-tenant; fraco em rotas `/auth` e hierarquia ADMIN/OWNER

---

## Dependências

`npm audit --omit=dev` (29/11/2026): **0 vulnerabilidades** em dependências de produção.

Recomendação: `npm audit` no CI, Dependabot; activar ou remover `express-mongo-sanitize`.

---

## Prioridades de hardening

1. Rate limit + lockout em `/auth/*` (usar `incrementFailedLogin` / `lockUser`).
2. Hierarquia: ADMIN/MANAGER não alteram utilizadores de role igual ou superior; CLIENT fora de `UserService.update` indevido.
3. Validar `RESET_PASSWORD_SECRET` e `EMAIL_VERIFICATION_SECRET` no boot; corrigir `register` + e-mail pós-commit.
4. `trust proxy` e CORS conscientes no deploy.
5. Revogar sessões em reset/troca de senha; hash do token de reset.
6. Reativar `mongoSanitize` ou validação estrita.
7. Mitigar abuso do booking público (Redis, confirmação de e-mail ou CAPTCHA).
8. Testes E2E de auth e hierarquia.

---

## Limitações

- Sem pentest nem fuzzing.
- Aggregations de reports/dashboard: confirmar manualmente `companyId` em todos os `$match`.
- Produção (proxy, `.env`, Redis) não verificada nesta passagem.

---

## Referências cruzadas

- [`schedulerpro-global-technical-audit.md`](../reports/schedulerpro-global-technical-audit.md)
- [`company-management-backend-audit.md`](./company-management-backend-audit.md)
- [`o7-appointment-write-scope-audit.md`](./o7-appointment-write-scope-audit.md)

---

## Seguimento (pós-auditoria)

| Branch | Item |
|--------|------|
| `security/auth-rate-limit-lockout` | H1 — rate limit + lockout em `/auth` |
| `security/user-role-hierarchy` | H2 — `canManageUser` em update / activate / deactivate / delete |
| `security/trust-proxy-rate-limit` | H3 — `TRUST_PROXY` + `app.set("trust proxy")` |
| `security/auth-secrets-register` | H4 — segredos reset/verify no boot + register pós-commit |