/**
 * ==========================================================
 * Arquivo: AuthController.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Receber as requisições HTTP relacionadas à autenticação.
 *
 * O Controller não possui regra de negócio.
 *
 * Responsabilidades:
 *
 * • Receber Request
 * • Chamar o AuthService
 * • Configurar cookies
 * • Retornar Response
 *
 * ==========================================================
 */

import { Request, Response } from "express";
import AuthService from "../services/AuthService";
import CookieProvider from "../../../providers/security/CookieProvider";
import { ResponseHandler } from "../../../utils/response";
import { AppError } from "../../../errors/AppError";
import { HttpStatus } from "../../../constants/http-status";
import { HttpMessages } from "../../../constants/http-messages";

class AuthController {
  /**
   * ======================================================
   * Registro de uma nova empresa e usuário OWNER.
   * ======================================================
   */
  public async register(req: Request, res: Response): Promise<Response> {
    const result = await AuthService.register(req.body);

    return ResponseHandler.success(
      res,
      result,
      HttpMessages.REGISTER_PENDING_EMAIL,
      HttpStatus.CREATED,
    );
  }

  /**
   * ======================================================
   * Login do usuário.
   * ======================================================
   */
  public async login(req: Request, res: Response): Promise<Response> {
    const result = await AuthService.login(req.body);

    CookieProvider.setAccessToken(res, result.tokens.accessToken);

    CookieProvider.setRefreshToken(res, result.tokens.refreshToken);

    return ResponseHandler.success(res, {
      ...result.user,
      mustChangePassword: result.mustChangePassword,
    });
  }

  /**
   * ======================================================
   * Usuário autenticado.
   * ======================================================
   */
  public async me(req: Request, res: Response): Promise<Response> {
    const user = await AuthService.me(req.user!.userId);

    return ResponseHandler.success(res, user);
  }

  /**
   * ======================================================
   * Atualiza os tokens de autenticação.
   * ======================================================
   */
  public async refresh(req: Request, res: Response): Promise<Response> {
    const refreshToken = CookieProvider.getRefreshToken(req);

    if (!refreshToken) {
      throw new AppError(
        HttpMessages.INVALID_REFRESH_TOKEN,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const result = await AuthService.refresh(refreshToken);

    CookieProvider.setAccessToken(res, result.tokens.accessToken);

    CookieProvider.setRefreshToken(res, result.tokens.refreshToken);

    return ResponseHandler.success(res, {
      ...result.user,
      mustChangePassword: result.mustChangePassword,
    }, HttpMessages.SUCCESS);
  }

  /**
   * ======================================================
   * Realiza o logout do usuário.
   * ======================================================
   */
  public async logout(req: Request, res: Response): Promise<Response> {
    await AuthService.logout(req.user?.sessionId);

    CookieProvider.clearAuth(res);

    return ResponseHandler.success(res, null, HttpMessages.LOGOUT_SUCCESS);
  }

  /**
   * ==========================================================
   * Solicita a recuperação da palavra-passe.
   * ==========================================================
   */
  public async forgotPassword(req: Request, res: Response): Promise<Response> {
    await AuthService.forgotPassword(req.body.email);

    return ResponseHandler.success(
      res,
      null,
      "Se o email existir, será enviado um email com instruções para redefinir a palavra-passe.",
    );
  }

  /**
   * ==========================================================
   * Redefine a palavra-passe do utilizador.
   * ==========================================================
   */
  public async resetPassword(req: Request, res: Response): Promise<Response> {
    const { token, password } = req.body;

    await AuthService.resetPassword(token, password);

    return ResponseHandler.success(
      res,
      null,
      "Palavra-passe alterada com sucesso.",
    );
  }

  /**
   * ======================================================
   * Verifica o e-mail de um utilizador.
   * ======================================================
   */
  public async verifyEmail(req: Request, res: Response): Promise<Response> {
    const result = await AuthService.verifyEmail(req.query.token as string);

    return ResponseHandler.success(res, result, "E-mail verificado com sucesso.");
  }

  public async resendVerification(
    req: Request,
    res: Response,
  ): Promise<Response> {
    await AuthService.resendVerification(req.body.email);

    return ResponseHandler.success(res, null, HttpMessages.RESEND_VERIFICATION);
  }
}

export default new AuthController();
