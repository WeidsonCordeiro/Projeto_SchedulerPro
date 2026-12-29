import { Request, Response } from "express";
import PlatformAuthService from "../services/PlatformAuthService";
import PlatformActivationService from "../services/PlatformActivationService";
import PlatformSettingsService from "../services/PlatformSettingsService";
import CookieProvider from "../../../providers/security/CookieProvider";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";

class PlatformAuthController {
  public async beginActivation(req: Request, res: Response): Promise<Response> {
    const result = await PlatformActivationService.begin(
      String(req.body.token ?? ""),
    );
    return ResponseHandler.success(res, result);
  }

  public async confirmActivation(
    req: Request,
    res: Response,
  ): Promise<Response> {
    await PlatformActivationService.confirm(
      String(req.body.token ?? ""),
      String(req.body.totpCode ?? ""),
    );
    return ResponseHandler.success(res, { status: "active" });
  }

  public async login(req: Request, res: Response): Promise<Response> {
    const result = await PlatformAuthService.login(req.body);
    CookieProvider.setPlatformAccessToken(res, result.tokens.accessToken);
    CookieProvider.setPlatformRefreshToken(res, result.tokens.refreshToken);
    return ResponseHandler.success(res, result.administrator);
  }

  public async refresh(req: Request, res: Response): Promise<Response> {
    const tokens = await PlatformAuthService.refresh(
      CookieProvider.getPlatformRefreshToken(req),
    );
    CookieProvider.setPlatformAccessToken(res, tokens.accessToken);
    CookieProvider.setPlatformRefreshToken(res, tokens.refreshToken);
    return ResponseHandler.success(res, { refreshed: true });
  }

  public async logout(req: Request, res: Response): Promise<Response> {
    await PlatformAuthService.logout(req.platformAdmin?.sessionId);
    CookieProvider.clearPlatformAuth(res);
    return ResponseHandler.success(res, null, HttpMessages.LOGOUT_SUCCESS);
  }

  public async me(req: Request, res: Response): Promise<Response> {
    const administrator = await PlatformAuthService.me(
      req.platformAdmin!.administratorId,
    );
    return ResponseHandler.success(res, administrator);
  }

  public async settings(_req: Request, res: Response): Promise<Response> {
    const settings = await PlatformSettingsService.getOrCreate();
    return ResponseHandler.success(res, {
      requireCompanyApproval: settings.requireCompanyApproval,
    });
  }
}

export default new PlatformAuthController();
