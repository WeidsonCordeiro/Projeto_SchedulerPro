# Publicação — Vercel (frontend) + Render (API)

Guia para o **primeiro deploy** sem domínio próprio. Quando comprar o domínio, actualize `FRONTEND_URL`, rewrites/proxy e CSP (ver [Domínio customizado](#domínio-customizado-depois)).

---

## Arquitectura

| Camada | Onde | URL típica |
|--------|------|------------|
| SPA React (Vite) | Vercel | `https://projeto.vercel.app` |
| API Express | Render Web Service | `https://schedulerpro-api.onrender.com` |
| MongoDB | Atlas (ou outro) | connection string em `MONGO_URI` |

**CI (GitHub Actions):** [`../../.github/workflows/ci.yml`](../../.github/workflows/ci.yml) valida **client** e **server** em cada push/PR para `develop`. Isto **não faz deploy** — Vercel e Render ligam ao repo e fazem build próprio.

---

## Porquê proxy `/api` na Vercel

A sessão usa cookies `httpOnly` com `sameSite: strict` ([`CookieProvider.ts`](../../server/src/providers/security/CookieProvider.ts)). Com frontend e API em **origens diferentes** (`*.vercel.app` + `*.onrender.com`), o browser **não** envia esses cookies se `VITE_API_URL` apontar directamente para o Render.

**Solução inicial (sem domínio):**

1. No Vercel: `VITE_API_URL=/api`
2. Em [`client/vercel.json`](../../client/vercel.json): rewrite de `/api/*` → `https://<seu-serviço>.onrender.com/api/*`
3. O browser vê tudo na mesma origem (Vercel); cookies continuam válidos.

Quando tiver um único domínio com subdomínios (`app.` + `api.`) ou path partilhado, pode rever proxy e `sameSite` (backlog M3 no [`server-audit-2026-11-29.md`](../audits/server-audit-2026-11-29.md)).

---

## 1. MongoDB Atlas

1. Cluster (M0 para testes).
2. Utilizador de base de dados + IP allowlist (`0.0.0.0/0` só se aceitável para MVP; depois restringir).
3. Copiar `MONGO_URI` para o Render.

---

## 2. Render (API)

### Opção A — Blueprint

1. No Render: **New → Blueprint** e apontar para este repositório.
2. Ficheiro: [`render.yaml`](../../render.yaml) na raiz.
3. Preencher variáveis marcadas `sync: false` (secrets e `FRONTEND_URL`).

### Opção B — Manual

| Campo | Valor |
|-------|--------|
| Root Directory | `server` |
| Build Command | `npm ci && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |
| Node | 22 (`NODE_VERSION=22`) |

### Variáveis obrigatórias (mínimo)

Ver lista completa em [`server/.env.example`](../../server/.env.example). Imprescindíveis para arranque:

- `MONGO_URI`, `JWT_SECRET`, `REFRESH_SECRET`, `RESET_PASSWORD_SECRET`, `EMAIL_VERIFICATION_SECRET`
- `PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_KEYS` (JSON) + `PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION`
- `APP_NODE_ENV=production`
- `TRUST_PROXY=1` (rate limit / IP atrás do proxy Render)
- `FRONTEND_URL` = URL **pública do Vercel** (sem barra final), ex.: `https://schedulerpro.vercel.app`

Opcionais conforme features: Cloudinary, Resend (`MAIL_FROM`, `RESEND_API_KEY`), Redis, WhatsApp, Sentry.

**Porta:** Render define `PORT`; o servidor lê `APP_PORT` ou `PORT` ([`env.ts`](../../server/src/config/env.ts)). Não precisa definir `APP_PORT` no Render.

### Teste

```bash
curl -sS https://<serviço>.onrender.com/api/health
```

---

## 3. Vercel (frontend)

1. **Import** do repositório GitHub.
2. **Root Directory:** `client` (importante).
3. Framework: Vite (detectado automaticamente).
4. Build: `npm run build` · Output: `dist`.
5. **Environment variables (Production):**

| Variável | Valor |
|----------|--------|
| `VITE_API_URL` | `/api` |

6. Editar [`client/vercel.json`](../../client/vercel.json): substituir `SUBSTITUA_PELO_HOST` pelo hostname Render **sem** `https://` (ex.: `schedulerpro-api.onrender.com`).
7. Deploy. Confirmar login e uma rota autenticada.

**Preview deployments:** usar o mesmo rewrite ou `VITE_API_URL` apontando para API de staging.

---

## 4. Ordem recomendada

1. Deploy API no Render + `MONGO_URI` + secrets.
2. Anotar URL do serviço Render.
3. Actualizar `client/vercel.json` (rewrite).
4. Deploy Vercel com `FRONTEND_URL` no Render = URL final da Vercel.
5. Re-deploy Render se `FRONTEND_URL` tinha sido placeholder.

---

## Domínio customizado (depois)

1. **Vercel:** domínio `www` ou `app` → projeto `client`.
2. **Render:** domínio `api` → Web Service.
3. Actualizar `FRONTEND_URL=https://app.seudominio.com`.
4. Actualizar rewrite Vercel para `https://api.seudominio.com` **ou** manter `/api` proxy.
5. Actualizar [`frontend-csp-exemplo.md`](frontend-csp-exemplo.md) (`connect-src`, imagens Cloudinary).
6. E-mails e links públicos usam `FRONTEND_URL` — rever templates após mudança.

---

## GitHub Actions vs deploy

| | GitHub Actions | Vercel / Render |
|--|----------------|-----------------|
| Objectivo | Qualidade (test + build) | Hospedagem |
| Quando | push/PR `develop` | push branch configurada (ex. `develop` ou `main`) |
| Secrets produção | **Não** | Dashboard de cada plataforma |

Pode activar **Deploy Hooks** ou integração nativa GitHub sem workflow de CD no repo.

---

## Checklist rápido

- [ ] `render.yaml` ou serviço manual com health `/api/health`
- [ ] Todos os secrets do `validateEnv` no Render
- [ ] `TRUST_PROXY=1`, `APP_NODE_ENV=production`
- [ ] `FRONTEND_URL` = URL Vercel
- [ ] Vercel root = `client`, `VITE_API_URL=/api`
- [ ] `client/vercel.json` com host Render correcto
- [ ] CI verde (jobs `frontend` + `backend`)