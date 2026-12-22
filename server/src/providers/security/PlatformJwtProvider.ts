import jwt, {
  JsonWebTokenError,
  NotBeforeError,
  SignOptions,
  TokenExpiredError,
} from "jsonwebtoken";

import { env } from "../../config/env";
import { AppError } from "../../errors/AppError";
import { HttpMessages } from "../../constants/http-messages";
import { HttpStatus } from "../../constants/http-status";
import { TokenType } from "../../constants/token-type";

export interface PlatformJwtPayload {
  administratorId: string;
  type: TokenType.PLATFORM_ACCESS | TokenType.PLATFORM_REFRESH;
  sessionId: string;
}

class PlatformJwtProvider {
  private sign(
    payload: PlatformJwtPayload,
    secret: string,
    expiresIn: string,
  ): string {
    return jwt.sign(payload, secret, {
      expiresIn,
    } as SignOptions);
  }

  private verify(token: string, secret: string): PlatformJwtPayload {
    try {
      return jwt.verify(token, secret) as PlatformJwtPayload;
    } catch (error) {
      if (error instanceof TokenExpiredError) {
        throw new AppError(HttpMessages.TOKEN_EXPIRED, HttpStatus.UNAUTHORIZED);
      }

      if (
        error instanceof JsonWebTokenError ||
        error instanceof NotBeforeError
      ) {
        throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.UNAUTHORIZED);
      }

      throw error;
    }
  }

  public generateAccessToken(
    payload: Omit<PlatformJwtPayload, "type">,
  ): string {
    return this.sign(
      { ...payload, type: TokenType.PLATFORM_ACCESS },
      env.jwt.PLATFORM_JWT_SECRET,
      env.jwt.PLATFORM_JWT_EXPIRES_IN,
    );
  }

  public generateRefreshToken(
    payload: Omit<PlatformJwtPayload, "type">,
  ): string {
    return this.sign(
      { ...payload, type: TokenType.PLATFORM_REFRESH },
      env.jwt.PLATFORM_REFRESH_SECRET,
      env.jwt.PLATFORM_REFRESH_EXPIRES_IN,
    );
  }

  public verifyAccessToken(token: string): PlatformJwtPayload {
    return this.verify(token, env.jwt.PLATFORM_JWT_SECRET);
  }

  public verifyRefreshToken(token: string): PlatformJwtPayload {
    return this.verify(token, env.jwt.PLATFORM_REFRESH_SECRET);
  }
}

export default new PlatformJwtProvider();
