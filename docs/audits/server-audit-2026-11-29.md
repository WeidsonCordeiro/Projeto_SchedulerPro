# Auditoria completa — backend (somente leitura)

| Campo | Valor |
|-------|--------|
| **Data** | 29/11/2026 |
| **Âmbito** | `server/` (Express 5, Mongoose, JWT/cookies, multi-tenant) |
| **Método** | Revisão estática de `src/`, configs e testes; `npm audit --omit=dev` |
| **Atualizado** | 29/11/2026 — encerramento da onda HIGH; **pausa** em novo hardening |

---

## Decisão de produto (29/11/2026)

**Não avançar** com melhorias MEDIUM/LOW no servidor neste ciclo. Manter foco noutros temas (frontend / MVP).

Este ficheiro e a secção [Backlog futuro](#backlog-futuro-medium--low) servem de referência para uma **onda 2 de hardening** quando for retomada.

---

## Veredicto

**Sem falha CRITICAL** evidente no desenho actual: isolamento de `companyId` via JWT, tokens públicos com hash SHA-256, sessões validadas em cada request, RBAC encadeado, rate limits nas rotas públicas.

**Onda HIGH (H1–H4):** implementada e **mergeada em `develop`** (PRs #159–#162).

**MVP:** aceitável; ressalvas MEDIUM documentadas abaixo para o futuro.

---

## Estado do hardening HIGH (concluído em `develop`)

| ID | Tema | PR | Entrega resumida |
|----|------|-----|------------------|
| H1 | Rate limit + lockout `/auth` | #159 | `auth-rate-limit.middleware.ts`, lockout 5×15min, `login-lockout.ts` |
| H2 | Hierarquia ADMIN→OWNER | #160 | `canManageUser`; `UserService` update/activate/deactivate/delete |
| H3 | Trust proxy + IP real | #161 | `TRUST_PROXY`, `resolveTrustProxy`, aviso em produção |
| H4 | Segredos boot + register | #162 | `RESET_*` / `EMAIL_VERIFICATION_*` em `validateEnv`; register pós-commit |

**Branches `security/*`:** podem ser apagadas local/remoto após sync com `develop` (código já integrado).

---

## Checklist operacional (deploy)

| Item | Acção |
|------|--------|
| `RESET_PASSWORD_SECRET` / `EMAIL_VERIFICATION_SECRET` | Obrigatórios no boot (já no `.env` local do projecto) |
| `TRUST_PROXY` | Em produção atrás de proxy: `TRUST_PROXY=1` (ou hops correctos) |
| `APP_NODE_ENV` / `APP_PORT` | Usar nomes do código, não `NODE_ENV`/`PORT` do `.env.example` antigo |
| Rate limits | Em memória — múltiplas instâncias não partilham contadores (ver backlog M4) |

---

## Pontos fortes (inalterados)

| Área | Comportamento |
|------|----------------|
| Multi-tenant | `companyId` do JWT; `ensureTenant`; repositórios com escopo |
| Sessão | Access 15m, refresh 8h; cookies httpOnly + sameSite strict; idle 2h / absoluto 8h |
| Auth middleware | Utilizador activo, e-mail verificado, empresa operacional, CLIENT com `clientId` |
| Público | Token 256 bits, só hash na BD; AES lembretes; 404 homogéneo; rate limits por rota |
| Upload | Auth + permissão; 5 MB; magic bytes JPEG/PNG/WebP |

---

## Achados originais — HIGH (histórico)

| # | Tema | Estado em `develop` |
|---|------|---------------------|
| H1 | Brute-force login | ✅ |
| H2 | ADMIN compromete OWNER | ✅ |
| H3 | `trust proxy` | ✅ (activar env em prod) |
| H4 | Segredos reset/verify no boot | ✅ |

---

## Backlog futuro (MEDIUM / LOW)

Prioridade sugerida quando retomar o servidor. **Uma branch por tema**; testes de rota onde indicado.

### Prioridade 2 (MEDIUM — segurança / abuso)

| ID sugerido | Tema | Notas | Ficheiros / área |
|-------------|------|--------|------------------|
| M1 | Rotação / reuso refresh token | Refresh sem invalidação de sessão roubada | `AuthService.refresh`, `Session` |
| M2 | Reset password | Revogar sessões ao reset; token em hash na BD; TTL JWT vs doc | `AuthService.resetPassword`, `PasswordReset` |
| M3 | CORS explícito | `FRONTEND_URL` + `credentials` em produção | `app.ts` |
| M4 | Rate limit persistente | Redis já mencionado em config; multi-instância | `config/redis.ts`, limiters |
| M5 | `mongoSanitize` | Instalado, comentado em `app.ts` | Activar ou validação equivalente |
| M6 | Booking público | CAPTCHA ou confirmação de e-mail; anti-spam em `clientEmail` | `PublicAppointmentController`, `resolvePublicClient` |
| M7 | Cloudinary `replace` | Upload novo antes de apagar antigo | `CloudinaryImageProvider.replace` |
| M8 | Enumeração / logs | verify-email na query; timing login; redacção logs | `morgan`, `AuthService` |

### Prioridade 3 (LOW / qualidade / testes)

| ID | Tema |
|----|------|
| L1 | JWT `algorithms: ['HS256']` fixo |
| L2 | Testes E2E `/auth/*` (cookies, reset, lockout) |
| L3 | Testes integração hierarquia em rotas HTTP |
| L4 | Harmonizar 403 vs 404 entre módulos (info disclosure) |
| L5 | `npm audit` + Dependabot no CI |
| L6 | Validar aggregations `ReportRepository` / `DashboardRepository` (`companyId` em todos os `$match`) |

---

## MEDIUM (resumo da auditoria original — ainda relevante onde não coberto pelo HIGH)

- Refresh sem rotação (M1)
- Reset não revoga sessões; token em texto (M2)
- CORS default (M3)
- Rate limit só memória (M4)
- Reserva pública / reuso client por e-mail (M6)
- Cloudinary replace (M7)
- `.env.example` — parcialmente melhorado em H3/H4; alinhar restantes chaves

---

## Dependências

`npm audit --omit=dev` (29/11/2026): **0 vulnerabilidades** em produção.

---

## Limitações da auditoria

- Sem pentest nem fuzzing.
- Produção real (proxy, Redis, secrets) não validada end-to-end nesta passagem.

---

## Referências cruzadas

- [`schedulerpro-global-technical-audit.md`](../reports/schedulerpro-global-technical-audit.md)
- [`company-management-backend-audit.md`](./company-management-backend-audit.md)
- [`o7-appointment-write-scope-audit.md`](./o7-appointment-write-scope-audit.md)
- Frontend pós-Wave 2: [`frontend-audit-quick-2026-11-28.md`](./frontend-audit-quick-2026-11-28.md), [`fe-wave-2-roadmap.md`](../tasks/fe-wave-2-roadmap.md)

---

## Como retomar (checklist rápido)

1. Ler secção [Backlog futuro](#backlog-futuro-medium--low) e escolher **M1–M3** se houver deploy multi-instância ou domínio cruzado.
2. `git checkout develop` e confirmar PRs #159–#162 presentes.
3. Nova branch `security/<tema>` por item; testes de rota para auth/booking.
4. Actualizar esta data e tabela «Estado do hardening» ao fechar cada item.