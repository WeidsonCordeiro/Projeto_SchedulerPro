import { Request, Response } from "express";
import SubscriptionCancellationService from "../../platform/services/SubscriptionCancellationService";
import ReentryService from "../../platform/services/ReentryService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";

class CompanyCommercialLifecycleController {
  public async cancel(req: Request, res: Response): Promise<Response> {
    const result = await SubscriptionCancellationService.request({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return ResponseHandler.success(
      res,
      result,
      HttpMessages.SUBSCRIPTION_CANCELLED,
    );
  }

  public async listReentry(req: Request, res: Response): Promise<Response> {
    const rows = await ReentryService.listForCompany({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
    });
    return ResponseHandler.success(
      res,
      rows,
      HttpMessages.REENTRY_REQUESTS_FOUND,
    );
  }

  public async requestReentry(req: Request, res: Response): Promise<Response> {
    const created = await ReentryService.request({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return ResponseHandler.success(
      res,
      created,
      HttpMessages.REENTRY_REQUESTED,
      HttpStatus.CREATED,
    );
  }
}

export default new CompanyCommercialLifecycleController();
