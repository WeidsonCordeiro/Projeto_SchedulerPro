import mongoose from "mongoose";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  PlatformActivationPurpose,
  PlatformAdministratorStatus,
} from "../../../constants/platform";
import PlatformActivationTokenCrypto from "../../../providers/security/PlatformActivationToken";
import PlatformTotpCrypto from "../../../providers/security/PlatformTotpCrypto";
import TotpProvider from "../../../providers/security/TotpProvider";
import PlatformActivationToken from "../models/PlatformActivationToken.model";
import PlatformAdministrator from "../models/PlatformAdministrator.model";
import PlatformAuditService from "./PlatformAuditService";

class PlatformActivationService {
  private async resolveToken(rawToken: string) {
    if (!rawToken?.trim()) {
      throw new AppError(
        HttpMessages.PLATFORM_ACTIVATION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const record = await PlatformActivationToken.findOne({
      tokenHash: PlatformActivationTokenCrypto.hash(rawToken),
      purpose: PlatformActivationPurpose.PLATFORM_MFA_ACTIVATION,
    });

    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new AppError(
        HttpMessages.PLATFORM_ACTIVATION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const administrator = await PlatformAdministrator.findById(
      record.administratorId,
    ).select("+totpSecretEncrypted");

    if (
      !administrator ||
      administrator.status !== PlatformAdministratorStatus.PENDING_MFA
    ) {
      throw new AppError(
        HttpMessages.PLATFORM_ACTIVATION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    return { record, administrator };
  }

  public async begin(rawToken: string): Promise<{
    email: string;
    secret: string;
    otpauthUrl: string;
  }> {
    const { administrator } = await this.resolveToken(rawToken);

    let secret: string;
    if (administrator.totpSecretEncrypted) {
      secret = PlatformTotpCrypto.decrypt(administrator.totpSecretEncrypted);
    } else {
      secret = TotpProvider.generateSecret();
      administrator.totpSecretEncrypted = PlatformTotpCrypto.encrypt(secret);
      await administrator.save();
    }

    return {
      email: administrator.email,
      secret,
      otpauthUrl: TotpProvider.buildOtpAuthUrl(administrator.email, secret),
    };
  }

  public async confirm(rawToken: string, totpCode: string): Promise<void> {
    const { record, administrator } = await this.resolveToken(rawToken);

    if (!administrator.totpSecretEncrypted) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_REQUIRED,
        HttpStatus.BAD_REQUEST,
      );
    }

    const secret = PlatformTotpCrypto.decrypt(administrator.totpSecretEncrypted);
    if (!TotpProvider.verify(secret, totpCode)) {
      throw new AppError(
        HttpMessages.PLATFORM_MFA_INVALID,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const session = await mongoose.startSession();

    try {
      session.startTransaction();

      const consumed = await PlatformActivationToken.findOneAndUpdate(
        {
          _id: record._id,
          usedAt: null,
          expiresAt: { $gt: new Date() },
        },
        { usedAt: new Date() },
        { new: true, session },
      );

      if (!consumed) {
        throw new AppError(
          HttpMessages.PLATFORM_ACTIVATION_INVALID,
          HttpStatus.BAD_REQUEST,
        );
      }

      const activated = await PlatformAdministrator.findOneAndUpdate(
        {
          _id: administrator._id,
          status: PlatformAdministratorStatus.PENDING_MFA,
        },
        { status: PlatformAdministratorStatus.ACTIVE },
        { new: true, session },
      );

      if (!activated) {
        throw new AppError(
          HttpMessages.PLATFORM_ACTIVATION_INVALID,
          HttpStatus.CONFLICT,
        );
      }

      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }

    await PlatformAuditService.record({
      actorId: administrator._id,
      operation: "PLATFORM_MFA_CONFIRMED",
      reason: "Activação MFA do administrador global",
      before: { status: PlatformAdministratorStatus.PENDING_MFA },
      after: { status: PlatformAdministratorStatus.ACTIVE },
    });
  }
}

export default new PlatformActivationService();
