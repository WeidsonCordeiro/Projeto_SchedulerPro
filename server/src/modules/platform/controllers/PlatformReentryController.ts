import { Request, Response } from "express";
import ReentryService from "../services/ReentryService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";

class PlatformReentryController {
  public async list(_req: Request, res: Response): Promise<Response> {
    const rows = await ReentryService.listPendingForPlatform();
    return ResponseHandler.success(
      res,
      rows,
      HttpMessages.REENTRY_REQUESTS_FOUND,
    );
  }

  public async approve(req: Request, res: Response): Promise<Response> {
    const decided = await ReentryService.approve({
      requestId: String(req.params.requestId),
      administratorId: req.platformAdmin!.administratorId,
    });
    return ResponseHandler.success(res, decided, HttpMessages.REENTRY_DECIDED);
  }

  public async reject(req: Request, res: Response): Promise<Response> {
    const decided = await ReentryService.reject({
      requestId: String(req.params.requestId),
      administratorId: req.platformAdmin!.administratorId,
      reason: String(req.body.reason ?? ""),
    });
    return ResponseHandler.success(res, decided, HttpMessages.REENTRY_DECIDED);
  }
}

export default new PlatformReentryController();
