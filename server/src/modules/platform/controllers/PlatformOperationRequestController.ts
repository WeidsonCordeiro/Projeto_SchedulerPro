import { Request, Response } from "express";
import OperationRequestService from "../services/OperationRequestService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";

class PlatformOperationRequestController {
  public async list(req: Request, res: Response): Promise<Response> {
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const requests = await OperationRequestService.listForPlatform(status);
    return ResponseHandler.success(
      res,
      requests,
      HttpMessages.OPERATION_REQUESTS_FOUND,
    );
  }

  public async approve(req: Request, res: Response): Promise<Response> {
    const result = await OperationRequestService.approve(
      String(req.params.requestId),
      req.platformAdmin!.administratorId,
      typeof req.body?.reason === "string" ? req.body.reason : undefined,
    );
    return ResponseHandler.success(
      res,
      result,
      HttpMessages.OPERATION_REQUEST_DECIDED,
    );
  }

  public async reject(req: Request, res: Response): Promise<Response> {
    const result = await OperationRequestService.reject(
      String(req.params.requestId),
      req.platformAdmin!.administratorId,
      typeof req.body?.reason === "string" ? req.body.reason : undefined,
    );
    return ResponseHandler.success(
      res,
      result,
      HttpMessages.OPERATION_REQUEST_DECIDED,
    );
  }
}

export default new PlatformOperationRequestController();
