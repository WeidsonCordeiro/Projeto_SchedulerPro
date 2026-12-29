import { ClientSession, Types } from "mongoose";
import Company from "../../companies/models/Company.model";
import ReentryRequest, {
  ReentryRequestDocument,
  ReentryRequestStatus,
} from "../models/ReentryRequest.model";
import Subscription from "../models/Subscription.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  CommercialCountry,
  PriceKind,
  SubscriptionStatus,
} from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import { currencyForCountry } from "./commercial-market";
import PlatformAuditService from "./PlatformAuditService";
import PriceBookService from "./PriceBookService";
import SubscriptionService from "./SubscriptionService";

const REENTRY_DECISION_CONFLICT = "REENTRY_DECISION_CONFLICT";

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

function decisionConflictError(): AppError {
  return new AppError(
    HttpMessages.REENTRY_DECISION_REFUSED,
    HttpStatus.CONFLICT,
    undefined,
    REENTRY_DECISION_CONFLICT,
  );
}

function isConcurrentDecisionConflict(error: unknown): boolean {
  return (
    isDuplicateKey(error) ||
    (error instanceof AppError && error.code === REENTRY_DECISION_CONFLICT)
  );
}

function toResponse(row: ReentryRequestDocument) {
  return {
    id: row._id.toString(),
    companyId: row.companyId.toString(),
    requestedBy: row.requestedBy.toString(),
    status: row.status,
    decidedBy: row.decidedBy?.toString() ?? null,
    decidedAt: row.decidedAt ?? null,
    decisionReason: row.decisionReason ?? null,
    newSubscriptionId: row.newSubscriptionId?.toString() ?? null,
    createdAt: row.createdAt,
  };
}

