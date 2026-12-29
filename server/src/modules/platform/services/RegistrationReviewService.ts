import mongoose from "mongoose";
import Company from "../../companies/models/Company.model";
import User from "../../users/models/User.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  CompanyApprovalStatus,
} from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import PlatformAuditService from "./PlatformAuditService";
import PlatformNotificationService from "./PlatformNotificationService";
import TrialStartService from "./TrialStartService";
import SubscriptionService from "./SubscriptionService";
import Logger from "../../../providers/logger";

class RegistrationReviewService {
  public async list(status?: string) {
    const filter: Record<string, unknown> = {
      deletedAt: null,
      country: { $in: ["PT", "BR"] },
      approvalStatus: { $ne: null },
    };

    if (status) {
      filter.approvalStatus = status;
    }

    const companies = await Company.find(filter).sort({ createdAt: -1 }).limit(100);
    const owners = await User.find({
      companyId: { $in: companies.map((company) => company._id) },
      role: Role.OWNER,
      deletedAt: null,
    }).select("companyId email name emailVerified");

    const ownerByCompany = new Map(
      owners.map((owner) => [owner.companyId.toString(), owner]),
    );

    return Promise.all(
      companies.map(async (company) => {
        const owner = ownerByCompany.get(company._id.toString());
        const subscription = await SubscriptionService.findCurrentByCompanyId(
          company._id.toString(),
        );

        return {
          id: company._id.toString(),
          name: company.name,
          country: company.country,
          timezone: company.timezone,
          isActive: company.isActive,
          approvalRequired: company.approvalRequired,
          approvalStatus: company.approvalStatus,
          owner: owner
            ? {
                name: owner.name,
                email: owner.email,
                emailVerified: owner.emailVerified,
              }
            : null,
          trialStartedAt: subscription?.trialStartedAt ?? null,
          trialEndsAt: subscription?.trialEndsAt ?? null,
          trialExtensionDays: subscription?.trialExtensionDays ?? 0,
        };
      }),
    );
  }

  public async approve(
    companyId: string,
    administratorId: string,
    reason?: string,
  ) {
    return this.decide(companyId, administratorId, "approve", reason);
  }

  public async reject(
    companyId: string,
    administratorId: string,
    reason?: string,
  ) {
    return this.decide(companyId, administratorId, "reject", reason);
  }

  public async reconsider(
    companyId: string,
    administratorId: string,
    reason?: string,
  ) {
    return this.decide(companyId, administratorId, "reconsider", reason);
  }

  private async decide(
    companyId: string,
    administratorId: string,
    action: "approve" | "reject" | "reconsider",
    reason?: string,
  ) {
    const session = await mongoose.startSession();
    let previousStatus: CompanyApprovalStatus | null = null;
    let nextStatus: CompanyApprovalStatus | null = null;

    try {
      session.startTransaction();

      const company = await Company.findOne({
        _id: companyId,
        deletedAt: null,
      }).session(session);

      if (!company || !company.approvalStatus) {
        throw new AppError(
          HttpMessages.PLATFORM_REGISTRATION_NOT_FOUND,
          HttpStatus.NOT_FOUND,
        );
      }

      previousStatus = company.approvalStatus ?? null;

      if (action === "approve") {
        if (company.approvalStatus === CompanyApprovalStatus.APPROVED) {
          await session.commitTransaction();
          const trial = await TrialStartService.evaluateAndStart(companyId);
          return { companyId, approvalStatus: company.approvalStatus, trial };
        }
        if (company.approvalStatus !== CompanyApprovalStatus.PENDING) {
          throw new AppError(
            HttpMessages.PLATFORM_REGISTRATION_DECISION_REFUSED,
            HttpStatus.CONFLICT,
          );
        }
        nextStatus = CompanyApprovalStatus.APPROVED;
      }

      if (action === "reject") {
        if (company.approvalStatus === CompanyApprovalStatus.REJECTED) {
          await session.commitTransaction();
          return {
            companyId,
            approvalStatus: company.approvalStatus,
            trial: await TrialStartService.evaluateAndStart(companyId),
          };
        }
        if (company.approvalStatus !== CompanyApprovalStatus.PENDING) {
          throw new AppError(
            HttpMessages.PLATFORM_REGISTRATION_DECISION_REFUSED,
            HttpStatus.CONFLICT,
          );
        }
        nextStatus = CompanyApprovalStatus.REJECTED;
      }

      if (action === "reconsider") {
        if (company.approvalStatus === CompanyApprovalStatus.APPROVED) {
          await session.commitTransaction();
          const trial = await TrialStartService.evaluateAndStart(companyId);
          return { companyId, approvalStatus: company.approvalStatus, trial };
        }
        if (company.approvalStatus !== CompanyApprovalStatus.REJECTED) {
          throw new AppError(
            HttpMessages.PLATFORM_REGISTRATION_DECISION_REFUSED,
            HttpStatus.CONFLICT,
          );
        }
        nextStatus = CompanyApprovalStatus.APPROVED;
      }

      const updated = await Company.updateOne(
        {
          _id: company._id,
          approvalStatus: previousStatus,
        },
        { approvalStatus: nextStatus },
        { session },
      );

      if (updated.modifiedCount !== 1) {
        throw new AppError(
          HttpMessages.PLATFORM_REGISTRATION_DECISION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      await session.commitTransaction();
    } catch (error) {
      await session.abortTransaction();
      if (this.isWriteConflict(error)) {
        throw new AppError(
          HttpMessages.PLATFORM_REGISTRATION_DECISION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    } finally {
      await session.endSession();
    }

    try {
      await PlatformAuditService.record({
        actorId: administratorId,
        companyId,
        operation:
          action === "reject"
            ? "PLATFORM_REGISTRATION_REJECTED"
            : action === "reconsider"
              ? "PLATFORM_REGISTRATION_RECONSIDERED"
              : "PLATFORM_REGISTRATION_APPROVED",
        reason: reason ?? null,
        before: { approvalStatus: previousStatus },
        after: { approvalStatus: nextStatus },
      });
    } catch (error) {
      Logger.error("Falha ao auditar a decisão de registo.", {
        error: error instanceof Error ? error.message : String(error),
        companyId,
        action,
      });
    }

    try {
      await PlatformNotificationService.notifyActiveAdministrators(
        action === "reject"
          ? "REGISTRATION_REJECTED"
          : "REGISTRATION_APPROVED",
        companyId,
      );
    } catch (error) {
      Logger.error("Falha ao notificar a decisão de registo.", {
        error: error instanceof Error ? error.message : String(error),
        companyId,
        action,
      });
    }

    let trial;
    try {
      trial = await TrialStartService.evaluateAndStart(companyId);
    } catch (error) {
      Logger.error("Falha ao avaliar o início do trial após a decisão.", {
        error: error instanceof Error ? error.message : String(error),
        companyId,
        action,
      });
      trial = {
        started: false,
        alreadyStarted: false,
        trialStartedAt: null,
        trialEndsAt: null,
        timezone: null,
        approvalStatus: nextStatus,
        companyActive: false,
      };
    }

    return {
      companyId,
      approvalStatus: nextStatus,
      trial,
    };
  }

  private isWriteConflict(error: unknown): boolean {
    if (typeof error !== "object" || error === null) {
      return false;
    }

    const candidate = error as {
      code?: number;
      message?: string;
      errorLabels?: string[];
    };

    return (
      candidate.code === 112 ||
      candidate.errorLabels?.includes("TransientTransactionError") === true ||
      /Write conflict/i.test(candidate.message ?? "")
    );
  }
}

export default new RegistrationReviewService();
