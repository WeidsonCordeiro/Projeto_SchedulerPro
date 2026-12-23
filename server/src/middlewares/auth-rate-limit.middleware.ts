/** Chave por `req.ip`; em produção atrás de proxy use `TRUST_PROXY`. */
import { Request } from "express";
import rateLimit, { ipKeyGenerator } from "express-rate-limit";

import { ResponseHandler } from "../utils/response";
import { HttpMessages } from "../constants/http-messages";
import { HttpStatus } from "../constants/http-status";

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

function resolveClientIp(req: Request): string {
  return req.ip ?? "unknown";
}

export interface AuthRateLimitOptions {
  windowMs?: number;
  limit?: number;
  routeKey: string;
}

export function createAuthRateLimit(options: AuthRateLimitOptions) {
  return rateLimit({
    windowMs: options.windowMs ?? DEFAULT_WINDOW_MS,
    limit: options.limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req: Request) =>
      `${options.routeKey}:${ipKeyGenerator(resolveClientIp(req))}`,
    handler: (_req, res) =>
      ResponseHandler.error(
        res,
        HttpMessages.TOO_MANY_REQUESTS,
        HttpStatus.TOO_MANY_REQUESTS,
      ),
  });
}

export const authLoginRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/login",
  limit: 20,
});

export const authRegisterRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/register",
  limit: 10,
});

export const authForgotPasswordRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/forgot-password",
  limit: 10,
});

export const authResetPasswordRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/reset-password",
  limit: 15,
});

export const authRefreshRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/refresh",
  limit: 60,
});

export const authVerifyEmailRateLimit = createAuthRateLimit({
  routeKey: "GET /auth/verify-email",
  limit: 30,
});

export const authResendVerificationRateLimit = createAuthRateLimit({
  routeKey: "POST /auth/resend-verification",
  limit: 10,
});