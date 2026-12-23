import { NextFunction, Request, Response } from "express";

import CompanyRepository from "../modules/companies/repositories/CompanyRepository";
import { AppError } from "../errors/AppError";
import { HttpMessages } from "../constants/http-messages";
import { HttpStatus } from "../constants/http-status";
import { Role } from "../constants/roles";

/**
 * Bloqueia módulos operacionais quando a empresa está desactivada.
 * O OWNER mantém acesso apenas às rotas de consulta/reativação da empresa
 * (essas rotas não montam este middleware).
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
   * mesmo com a empresa operacionalmente inactiva, para acompanhar o
   * pedido de desactivação/reactivação. Os restantes papéis continuam
   * bloqueados. Não abre módulos operacionais.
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
    allowOwnerWhenInactive: boolean,
  ): Promise<void> {
    if (!req.user) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    const company = await CompanyRepository.findById(req.user.companyId);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (company.isActive) {
      next();
      return;
    }

    if (allowOwnerWhenInactive && req.user.role === Role.OWNER) {
      next();
      return;
    }

    throw new AppError(
      HttpMessages.COMPANY_INACTIVE_OPERATION,
      HttpStatus.FORBIDDEN,
    );
  }
}

export default new RequireOperationalCompanyMiddleware();
