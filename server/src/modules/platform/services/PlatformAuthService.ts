import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { TokenType } from "../../../constants/token-type";
import { PlatformAdministratorStatus } from "../../../constants/platform";
import PasswordProvider from "../../../providers/security/PasswordProvider";
import PlatformJwtProvider from "../../../providers/security/PlatformJwtProvider";
import PlatformTotpCrypto from "../../../providers/security/PlatformTotpCrypto";
import TotpProvider from "../../../providers/security/TotpProvider";
import PlatformAdministrator from "../models/PlatformAdministrator.model";
import PlatformSessionService from "./PlatformSessionService";
import PlatformAuditService from "./PlatformAuditService";

class PlatformAuthService {
  public async login(input: {
    email: string;
    password: string;
    totpCode: string;
  }) {
    const administrator = await PlatformAdministrator.findOne({
      email: input.email.trim().toLowerCase(),
    }).select("+passwordHash +totpSecretEncrypted");

    if (!administrator) {
      throw new AppError(
        HttpMessages.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const passwordOk = await PasswordProvider.compare(
      input.password,
      administrator.passwordHash,
    );

    if (!passwordOk) {
      throw new AppError(
        HttpMessages.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (administrator.status === PlatformAdministratorStatus.DISABLED) {
      throw new AppError(
        HttpMessages.PLATFORM_ADMIN_DISABLED,
        HttpStatus.FORBIDDEN,
      );
    }

    if (administrator.status !== PlatformAdministratorStatus.ACTIVE) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_REQUIRED,
        HttpStatus.FORBIDDEN,
      );
    }

    if (!administrator.totpSecretEncrypted) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_REQUIRED,
        HttpStatus.FORBIDDEN,
      );
    }

    const secret = PlatformTotpCrypto.decrypt(administrator.totpSecretEncrypted);
    if (!TotpProvider.verify(secret, input.totpCode)) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_INVALID,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const session = await PlatformSessionService.start(
      administrator._id.toString(),
    );

    await PlatformAuditService.record({
      actorId: administrator._id,
      operation: "PLATFORM_LOGIN",
      after: { sessionId: session._id.toString() },
    });

    return {
      administrator: {
        id: administrator._id.toString(),
        email: administrator.email,
        status: administrator.status,
        permissions: administrator.permissions,
      },
      tokens: {
        accessToken: PlatformJwtProvider.generateAccessToken({
          administratorId: administrator._id.toString(),
          sessionId: session._id.toString(),
        }),
        refreshToken: PlatformJwtProvider.generateRefreshToken({
          administratorId: administrator._id.toString(),
          sessionId: session._id.toString(),
        }),
      },
    };
  }

  public async refresh(refreshToken: string | null) {
    if (!refreshToken) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    const payload = PlatformJwtProvider.verifyRefreshToken(refreshToken);

    if (payload.type !== TokenType.PLATFORM_REFRESH) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.UNAUTHORIZED);
    }

    await PlatformSessionService.validate(
      payload.sessionId,
      payload.administratorId,
    );

    const administrator = await PlatformAdministrator.findById(
      payload.administratorId,
    );

    if (
      !administrator ||
      administrator.status !== PlatformAdministratorStatus.ACTIVE
    ) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    return {
      accessToken: PlatformJwtProvider.generateAccessToken({
        administratorId: administrator._id.toString(),
        sessionId: payload.sessionId,
      }),
      refreshToken: PlatformJwtProvider.generateRefreshToken({
        administratorId: administrator._id.toString(),
        sessionId: payload.sessionId,
      }),
    };
  }

  public async logout(sessionId?: string): Promise<void> {
    await PlatformSessionService.revoke(sessionId);
  }

  public async me(administratorId: string) {
    const administrator = await PlatformAdministrator.findById(administratorId);

    if (!administrator) {
      throw new AppError(HttpMessages.UNAUTHORIZED, HttpStatus.UNAUTHORIZED);
    }

    return {
      id: administrator._id.toString(),
      email: administrator.email,
      status: administrator.status,
      permissions: administrator.permissions,
    };
  }
}

export default new PlatformAuthService();
