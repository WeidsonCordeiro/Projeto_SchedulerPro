import { createHmac, randomBytes, timingSafeEqual } from "crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const TOTP_DIGITS = 6;
const TOTP_STEP_SECONDS = 30;
const TOTP_WINDOW = 1;

function encodeBase32(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

function decodeBase32(secret: string): Buffer {
  const normalized = secret.replace(/=+$/g, "").toUpperCase();
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];

  for (const char of normalized) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) {
      throw new Error("Segredo TOTP inválido.");
    }

    value = (value << 5) | index;
    bits += 5;

    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }

  return Buffer.from(bytes);
}

function hotp(secret: Buffer, counter: number): string {
  const counterBuffer = Buffer.alloc(8);
  counterBuffer.writeBigUInt64BE(BigInt(counter));

  const hmac = createHmac("sha1", secret).update(counterBuffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, "0");
}

class TotpProvider {
  public generateSecret(): string {
    return encodeBase32(randomBytes(20));
  }

  public buildOtpAuthUrl(email: string, secret: string): string {
    const label = encodeURIComponent(`SchedulerPro:${email}`);
    const issuer = encodeURIComponent("SchedulerPro");
    return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_STEP_SECONDS}`;
  }

  public generateCode(secret: string, at: Date = new Date()): string {
    const counter = Math.floor(at.getTime() / 1000 / TOTP_STEP_SECONDS);
    return hotp(decodeBase32(secret), counter);
  }

  public verify(secret: string, code: string, at: Date = new Date()): boolean {
    if (!/^\d{6}$/.test(code)) {
      return false;
    }

    const expected = Buffer.from(code);
    const counter = Math.floor(at.getTime() / 1000 / TOTP_STEP_SECONDS);

    for (let offset = -TOTP_WINDOW; offset <= TOTP_WINDOW; offset += 1) {
      const candidate = Buffer.from(hotp(decodeBase32(secret), counter + offset));
      if (
        candidate.length === expected.length &&
        timingSafeEqual(candidate, expected)
      ) {
        return true;
      }
    }

    return false;
  }
}

export default new TotpProvider();
