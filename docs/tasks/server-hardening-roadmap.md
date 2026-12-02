# Backend — hardening (roadmap)

**Atualizado:** 29/11/2026 · **`develop`**  
**Estado:** onda **HIGH concluída**; **pausa** em M/L até nova decisão.

Documentação completa: [`server-audit-2026-11-29.md`](../audits/server-audit-2026-11-29.md)

---

## Concluído (merge em `develop`)

| PR | Branch (histórico) | Item |
|----|-------------------|------|
| #159 | `security/auth-rate-limit-lockout` | H1 — rate limit + lockout `/auth` |
| #160 | `security/user-role-hierarchy` | H2 — `canManageUser` |
| #161 | `security/trust-proxy-rate-limit` | H3 — `TRUST_PROXY` |
| #162 | `security/auth-secrets-register` | H4 — segredos boot + register |

---

## Pendente (futuro)

Ver tabelas **M1–M8** e **L1–L6** no [auditoria](../audits/server-audit-2026-11-29.md#backlog-futuro-medium--low).

**Primeiros candidatos** quando retomar:

1. **M3** — CORS + `credentials` com `FRONTEND_URL`
2. **M1–M2** — sessões em reset/refresh
3. **M6** — abuso booking público

**Deploy:** definir `TRUST_PROXY=1` em produção (H3).