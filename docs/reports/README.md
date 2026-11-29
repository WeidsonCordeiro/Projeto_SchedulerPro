# Relatórios de produto e implementação

Pasta canónica para entregas por **estágio** (`stage-*`, `STAGE_*`), série **`schedulerpro-*`** (passos numerados, mobile, dashboard, GW, etc.) e snapshots pontuais (qualidade, consolidação de auditoria).

**Índice por tema (vivo):** [`../README.md`](../README.md) — não duplica os ~140 ficheiros aqui.

---

## Onde está cada tipo de documento

| Pasta / ficheiro | Uso |
|------------------|-----|
| **Esta pasta** (`reports/`) | Implementação, validação visual, diagnósticos de estágio, consolidações técnicas |
| [`../audits/`](../audits/) | Auditorias read-only **antes** ou **à parte** da implementação; stubs com link para o canónico |
| [`../tasks/`](../tasks/) | Entregas de tarefa, flakes, CI, roadmaps de execução |
| [`archive/root-stages/`](archive/root-stages/) | Relatórios `STAGE-26`–`31` migrados da raiz do repo (nov 2026) |

### Convenções de nome (legado — não renomear)

| Padrão | Exemplo |
|--------|---------|
| Hífens, maiúsculas (raiz antiga) | `archive/root-stages/STAGE-31-PART-5-…` |
| Underscores | `STAGE_36_PART_4_API_DATE_CONTRACT_AUDIT.md` |
| Minúsculas + hífens | `stage-49-appointments-refactor-audit.md` |
| Série produto | `schedulerpro-dashboard-o5-refresh.md` |

**Novos relatórios:** preferir `stage-{NN}-{slug}.md` ou `schedulerpro-{feature}-{etapa}.md`. Auditorias read-only vão para [`../audits/`](../audits/), não para `*-audit.md` solto aqui.

---

## Linha temporal por estágio (seleção)

| Intervalo | Entrada sugerida |
|-----------|------------------|
| 26–31 (sessão, reports, booking público) | [`archive/root-stages/README.md`](archive/root-stages/README.md) + `STAGE_31_*` nesta pasta |
| 32–36 (convite, preço, timezone, API dates) | `STAGE_32_*`, `STAGE_33`–`STAGE_36_*`, [`stage-32.1-remover-dar-acesso.md`](stage-32.1-remover-dar-acesso.md) |
| 37–51 (UX, calendário, refactor) | `stage-37-*` … `stage-51-*` |
| Dashboard / mobile (step 6.4x) | `schedulerpro-dashboard-*`, `schedulerpro-timezone-picker-*`, `schedulerpro-sidebar-mobile-*`, … |
| Auditoria técnica global | [`schedulerpro-phase-h-final-consolidation.md`](schedulerpro-phase-h-final-consolidation.md) → fases A–G referenciadas lá |

---

## Documentos de referência rápida

| Documento | Notas |
|-----------|--------|
| [`frontend-quality-status-2026-11-16.md`](frontend-quality-status-2026-11-16.md) | Snapshot suite frontend (PRs #139–#142) — histórico |
| [`schedulerpro-phase-h-final-consolidation.md`](schedulerpro-phase-h-final-consolidation.md) | Backlog canónico pós-auditorias globais |
| [`stage-37-frontend-audit-setmore-comparison.md`](stage-37-frontend-audit-setmore-comparison.md) | Benchmark UX frontend |

Para auditorias **recentes** (frontend nov 2026, servidor nov 2026), ver secções em [`../README.md`](../README.md).