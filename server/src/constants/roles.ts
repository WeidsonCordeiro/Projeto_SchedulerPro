/**
 * ==========================================================
 * Arquivo: roles.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Definir todos os papéis (Roles) do sistema.
 *
 * Roles representam QUEM é o usuário.
 *
 * Permissões representam O QUE ele pode fazer.
 *
 * Exemplo:
 *
 * Role:
 * OWNER
 *
 * Permissões:
 * USER_CREATE
 * USER_UPDATE
 * SERVICE_DELETE
 *
 * ==========================================================
 */

export enum Role {
  OWNER = "OWNER",
  ADMIN = "ADMIN",
  MANAGER = "MANAGER",
  EMPLOYEE = "EMPLOYEE",
  CLIENT = "CLIENT",
}

/**
 * Ordem hierárquica.
 *
 * Utilizada futuramente pelo RBAC.
 */

export const RoleHierarchy: Record<Role, number> = {
  [Role.OWNER]: 100,
  [Role.ADMIN]: 90,
  [Role.MANAGER]: 70,
  [Role.EMPLOYEE]: 40,
  [Role.CLIENT]: 10,
};

export function canAssignRole(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === Role.CLIENT) return false;
  return RoleHierarchy[actorRole] >= RoleHierarchy[targetRole];
}

/**
 * O actor só pode gerir contas de hierarquia **estritamente inferior**.
 * Contas CLIENT são geridas pelo fluxo de convite, não por /users.
 */
export function canManageUser(actorRole: Role, targetRole: Role): boolean {
  if (actorRole === Role.CLIENT || targetRole === Role.CLIENT) {
    return false;
  }
  return RoleHierarchy[actorRole] > RoleHierarchy[targetRole];
}
