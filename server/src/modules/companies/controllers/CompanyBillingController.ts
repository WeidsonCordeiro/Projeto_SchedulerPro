import { Request, Response } from "express";
import PaymentService from "../../platform/services/PaymentService";
import CompanyAccessPolicy from "../../platform/services/CompanyAccessPolicy";
import { Role } from "../../../constants/roles";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { AppError } from "../../../errors/AppError";

class CompanyBillingController {
  public async getAccess(req: Request, res: Response): Promise<Response> {
    const companyId = String(req.params.id);
    if (companyId !== req.user!.companyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "OWNER_ADMIN_READ",
      user: {
        role: req.user!.role as Role,
        emailVerified: true,
      },
    });
    const operational = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
    });

    return ResponseHandler.success(
      res,
      {
        ownerReadAllowed: decision.allowed,
        operationalAllowed: operational.allowed,
        reason: operational.reason,
        reasons: operational.reasons,
        evaluatedAt: operational.evaluatedAt,
      },
      HttpMessages.COMPANY_ACCESS_FOUND,
    );
  }

  public async getBilling(req: Request, res: Response): Promise<Response> {
    const billing = await PaymentService.getBillingForCompany({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
    });
    return ResponseHandler.success(res, billing, HttpMessages.BILLING_FOUND);
  }

  public async listPayments(req: Request, res: Response): Promise<Response> {
    const payments = await PaymentService.listForCompany({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
    });
    return ResponseHandler.success(res, payments, HttpMessages.PAYMENTS_FOUND);
  }

  public async submitPayment(req: Request, res: Response): Promise<Response> {
    const created = await PaymentService.submitByOwner({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
      userId: req.user!.userId,
      role: req.user!.role,
      method: String(req.body.method ?? ""),
      reference:
        typeof req.body.reference === "string" ? req.body.reference : undefined,
      idempotencyKey: String(req.body.idempotencyKey ?? ""),
      currency:
        typeof req.body.currency === "string" ? req.body.currency : undefined,
      amount: typeof req.body.amount === "number" ? req.body.amount : undefined,
    });
    return ResponseHandler.success(
      res,
      created,
      HttpMessages.PAYMENT_SUBMITTED,
      HttpStatus.CREATED,
    );
  }
}

export default new CompanyBillingController();
