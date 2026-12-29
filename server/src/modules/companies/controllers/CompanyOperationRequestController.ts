import { Request, Response } from "express";
import OperationRequestService from "../../platform/services/OperationRequestService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";

class CompanyOperationRequestController {
  public async list(req: Request, res: Response): Promise<Response> {
    const requests = await OperationRequestService.listForCompany(
      String(req.params.id),
      req.user!.companyId,
    );
    return ResponseHandler.success(
      res,
      requests,
      HttpMessages.OPERATION_REQUESTS_FOUND,
    );
  }

  public async create(req: Request, res: Response): Promise<Response> {
    const created = await OperationRequestService.create({
      companyId: String(req.params.id),
      tenantCompanyId: req.user!.companyId,
      requestedBy: req.user!.userId,
      role: req.user!.role,
      type: String(req.body.type ?? ""),
      reason: typeof req.body.reason === "string" ? req.body.reason : undefined,
    });
    return ResponseHandler.success(
      res,
      created,
      HttpMessages.OPERATION_REQUEST_CREATED,
      HttpStatus.CREATED,
    );
  }
}

export default new CompanyOperationRequestController();
