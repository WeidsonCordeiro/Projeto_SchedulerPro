import OperationRequest from "../models/OperationRequest.model";
import Company from "../../companies/models/Company.model";
import User from "../../users/models/User.model";
import CompanyService from "../../companies/services/CompanyService";
import SubscriptionService from "./SubscriptionService";
import PlatformAuditService from "./PlatformAuditService";
import OperationalNotificationService from "./OperationalNotificationService";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  OperationRequestStatus,
  OperationRequestType,
  PlatformAuditActorKind,
} from "../../../constants/platform";
import { Role } from "../../../constants/roles";
import Logger from "../../../providers/logger";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";

class OperationRequestService {
  public async listForCompany(companyId: string, tenantCompanyId: string) {
    if (companyId !== tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const requests = await OperationRequest.find({ companyId })
      .sort({ createdAt: -1 })
      .limit(50);

    return requests.map((request) => this.toResponse(request));
  }

  public async create(input: {
    companyId: string;
    tenantCompanyId: string;
    requestedBy: string;
    role: Role;
    type: string;
    reason?: string;
  }) {
    if (input.companyId !== input.tenantCompanyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (input.role !== Role.OWNER) {
      throw new AppError(HttpMessages.USER_NOT_PERMISSION, HttpStatus.FORBIDDEN);
    }

    if (
      input.type !== OperationRequestType.DEACTIVATE &&
      input.type !== OperationRequestType.REACTIVATE
    ) {
      throw new AppError(
        HttpMessages.OPERATION_REQUEST_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const company = await Company.findOne({
      _id: input.companyId,
      deletedAt: null,
    });

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const firstActivationDone =
      await CompanyService.hasCompletedFirstActivationFor(input.companyId);

    if (!firstActivationDone) {
      throw new AppError(
        HttpMessages.COMPANY_FIRST_ACTIVATION_REQUIRED,
        HttpStatus.FORBIDDEN,
      );
    }

    if (
      input.type === OperationRequestType.DEACTIVATE &&
      company.isActive !== true
    ) {
      throw new AppError(
        HttpMessages.OPERATION_REQUEST_INVALID,
        HttpStatus.CONFLICT,
      );
    }

    if (
      input.type === OperationRequestType.REACTIVATE &&
      company.isActive !== false
    ) {
      throw new AppError(
        HttpMessages.OPERATION_REQUEST_INVALID,
        HttpStatus.CONFLICT,
      );
    }

    try {
      const created = await OperationRequest.create({
        companyId: company._id,
        type: input.type,
        status: OperationRequestStatus.PENDING,
        requestedBy: input.requestedBy,
        reason: input.reason?.trim() || null,
      });

      await this.safeAudit({
        actorId: input.requestedBy,
        actorKind: PlatformAuditActorKind.TENANT_USER,
        companyId: input.companyId,
        operation: "OPERATION_REQUEST_SUBMITTED",
        reason: created.reason,
        after: {
          requestId: created._id.toString(),
          type: created.type,
          status: created.status,
        },
      });

      await this.safeNotify(() =>
        OperationalNotificationService.notifyRequestSubmitted({
          companyId: input.companyId,
          requestId: created._id.toString(),
          type: created.type,
        }),
      );

      return this.toResponse(created);
    } catch (error) {
      if (this.isDuplicateKey(error)) {
        throw new AppError(
          HttpMessages.OPERATION_REQUEST_PENDING_EXISTS,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  public async listForPlatform(status?: string) {
    const filter: Record<string, unknown> = {};
    if (status) {
      if (
        status !== OperationRequestStatus.PENDING &&
        status !== OperationRequestStatus.APPROVED &&
        status !== OperationRequestStatus.REJECTED
      ) {
        throw new AppError(
          HttpMessages.OPERATION_REQUEST_STATUS_INVALID,
          HttpStatus.BAD_REQUEST,
        );
      }
      filter.status = status;
    }

    const requests = await OperationRequest.find(filter)
      .sort({ createdAt: -1 })
      .limit(100);

    const companies = await Company.find({
      _id: { $in: requests.map((request) => request.companyId) },
    }).select("name isActive country approvalStatus");

    const owners = await User.find({
      companyId: { $in: requests.map((request) => request.companyId) },
      role: Role.OWNER,
      deletedAt: null,
    }).select("companyId email name");

    const companyById = new Map(
      companies.map((company) => [company._id.toString(), company]),
    );
    const ownerByCompany = new Map(
      owners.map((owner) => [owner.companyId.toString(), owner]),
    );

    return Promise.all(
      requests.map(async (request) => {
        const company = companyById.get(request.companyId.toString());
        const owner = ownerByCompany.get(request.companyId.toString());
        const subscription = await SubscriptionService.findCurrentByCompanyId(
          request.companyId.toString(),
        );

        return {
          ...this.toResponse(request),
          company: company
            ? {
                id: company._id.toString(),
                name: company.name,
                isActive: company.isActive,
                country: company.country ?? null,
                approvalStatus: company.approvalStatus ?? null,
              }
            : null,
          owner: owner
            ? { name: owner.name, email: owner.email }
            : null,
          subscriptionStatus: subscription?.status ?? null,
        };
      }),
    );
  }

  public async approve(
    requestId: string,
    administratorId: string,
    reason?: string,
  ) {
    return this.decide(requestId, administratorId, "approve", reason);
  }

  public async reject(
    requestId: string,
    administratorId: string,
    reason?: string,
  ) {
    return this.decide(requestId, administratorId, "reject", reason);
  }

  private async decide(
    requestId: string,
    administratorId: string,
    action: "approve" | "reject",
    reason?: string,
  ) {
    const decided = await withCompanyLifecycleTransaction(async (session) => {
      const request = await OperationRequest.findById(requestId).session(session);

      if (!request) {
        throw new AppError(
          HttpMessages.OPERATION_REQUEST_NOT_FOUND,
          HttpStatus.NOT_FOUND,
        );
      }

      if (request.status !== OperationRequestStatus.PENDING) {
        throw new AppError(
          HttpMessages.OPERATION_REQUEST_DECISION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      if (action === "approve") {
        const company = await Company.findOne({
          _id: request.companyId,
          deletedAt: null,
        }).session(session);

        if (!company) {
          throw new AppError(
            HttpMessages.COMPANY_NOT_FOUND,
            HttpStatus.NOT_FOUND,
          );
        }

        const deactivateStillValid =
          request.type === OperationRequestType.DEACTIVATE &&
          company.isActive === true;
        const reactivateStillValid =
          request.type === OperationRequestType.REACTIVATE &&
          company.isActive === false;

        if (!deactivateStillValid && !reactivateStillValid) {
          throw new AppError(
            HttpMessages.OPERATION_REQUEST_STALE,
            HttpStatus.CONFLICT,
          );
        }
      }

      const nextStatus =
        action === "approve"
          ? OperationRequestStatus.APPROVED
          : OperationRequestStatus.REJECTED;

      const updated = await OperationRequest.findOneAndUpdate(
        {
          _id: request._id,
          status: OperationRequestStatus.PENDING,
        },
        {
          status: nextStatus,
          decidedBy: administratorId,
          decidedAt: new Date(),
          decisionReason: reason?.trim() || null,
        },
        { session, returnDocument: "after" },
      );

      if (!updated) {
        throw new AppError(
          HttpMessages.OPERATION_REQUEST_DECISION_REFUSED,
          HttpStatus.CONFLICT,
        );
      }

      if (action === "approve") {
        if (updated.type === OperationRequestType.DEACTIVATE) {
          await CompanyService.applyOperationalDeactivation(
            updated.companyId.toString(),
            session,
          );
        } else {
          await CompanyService.applyOperationalReactivation(
            updated.companyId.toString(),
            session,
          );
        }
      }

      return updated;
    });

    await this.safeAudit({
      actorId: administratorId,
      actorKind: PlatformAuditActorKind.PLATFORM_ADMINISTRATOR,
      companyId: decided.companyId.toString(),
      operation:
        action === "approve"
          ? "OPERATION_REQUEST_APPROVED"
          : "OPERATION_REQUEST_REJECTED",
      reason: decided.decisionReason,
      before: { status: OperationRequestStatus.PENDING, type: decided.type },
      after: {
        requestId: decided._id.toString(),
        status: decided.status,
        type: decided.type,
        requestedBy: decided.requestedBy.toString(),
      },
    });

    await this.safeNotify(() =>
      OperationalNotificationService.notifyDecision({
        companyId: decided.companyId.toString(),
        requestId: decided._id.toString(),
        type: decided.type,
        approved: action === "approve",
      }),
    );

    return this.toResponse(decided);
  }

  private toResponse(request: {
    _id: { toString(): string };
    companyId: { toString(): string };
    type: string;
    status: string;
    requestedBy: { toString(): string };
    reason?: string | null;
    decidedBy?: { toString(): string } | null;
    decidedAt?: Date | null;
    decisionReason?: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: request._id.toString(),
      companyId: request.companyId.toString(),
      type: request.type,
      status: request.status,
      requestedBy: request.requestedBy.toString(),
      reason: request.reason ?? null,
      decidedBy: request.decidedBy ? request.decidedBy.toString() : null,
      decidedAt: request.decidedAt ? request.decidedAt.toISOString() : null,
      decisionReason: request.decisionReason ?? null,
      createdAt: request.createdAt.toISOString(),
      updatedAt: request.updatedAt.toISOString(),
    };
  }

  private async safeAudit(
    input: Parameters<typeof PlatformAuditService.record>[0],
  ) {
    try {
      await PlatformAuditService.record(input);
    } catch (error) {
      Logger.error("Falha ao auditar o pedido operacional.", {
        error: error instanceof Error ? error.message : String(error),
        operation: input.operation,
      });
    }
  }

  private async safeNotify(operation: () => Promise<void>) {
    try {
      await operation();
    } catch (error) {
      Logger.error("Falha ao notificar o pedido operacional.", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private isDuplicateKey(error: unknown): boolean {
    return (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      (error as { code?: number }).code === 11000
    );
  }
}

export default new OperationRequestService();
