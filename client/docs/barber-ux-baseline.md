# Baseline UX — barbeiro (tablet)

Referência antes das melhorias de operação no painel e na vista Dia.

| Fluxo | Caminho | Toques aproximados |
| ----- | ------- | ------------------ |
| Ver agenda do dia | Permanecer em `/` (painel) | 0 após login |
| Confirmar cliente | Painel → Abrir agenda → Lista → linha → Confirmar | 4–5 |
| Concluir (confirmado) | Mesmo até Lista → Concluir | ~4 |
| Concluir (agendado) | Lista → Confirmar → Concluir | 2 na linha + navegação |

**Dispositivo de referência:** tablet (768–1024px), papel `EMPLOYEE`.

**Meta pós-melhorias:** confirmar/concluir a partir do painel ou da vista Dia de hoje em 1–2 toques, com destaque do próximo cliente e atualização ao voltar à aba.

**Multitenant e dispositivos:** as regras aplicam-se a todas as empresas (escopo `companyId` + role no backend). Na UI, quem tem `canStatus` (OWNER, ADMIN, MANAGER, EMPLOYEE) vê a mesma agenda operacional na vista Dia em qualquer largura de ecrã; CLIENT/portal não é afectado.