import { Types } from "mongoose";
import { AppError } from "../../../errors/AppError";
import { HttpStatus } from "../../../constants/http-status";
import {
  CURRENT_SUBSCRIPTION_STATUSES,
  SubscriptionStatus,
} from "../../../constants/platform";
import Subscription, {
  SubscriptionDocument,
} from "../models/Subscription.model";

class SubscriptionService {
  public async findCurrentByCompanyId(
    companyId: string,
  ): Promise<SubscriptionDocument | null> {
    if (!Types.ObjectId.isValid(companyId)) {
      return null;
    }

    return Subscription.findOne({
      companyId,
      status: { $in: CURRENT_SUBSCRIPTION_STATUSES },
    });
  }

  public async createCurrent(input: {
    companyId: string;
    status: SubscriptionStatus;
    timezone: string;
  }): Promise<SubscriptionDocument> {
    try {
      return await Subscription.create({
        companyId: input.companyId,
        status: input.status,
        timezone: input.timezone,
        founder: false,
      });
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: number }).code === 11000
      ) {
        throw new AppError(
          "Já existe uma assinatura vigente para esta empresa.",
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }
}

export default new SubscriptionService();
