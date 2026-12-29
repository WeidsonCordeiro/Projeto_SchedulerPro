import mongoose from "mongoose";
import { env } from "../../../config/env";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  ALL_PLATFORM_PERMISSIONS,
  PLATFORM_ACTIVATION_TOKEN_TTL_MS,
  PlatformActivationPurpose,
  PlatformAdministratorStatus,
} from "../../../constants/platform";
import PasswordProvider from "../../../providers/security/PasswordProvider";
import PlatformActivationTokenCrypto from "../../../providers/security/PlatformActivationToken";
import ResendProvider from "../../../providers/mail/ResendProvider";
import { platformActivationTemplate } from "../../../providers/mail/templates/platform-activation.template";
import Logger from "../../../providers/logger";
import PlatformAdministrator from "../models/PlatformAdministrator.model";
import PlatformActivationToken from "../models/PlatformActivationToken.model";
import PlatformInitialAdmin from "../models/PlatformInitialAdmin.model";
import PlatformAuditService from "./PlatformAuditService";
import PlatformSettingsService from "./PlatformSettingsService";

class PlatformInitialAdminService {
  public async runFromEnv(): Promise<void> {
    const email = env.platform.INITIAL_ADMIN_EMAIL.trim().toLowerCase();
    const secret = env.platform.INITIAL_ADMIN_SECRET;
    const password = env.platform.INITIAL_ADMIN_PASSWORD;

    if (!email || !secret || !password) {
      throw new AppError(
        HttpMessages.PLATFORM_INITIAL_ADMIN_REFUSED,
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.run({ email, secret, password });
  }

  public async reissueFromEnv(): Promise<void> {
    const secret = env.platform.INITIAL_ADMIN_SECRET;

    if (!secret) {
      throw new AppError(
        HttpMessages.PLATFORM_ACTIVATION_REISSUE_REFUSED,
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.reissue({ secret });
  }

  public async run(input: {
    email: string;
    secret: string;
    password: string;
  }): Promise<{ administratorId: string; activationToken: string }> {
    if (input.secret !== env.platform.INITIAL_ADMIN_SECRET) {
      throw new AppError(
        HttpMessages.PLATFORM_INITIAL_ADMIN_REFUSED,
        HttpStatus.FORBIDDEN,
      );
    }

    if (input.password.length < 8) {
      throw new AppError(
        HttpMessages.PLATFORM_INITIAL_ADMIN_REFUSED,
        HttpStatus.BAD_REQUEST,
      );
    }

    await PlatformSettingsService.getOrCreate();
    await this.syncIndexes();

    const session = await mongoose.startSession();
    let administratorId = "";
    let activationToken = "";

    try {
      session.startTransaction();

      const existingAdmin = await PlatformAdministrator.findOne().session(
        session,
      );
      const initialAdmin = await PlatformInitialAdmin.findOne({
        key: "global",
      }).session(session);

      if (existingAdmin || initialAdmin?.consumedAt) {
        throw new AppError(
          HttpMessages.PLATFORM_INITIAL_ADMIN_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      const passwordHash = await PasswordProvider.hash(input.password);
      const [administrator] = await PlatformAdministrator.create(
        [
          {
            email: input.email.trim().toLowerCase(),
            passwordHash,
            status: PlatformAdministratorStatus.PENDING_MFA,
            permissions: ALL_PLATFORM_PERMISSIONS,
          },
        ],
        { session },
      );

      activationToken = PlatformActivationTokenCrypto.generate();
      await PlatformActivationToken.create(
        [
          {
            administratorId: administrator._id,
            tokenHash: PlatformActivationTokenCrypto.hash(activationToken),
            purpose: PlatformActivationPurpose.PLATFORM_MFA_ACTIVATION,
            expiresAt: new Date(Date.now() + PLATFORM_ACTIVATION_TOKEN_TTL_MS),
          },
        ],
        { session },
      );

      await PlatformInitialAdmin.findOneAndUpdate(
        { key: "global" },
        {
          key: "global",
          consumedAt: new Date(),
          administratorId: administrator._id,
        },
        { upsert: true, session, new: true },
      );

      await session.commitTransaction();
      administratorId = administrator._id.toString();
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }

    await PlatformAuditService.record({
      actorId: administratorId,
      operation: "PLATFORM_INITIAL_ADMIN_CREATED",
      reason: "Criação do primeiro administrador global",
      after: { status: PlatformAdministratorStatus.PENDING_MFA },
    });

    await this.deliverActivationEmail(
      input.email.trim().toLowerCase(),
      activationToken,
      HttpMessages.PLATFORM_ACTIVATION_EMAIL_FAILED,
    );

    return { administratorId, activationToken };
  }

  public async reissue(input: {
    secret: string;
  }): Promise<{ administratorId: string; activationToken: string }> {
    if (input.secret !== env.platform.INITIAL_ADMIN_SECRET) {
      throw new AppError(
        HttpMessages.PLATFORM_ACTIVATION_REISSUE_REFUSED,
        HttpStatus.FORBIDDEN,
      );
    }

    await this.syncIndexes();

    const session = await mongoose.startSession();
    let administratorId = "";
    let administratorEmail = "";
    let activationToken = "";

    try {
      session.startTransaction();

      const initialAdmin = await PlatformInitialAdmin.findOne({
        key: "global",
      }).session(session);
      const administrators = await PlatformAdministrator.find().session(session);

      if (
        !initialAdmin?.consumedAt ||
        !initialAdmin.administratorId ||
        administrators.length !== 1
      ) {
        throw new AppError(
          HttpMessages.PLATFORM_ACTIVATION_REISSUE_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      const administrator = administrators[0];

      if (
        administrator._id.toString() !==
          initialAdmin.administratorId.toString() ||
        administrator.status !== PlatformAdministratorStatus.PENDING_MFA
      ) {
        throw new AppError(
          HttpMessages.PLATFORM_ACTIVATION_REISSUE_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      await PlatformActivationToken.updateMany(
        {
          administratorId: administrator._id,
          usedAt: null,
        },
        { usedAt: new Date() },
        { session },
      );

      activationToken = PlatformActivationTokenCrypto.generate();
      await PlatformActivationToken.create(
        [
          {
            administratorId: administrator._id,
            tokenHash: PlatformActivationTokenCrypto.hash(activationToken),
            purpose: PlatformActivationPurpose.PLATFORM_MFA_ACTIVATION,
            expiresAt: new Date(Date.now() + PLATFORM_ACTIVATION_TOKEN_TTL_MS),
          },
        ],
        { session },
      );

      await session.commitTransaction();
      administratorId = administrator._id.toString();
      administratorEmail = administrator.email;
    } catch (error) {
      await session.abortTransaction();
      throw error;
    } finally {
      await session.endSession();
    }

    await PlatformAuditService.record({
      actorId: administratorId,
      operation: "PLATFORM_ACTIVATION_REISSUED",
      reason: "Reemissão do token de activação do administrador global",
      after: { status: PlatformAdministratorStatus.PENDING_MFA },
    });

    await this.deliverActivationEmail(
      administratorEmail,
      activationToken,
      HttpMessages.PLATFORM_ACTIVATION_REISSUE_EMAIL_FAILED,
    );

    return { administratorId, activationToken };
  }

  private async syncIndexes(): Promise<void> {
    await Promise.all([
      PlatformAdministrator.syncIndexes(),
      PlatformActivationToken.syncIndexes(),
      PlatformInitialAdmin.syncIndexes(),
    ]);
  }

  private async deliverActivationEmail(
    email: string,
    activationToken: string,
    failureMessage: string,
  ): Promise<void> {
    const activationUrl = `${env.frontend.FRONTEND_URL}/platform/activate?token=${activationToken}`;

    try {
      await ResendProvider.send({
        to: email,
        subject: "Activação do administrador global do SchedulerPro",
        html: platformActivationTemplate({
          activationUrl,
          activationToken,
        }),
      });
    } catch (error) {
      Logger.error("Falha ao enviar e-mail de activação do administrador.", {
        error: error instanceof Error ? error.message : String(error),
      });
      throw new AppError(failureMessage, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}

export default new PlatformInitialAdminService();
