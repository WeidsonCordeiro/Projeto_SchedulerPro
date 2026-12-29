import { createHash, randomBytes } from "crypto";

const TOKEN_BYTES = 32;

class PlatformActivationToken {
  public generate(): string {
    return randomBytes(TOKEN_BYTES).toString("base64url");
  }

  public hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}

export default new PlatformActivationToken();
