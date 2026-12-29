import { NextFunction, Request, Response } from "express";

import { AppError } from "../errors/AppError";
import { HttpMessages } from "../constants/http-messages";
import { HttpStatus } from "../constants/http-status";
import { Role } from "../constants/roles";
import { assertCompanyAccess } from "../modules/platform/services/assertCompanyAccess";

/**
 * Bloqueia módulos operacionais pela CompanyAccessPolicy.
 * O OWNER mantém acesso apenas às rotas de consulta administrativa.
 */
class RequireOperationalCompanyMiddleware {
  public requireOperationalCompany = async (
    req: Request,
    _: Response,
    next: NextFunction,
  ): Promise<void> => {
    await this.assertCompanyAccess(req, next, false);
  };

  /**
   * Excepção estreita: o OWNER consulta e gere as próprias notificações
   * mesmo com a empresa bloqueada. Os restantes papéis continuam
   * sujeitos a TENANT_OPERATE.
   */
  public requireOperationalCompanyOrOwner = async (
    req: Request,
    _: Response,
    next: NextFunction,
  ): Promise<void> => {
    await this.assertCompanyAccess(req, next, true);
  };

  private async assertCompanyAccess(
    req: Request,
    next: NextFunction,
    allowOwnerWhenBlocked: boolean,
  ): Promise<void> {
    if (!req.user) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    const ownerRead =
      allowOwnerWhenBlocked && req.user.role === Role.OWNER;

    await assertCompanyAccess({
      companyId: req.user.companyId,
      operation: ownerRead ? "OWNER_ADMIN_READ" : "TENANT_OPERATE",
      user: {
        role: req.user.role as Role,
      },
      deniedMessage: HttpMessages.COMPANY_INACTIVE_OPERATION,
      deniedStatus: HttpStatus.FORBIDDEN,
    });

    next();
  }
}

export default new RequireOperationalCompanyMiddleware();
