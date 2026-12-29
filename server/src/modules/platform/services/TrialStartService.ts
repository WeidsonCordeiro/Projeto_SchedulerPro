import mongoose from "mongoose";
import Company from "../../companies/models/Company.model";
import User from "../../users/models/User.model";
import Subscription from "../models/Subscription.model";
import SubscriptionService from "./SubscriptionService";
import {
  CompanyApprovalStatus,
  SubscriptionStatus,
} from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import { computeTrialEndsAt } from "../../../utils/civil-time";

export interface TrialStartResult {
  started: boolean;
  alreadyStarted: boolean;
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  timezone: string | null;
  approvalStatus: string | null;
  companyActive: boolean;
}

class TrialStartService {
  public async evaluateAndStart(companyId: string): Promise<TrialStartResult> {
    const session = await mongoose.startSession();

    try {
      session.startTransaction();

      const company = await Company.findOne({
        _id: companyId,
        deletedAt: null,
      }).session(session);

      if (!company) {
        await session.abortTransaction();
        return this.emptyResult();
      }

      const current = await SubscriptionService.findCurrentByCompanyId(
        company._id.toString(),
        session,
      );

      if (current?.trialStartedAt) {
        await session.commitTransaction();
        return this.existingTrialResult(company, current);
      }

      const cancelledHistory = await Subscription.exists({
        companyId: company._id,
        status: SubscriptionStatus.CANCELLED,
      }).session(session);
      if (cancelledHistory || current?.founderEligible === false) {
        await session.commitTransaction();
        return {
          started: false,
          alreadyStarted: false,
          trialStartedAt: current?.trialStartedAt ?? null,
          trialEndsAt: current?.trialEndsAt ?? null,
          timezone: company.timezone,
          approvalStatus: company.approvalStatus ?? null,
          companyActive: company.isActive,
        };
      }

      const owner = await User.findOne({
        companyId: company._id,
        role: Role.OWNER,
        deletedAt: null,
      }).session(session);

      const eligible = this.isEligible(company, owner?.emailVerified === true);

      if (!eligible) {
        await session.commitTransaction();
        return {
          started: false,
          alreadyStarted: false,
          trialStartedAt: null,
          trialEndsAt: null,
          timezone: company.timezone,
          approvalStatus: company.approvalStatus ?? null,
          companyActive: company.isActive,
        };
      }

      const startedAt = new Date();
      const endsAt = computeTrialEndsAt(startedAt, company.timezone);

      try {
        if (current) {
          current.status = SubscriptionStatus.TRIALING;
          current.timezone = company.timezone;
          current.country = company.country ?? current.country;
          current.trialStartedAt = startedAt;
          current.trialEndsAt = endsAt;
          await current.save({ session });
        } else {
          await Subscription.create(
            [
              {
                companyId: company._id,
                status: SubscriptionStatus.TRIALING,
                timezone: company.timezone,
                country: company.country ?? null,
                trialStartedAt: startedAt,
                trialEndsAt: endsAt,
                founder: false,
                trialExtensionDays: 0,
                trialExtensions: [],
              },
            ],
            { session },
          );
        }
      } catch (error) {
        if (this.isDuplicateKey(error)) {
          await session.abortTransaction();
          return this.resolveExistingTrial(company._id.toString());
        }
        throw error;
      }

      company.isActive = true;
      await company.save({ session });
      await session.commitTransaction();

      return {
        started: true,
        alreadyStarted: false,
        trialStartedAt: startedAt,
        trialEndsAt: endsAt,
        timezone: company.timezone,
        approvalStatus: company.approvalStatus ?? null,
        companyActive: true,
      };
    } catch (error) {
      if (session.inTransaction()) {
        await session.abortTransaction();
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  private async resolveExistingTrial(
    companyId: string,
  ): Promise<TrialStartResult> {
    const existing = await SubscriptionService.findCurrentByCompanyId(companyId);
    const refreshed = await Company.findById(companyId);

    if (!refreshed) {
      return this.emptyResult();
    }

    if (existing?.trialStartedAt) {
      return this.existingTrialResult(refreshed, existing);
    }

    return {
      started: false,
      alreadyStarted: false,
      trialStartedAt: existing?.trialStartedAt ?? null,
      trialEndsAt: existing?.trialEndsAt ?? null,
      timezone: existing?.timezone ?? refreshed.timezone,
      approvalStatus: refreshed.approvalStatus ?? null,
      companyActive: refreshed.isActive,
    };
  }

  private existingTrialResult(
    company: {
      approvalStatus?: string | null;
      isActive: boolean;
      timezone: string;
    },
    subscription: {
      trialStartedAt?: Date | null;
      trialEndsAt?: Date | null;
      timezone: string;
    },
  ): TrialStartResult {
    return {
      started: false,
      alreadyStarted: Boolean(subscription.trialStartedAt),
      trialStartedAt: subscription.trialStartedAt ?? null,
      trialEndsAt: subscription.trialEndsAt ?? null,
      timezone: subscription.timezone ?? company.timezone,
      approvalStatus: company.approvalStatus ?? null,
      companyActive: company.isActive,
    };
  }

  private isEligible(
    company: {
      country?: string | null;
      approvalRequired?: boolean | null;
      approvalStatus?: string | null;
    },
    ownerEmailVerified: boolean,
  ): boolean {
    if (!company.country || company.approvalRequired == null || !company.approvalStatus) {
      return false;
    }

    if (!ownerEmailVerified) {
      return false;
    }

    if (company.approvalStatus === CompanyApprovalStatus.REJECTED) {
      return false;
    }

    if (company.approvalStatus === CompanyApprovalStatus.PENDING) {
      return false;
    }

    return (
      company.approvalStatus === CompanyApprovalStatus.APPROVED ||
      company.approvalStatus === CompanyApprovalStatus.NOT_REQUIRED
    );
  }

  private isDuplicateKey(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    );
  }

  private emptyResult(): TrialStartResult {
    return {
      started: false,
      alreadyStarted: false,
      trialStartedAt: null,
      trialEndsAt: null,
      timezone: null,
      approvalStatus: null,
      companyActive: false,
    };
  }
}

export default new TrialStartService();
