/** Tentativas falhadas antes de bloquear a conta. */
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;

/** Duração do bloqueio após exceder tentativas (ms). */
export const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;