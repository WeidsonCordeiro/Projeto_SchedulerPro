/** Redact bearer credentials from URLs before logging. */
export function redactPublicAppointmentToken(value: string): string {
  return value
    .replace(/(\/api\/public\/appointments\/)[^/?\s]+/g, "$1[REDACTED]")
    .replace(/([?&]token=)[^&\s]+/gi, "$1[REDACTED]");
}
