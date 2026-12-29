import { NextFunction, Request, Response } from "express";
import CookieProvider from "../providers/security/CookieProvider";
import PlatformJwtProvider from "../providers/security/PlatformJwtProvider";
import { AppError } from "../errors/AppError";
import { HttpMessages } from "../constants/http-messages";
import { HttpStatus } from "../constants/http-status";
import { TokenType } from "../constants/token-type";
import { PlatformAdministratorStatus } from "../constants/platform";
import PlatformAdministrator from "../modules/platform/models/PlatformAdministrator.model";
import PlatformSessionService from "../modules/platform/services/PlatformSessionService";

class RequirePlatformAdminMiddleware {
  public requirePlatformAdmin = async (
    req: Request,
    _: Response,
    next: NextFunction,
  ): Promise<void> => {
    const token = CookieProvider.getPlatformAccessToken(req);

    if (!token) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    const payload = PlatformJwtProvider.verifyAccessToken(token);

    if (
      payload.type !== TokenType.PLATFORM_ACCESS ||
      !payload.administratorId ||
      !payload.sessionId
    ) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.UNAUTHORIZED);
    }

    await PlatformSessionService.validate(
      payload.sessionId,
      payload.administratorId,
    );

    const administrator = await PlatformAdministrator.findById(
      payload.administratorId,
    );

    if (!administrator) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    if (administrator.status !== PlatformAdministratorStatus.ACTIVE) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_REQUIRED,
        HttpStatus.FORBIDDEN,
      );
    }

    await PlatformSessionService.touch(payload.sessionId);

    req.platformAdmin = {
      administratorId: administrator._id.toString(),
      sessionId: payload.sessionId,
      permissions: administrator.permissions,
    };

    next();
  };

  public requirePermission(permission: string) {
    return (req: Request, _: Response, next: NextFunction): void => {
      if (!req.platformAdmin?.permissions.includes(permission)) {
        throw new AppError(
          HttpMessages.USER_NOT_PERMISSION,
          HttpStatus.FORBIDDEN,
        );
      }
      next();
    };
  }
}

export default new RequirePlatformAdminMiddleware();
