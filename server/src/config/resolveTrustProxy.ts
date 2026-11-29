/**
 * Interpreta TRUST_PROXY para `app.set("trust proxy", …)`.
 * @see https://expressjs.com/en/guide/behind-proxies.html
 */
export type TrustProxySetting = boolean | number | string;

export function resolveTrustProxy(
  raw: string | undefined,
): TrustProxySetting | false {
  const value = raw?.trim();

  if (!value) {
    return false;
  }

  if (value === "false" || value === "0") {
    return false;
  }

  if (value === "true") {
    return true;
  }

  const hops = Number(value);
  if (Number.isInteger(hops) && hops > 0) {
    return hops;
  }

  if (
    value === "loopback" ||
    value === "linklocal" ||
    value === "uniquelocal"
  ) {
    return value;
  }

  return false;
}

export function shouldEnableTrustProxy(
  raw: string | undefined,
): raw is string {
  return resolveTrustProxy(raw) !== false;
}