class ReentryService {
  public async listForCompany(input: {
    companyId: string;
    tenantCompanyId: string;
  }) {
    if (input.companyId !== input.tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    const rows = await ReentryRequest.find({ companyId: input.companyId }).sort({
      createdAt: -1,
    });
    return rows.map((row) => toResponse(row));
  }

  public async listPendingForPlatform() {
    const rows = await ReentryRequest.find({
      status: ReentryRequestStatus.PENDING,
    }).sort({ createdAt: 1 });
    const companies = await Company.find({
      _id: { $in: rows.map((row) => row.companyId) },
      deletedAt: null,
    }).select("name country");
    const companyById = new Map(
      companies.map((company) => [company._id.toString(), company]),
    );
    return rows.map((row) => {
      const company = companyById.get(row.companyId.toString());
      return {
        ...toResponse(row),
        companyName: company?.name ?? null,
        country: company?.country ?? null,
      };
    });
  }

  public async request(input: {
    companyId: string;
    tenantCompanyId: string;
    userId: string;
    role: string;
  }) {
    if (input.companyId !== input.tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (input.role !== Role.OWNER) {
      throw new AppError(HttpMessages.USER_NOT_PERMISSION, HttpStatus.FORBIDDEN);
    }

    const company = await this.requireCompany(input.companyId);

    try {
      const created = await withCompanyLifecycleTransaction(async (session) => {
        const locked = await CompanyRepository.touchAccessSerialization(
          company._id,
          session,
        );
        if (!locked) {
          throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
        }

        await this.assertReentryEligible(input.companyId, session);

        const pending = await ReentryRequest.findOne({
          companyId: company._id,
          status: ReentryRequestStatus.PENDING,
        }).session(session);
        if (pending) {
          return pending;
        }

        const [row] = await ReentryRequest.create(
          [
            {
              companyId: company._id,
              requestedBy: new Types.ObjectId(input.userId),
              status: ReentryRequestStatus.PENDING,
            },
          ],
          { session },
        );

        await PlatformAuditService.record(
          {
            actorId: input.userId,
            actorKind: "tenant_user",
            companyId: input.companyId,
            operation: "PLATFORM_REENTRY_REQUESTED",
            after: { requestId: row._id.toString(), status: row.status },
          },
          session,
        );

        return row;
      });

      return toResponse(created);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (isDuplicateKey(error)) {
        const pending = await ReentryRequest.findOne({
          companyId: input.companyId,
          status: ReentryRequestStatus.PENDING,
        });
        if (pending) {
          return toResponse(pending);
        }
        throw new AppError(
          HttpMessages.REENTRY_PENDING_EXISTS,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  public async approve(input: { requestId: string; administratorId: string }) {
    return this.decide(input.requestId, input.administratorId, "approve");
  }

  public async reject(input: {
    requestId: string;
    administratorId: string;
    reason: string;
  }) {
    const reason = input.reason.trim();
    if (!reason) {
      throw new AppError(HttpMessages.REENTRY_INVALID, HttpStatus.BAD_REQUEST);
    }
    return this.decide(input.requestId, input.administratorId, "reject", reason);
  }

  private async decide(
    requestId: string,
    administratorId: string,
    action: "approve" | "reject",
    reason?: string,
  ) {
    if (!Types.ObjectId.isValid(requestId)) {
      throw new AppError(HttpMessages.REENTRY_DECISION_REFUSED, HttpStatus.NOT_FOUND);
    }

    const existing = await ReentryRequest.findById(requestId);
    if (!existing) {
      throw new AppError(HttpMessages.REENTRY_DECISION_REFUSED, HttpStatus.NOT_FOUND);
    }

    try {
      const decided = await withCompanyLifecycleTransaction(async (session) => {
        const locked = await CompanyRepository.touchAccessSerialization(
          existing.companyId,
          session,
        );
        if (!locked) {
          throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
        }

        const request = await ReentryRequest.findOne({
          _id: existing._id,
          status: ReentryRequestStatus.PENDING,
        }).session(session);
        if (!request) {
          const current = await ReentryRequest.findById(existing._id).session(
            session,
          );
          return this.resolvePersistedDecision(current, action);
        }

        if (action === "reject") {
          const rejected = await ReentryRequest.findOneAndUpdate(
            { _id: request._id, status: ReentryRequestStatus.PENDING },
            {
              status: ReentryRequestStatus.REJECTED,
              decidedBy: new Types.ObjectId(administratorId),
              decidedAt: new Date(),
              decisionReason: reason,
            },
            { session, returnDocument: "after" },
          );
          if (!rejected) {
            throw decisionConflictError();
          }
          await PlatformAuditService.record(
            {
              actorId: administratorId,
              actorKind: "platform_administrator",
              companyId: rejected.companyId.toString(),
              operation: "PLATFORM_REENTRY_REJECTED",
              reason,
              after: { requestId: rejected._id.toString(), status: rejected.status },
            },
            session,
          );
          return rejected;
        }

        try {
          await this.assertReentryEligible(request.companyId.toString(), session);
        } catch (error) {
          const current = await ReentryRequest.findById(request._id).session(
            session,
          );
          if (current && current.status !== ReentryRequestStatus.PENDING) {
            return this.resolvePersistedDecision(current, action);
          }
          throw error;
        }
        const company = await Company.findOne({
          _id: request.companyId,
          deletedAt: null,
        }).session(session);
        if (!company?.country) {
          throw new AppError(
            HttpMessages.COMMERCIAL_DATA_MISSING,
            HttpStatus.CONFLICT,
          );
        }

        const price = await PriceBookService.findActiveByCountry(
          company.country as CommercialCountry,
          session,
        );
        if (!price) {
          const current = await ReentryRequest.findById(request._id).session(
            session,
          );
          if (current && current.status !== ReentryRequestStatus.PENDING) {
            return this.resolvePersistedDecision(current, action);
          }
          throw new AppError(
            HttpMessages.PRICE_BOOK_UNAVAILABLE,
            HttpStatus.CONFLICT,
          );
        }

        const [created] = await Subscription.create(
          [
            {
              companyId: company._id,
              status: SubscriptionStatus.PAST_DUE,
              timezone: company.timezone,
              country: company.country,
              currency: currencyForCountry(company.country),
              agreedAmount: price.standardAmount,
              priceKind: PriceKind.STANDARD,
              founder: false,
              founderEligible: false,
              trialExtensionDays: 0,
              trialExtensions: [],
            },
          ],
          { session },
        );

        const approved = await ReentryRequest.findOneAndUpdate(
          { _id: request._id, status: ReentryRequestStatus.PENDING },
          {
            status: ReentryRequestStatus.APPROVED,
            decidedBy: new Types.ObjectId(administratorId),
            decidedAt: new Date(),
            newSubscriptionId: created._id,
          },
          { session, returnDocument: "after" },
        );
        if (!approved) {
          throw decisionConflictError();
        }

        await PlatformAuditService.record(
          {
            actorId: administratorId,
            actorKind: "platform_administrator",
            companyId: company._id.toString(),
            operation: "PLATFORM_REENTRY_APPROVED",
            after: {
              requestId: approved._id.toString(),
              subscriptionId: created._id.toString(),
              agreedAmount: created.agreedAmount,
              priceKind: created.priceKind,
              founder: created.founder,
            },
          },
          session,
        );

        return approved;
      });

      return toResponse(decided);
    } catch (error) {
      const reconciled = await this.reconcileConcurrentDecision(
        requestId,
        action,
        error,
      );
      if (reconciled) {
        return toResponse(reconciled);
      }
      throw error;
    }
  }

  private resolvePersistedDecision(
    current: ReentryRequestDocument | null,
    action: "approve" | "reject",
  ): ReentryRequestDocument {
    if (!current) {
      throw new AppError(
        HttpMessages.REENTRY_DECISION_REFUSED,
        HttpStatus.NOT_FOUND,
      );
    }
    if (current.status === ReentryRequestStatus.PENDING) {
      throw decisionConflictError();
    }

    const expected =
      action === "approve"
        ? ReentryRequestStatus.APPROVED
        : ReentryRequestStatus.REJECTED;
    if (current.status === expected) {
      return current;
    }

    throw decisionConflictError();
  }

  private async reconcileConcurrentDecision(
    requestId: string,
    action: "approve" | "reject",
    error: unknown,
  ): Promise<ReentryRequestDocument | null> {
    if (!isConcurrentDecisionConflict(error)) {
      return null;
    }

    const current = await ReentryRequest.findById(requestId);
    if (!current) {
      return null;
    }

    const expected =
      action === "approve"
        ? ReentryRequestStatus.APPROVED
        : ReentryRequestStatus.REJECTED;
    if (current.status === expected) {
      return current;
    }

    if (current.status !== ReentryRequestStatus.PENDING) {
      throw decisionConflictError();
    }

    if (isDuplicateKey(error)) {
      throw decisionConflictError();
    }

    return null;
  }

  private async assertReentryEligible(companyId: string, session: ClientSession) {
    const current = await SubscriptionService.findCurrentByCompanyId(
      companyId,
      session,
    );
    if (current) {
      await SubscriptionService.evaluateAndPersistStatus(
        current,
        new Date(),
        session,
      );
    }

    const stillCurrent = await SubscriptionService.findCurrentByCompanyId(
      companyId,
      session,
    );
    if (stillCurrent) {
      throw new AppError(HttpMessages.REENTRY_NOT_AVAILABLE, HttpStatus.CONFLICT);
    }

    const cancelled = await SubscriptionService.findLatestCancelled(
      companyId,
      session,
    );
    if (!cancelled) {
      throw new AppError(HttpMessages.REENTRY_NOT_AVAILABLE, HttpStatus.CONFLICT);
    }
  }

  private async requireCompany(companyId: string) {
    if (!Types.ObjectId.isValid(companyId)) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    const company = await Company.findOne({ _id: companyId, deletedAt: null });
    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    return company;
  }
}

export default new ReentryService();
