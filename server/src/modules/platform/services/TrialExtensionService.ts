import mongoose, { Types } from "mongoose";
import Subscription from "../models/Subscription.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { SubscriptionStatus } from "../../../constants/platform";
import {
  addCivilDays,
  TRIAL_EXTENSION_MAX_DAYS_PER_GRANT,
  TRIAL_EXTENSION_MAX_DAYS_TOTAL,
} from "../../../utils/civil-time";
import PlatformAuditService from "./PlatformAuditService";

class TrialExtensionService {
  public async extend(input: {
    companyId: string;
    administratorId: string;
    days: number;
    reason: string;
  }) {
    const reason = input.reason.trim();
    if (
      !Number.isInteger(input.days) ||
      input.days < 1 ||
      input.days > TRIAL_EXTENSION_MAX_DAYS_PER_GRANT ||
      !reason
    ) {
      throw new AppError(
        HttpMessages.PLATFORM_TRIAL_EXTENSION_REFUSED,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (await this.hasConfirmedPayment(input.companyId)) {
      throw new AppError(
        HttpMessages.PLATFORM_TRIAL_EXTENSION_REFUSED,
        HttpStatus.CONFLICT,
      );
    }

    const session = await mongoose.startSession();
    let previousEndsAt: Date | null = null;
    let nextEndsAt: Date | null = null;
    let accumulated = 0;

    try {
      session.startTransaction();

      const subscription = await Subscription.findOne({
        companyId: input.companyId,
        status: SubscriptionStatus.TRIALING,
      }).session(session);

      if (!subscription?.trialStartedAt || !subscription.trialEndsAt) {
        throw new AppError(
          HttpMessages.PLATFORM_TRIAL_EXTENSION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      const currentDays = subscription.trialExtensionDays ?? 0;
      if (currentDays + input.days > TRIAL_EXTENSION_MAX_DAYS_TOTAL) {
        throw new AppError(
          HttpMessages.PLATFORM_TRIAL_EXTENSION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      previousEndsAt = subscription.trialEndsAt;
      nextEndsAt = addCivilDays(
        subscription.trialEndsAt,
        input.days,
        subscription.timezone,
      );
      accumulated = currentDays + input.days;

      const updated = await Subscription.findOneAndUpdate(
        {
          _id: subscription._id,
          status: SubscriptionStatus.TRIALING,
          trialExtensionDays: currentDays,
        },
        {
          trialEndsAt: nextEndsAt,
          trialExtensionDays: accumulated,
          $push: {
            trialExtensions: {
              days: input.days,
              reason,
              administratorId: new Types.ObjectId(input.administratorId),
              extendedAt: new Date(),
              previousTrialEndsAt: previousEndsAt,
              newTrialEndsAt: nextEndsAt,
            },
          },
        },
        { session, returnDocument: "after" },
      );

      if (!updated) {
        throw new AppError(
          HttpMessages.PLATFORM_TRIAL_EXTENSION_REFUSED,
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
      actorId: input.administratorId,
      companyId: input.companyId,
      operation: "PLATFORM_TRIAL_EXTENDED",
      reason,
      before: { trialEndsAt: previousEndsAt },
      after: { trialEndsAt: nextEndsAt, trialExtensionDays: accumulated },
    });

    return {
      companyId: input.companyId,
      trialEndsAt: nextEndsAt,
      trialExtensionDays: accumulated,
    };
  }

  /**
   * A Fase 4 introduz pagamentos confirmados. Até lá não existe
   * modelo Payment, pelo que nenhum pagamento confirmado pode existir.
   */
  private async hasConfirmedPayment(_companyId: string): Promise<boolean> {
    return false;
  }
}

export default new TrialExtensionService();
