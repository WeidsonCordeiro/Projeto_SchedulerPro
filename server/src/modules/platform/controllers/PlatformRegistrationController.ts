import { Request, Response } from "express";
import RegistrationReviewService from "../services/RegistrationReviewService";
import TrialExtensionService from "../services/TrialExtensionService";
import PlatformSettingsService from "../services/PlatformSettingsService";
import PlatformAuditService from "../services/PlatformAuditService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";

class PlatformRegistrationController {
  public async list(req: Request, res: Response): Promise<Response> {
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const registrations = await RegistrationReviewService.list(status);
    return ResponseHandler.success(res, registrations);
  }

  public async approve(req: Request, res: Response): Promise<Response> {
    const result = await RegistrationReviewService.approve(
      String(req.params.companyId),
      req.platformAdmin!.administratorId,
      typeof req.body?.reason === "string" ? req.body.reason : undefined,
    );
    return ResponseHandler.success(res, result, HttpMessages.UPDATED);
  }

  public async reject(req: Request, res: Response): Promise<Response> {
    const result = await RegistrationReviewService.reject(
      String(req.params.companyId),
      req.platformAdmin!.administratorId,
      typeof req.body?.reason === "string" ? req.body.reason : undefined,
    );
    return ResponseHandler.success(res, result, HttpMessages.UPDATED);
  }

  public async reconsider(req: Request, res: Response): Promise<Response> {
    const result = await RegistrationReviewService.reconsider(
      String(req.params.companyId),
      req.platformAdmin!.administratorId,
      typeof req.body?.reason === "string" ? req.body.reason : undefined,
    );
    return ResponseHandler.success(res, result, HttpMessages.UPDATED);
  }

  public async extendTrial(req: Request, res: Response): Promise<Response> {
    const result = await TrialExtensionService.extend({
      companyId: String(req.params.companyId),
      administratorId: req.platformAdmin!.administratorId,
      days: Number(req.body.days),
      reason: String(req.body.reason ?? ""),
    });
    return ResponseHandler.success(res, result, HttpMessages.UPDATED);
  }

  public async updateSettings(req: Request, res: Response): Promise<Response> {
    const previous = await PlatformSettingsService.getOrCreate();
    const updated = await PlatformSettingsService.updateRequireCompanyApproval(
      Boolean(req.body.requireCompanyApproval),
    );

    await PlatformAuditService.record({
      actorId: req.platformAdmin!.administratorId,
      operation: "PLATFORM_SETTINGS_UPDATED",
      before: { requireCompanyApproval: previous.requireCompanyApproval },
      after: { requireCompanyApproval: updated.requireCompanyApproval },
    });

    return ResponseHandler.success(res, {
      requireCompanyApproval: updated.requireCompanyApproval,
    });
  }
}

export default new PlatformRegistrationController();
