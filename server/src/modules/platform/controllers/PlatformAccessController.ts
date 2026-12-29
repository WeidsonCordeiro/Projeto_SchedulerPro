import { Request, Response } from "express";
import AdminSuspensionService from "../services/AdminSuspensionService";
import FinancialExceptionService from "../services/FinancialExceptionService";
import CompanyAccessPolicy from "../services/CompanyAccessPolicy";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";

class PlatformAccessController {
  public async listSuspensions(req: Request, res: Response): Promise<Response> {
    const rows = await AdminSuspensionService.listByCompany(
      String(req.params.companyId),
    );
    return ResponseHandler.success(
      res,
      rows,
      HttpMessages.ADMIN_SUSPENSIONS_FOUND,
    );
  }

  public async suspend(req: Request, res: Response): Promise<Response> {
    const created = await AdminSuspensionService.suspend({
      companyId: String(req.params.companyId),
      administratorId: req.platformAdmin!.administratorId,
      reason: String(req.body.reason ?? ""),
    });
    return ResponseHandler.success(
      res,
      created,
      HttpMessages.ADMIN_SUSPENSION_CREATED,
      HttpStatus.CREATED,
    );
  }

  public async lift(req: Request, res: Response): Promise<Response> {
    const lifted = await AdminSuspensionService.lift({
      companyId: String(req.params.companyId),
      administratorId: req.platformAdmin!.administratorId,
      reason: String(req.body.reason ?? ""),
    });
    return ResponseHandler.success(
      res,
      lifted,
      HttpMessages.ADMIN_SUSPENSION_LIFTED,
    );
  }

  public async listExceptions(req: Request, res: Response): Promise<Response> {
    const rows = await FinancialExceptionService.listByCompany(
      String(req.params.companyId),
    );
    return ResponseHandler.success(
      res,
      rows,
      HttpMessages.FINANCIAL_EXCEPTIONS_FOUND,
    );
  }

  public async grantException(req: Request, res: Response): Promise<Response> {
    const created = await FinancialExceptionService.grant({
      companyId: String(req.params.companyId),
      administratorId: req.platformAdmin!.administratorId,
      reason: String(req.body.reason ?? ""),
      days: Number(req.body.days),
    });
    return ResponseHandler.success(
      res,
      created,
      HttpMessages.FINANCIAL_EXCEPTION_CREATED,
      HttpStatus.CREATED,
    );
  }

  public async getAccess(req: Request, res: Response): Promise<Response> {
    const decision = await CompanyAccessPolicy.evaluate({
      companyId: String(req.params.companyId),
      operation: "TENANT_OPERATE",
    });
    return ResponseHandler.success(
      res,
      decision,
      HttpMessages.COMPANY_ACCESS_FOUND,
    );
  }
}

export default new PlatformAccessController();
