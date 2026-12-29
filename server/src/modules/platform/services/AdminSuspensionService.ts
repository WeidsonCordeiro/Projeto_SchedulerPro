import { ClientSession, Types } from "mongoose";
import AdminSuspension from "../models/AdminSuspension.model";
import Company from "../../companies/models/Company.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";
import PlatformAuditService from "./PlatformAuditService";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: number }).code === 11000
  );
}

class AdminSuspensionService {
  public async findActive(
    companyId: string,
    now: Date = new Date(),
    session?: ClientSession,
  ) {
    if (!Types.ObjectId.isValid(companyId)) {
      return null;
    }

    const query = AdminSuspension.findOne({
      companyId,
      startedAt: { $lte: now },
      $or: [{ endedAt: null }, { endedAt: { $gt: now } }],
    });

    if (session) {
      query.session(session);
    }

    return query;
  }

  public async listByCompany(companyId: string) {
    await this.requireCompany(companyId);
    const rows = await AdminSuspension.find({ companyId }).sort({
      startedAt: -1,
    });
    return rows.map((row) => this.toResponse(row));
  }

  public async suspend(input: {
    companyId: string;
    administratorId: string;
    reason: string;
  }) {
    const reason = input.reason.trim();
    if (!reason) {
      throw new AppError(
        HttpMessages.ADMIN_SUSPENSION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const company = await this.requireCompany(input.companyId);
    const startedAt = new Date();

    try {
      const created = await withCompanyLifecycleTransaction(async (session) => {
        await Company.updateOne(
          { _id: company._id, deletedAt: null },
          { $currentDate: { updatedAt: true } },
          { session },
        );

        const active = await AdminSuspension.findOne({
          companyId: company._id,
          endedAt: null,
        }).session(session);
        if (active) {
          throw new AppError(
            HttpMessages.ADMIN_SUSPENSION_EXISTS,
            HttpStatus.CONFLICT,
          );
        }

        const [row] = await AdminSuspension.create(
          [
            {
              companyId: company._id,
              reason,
              actorId: new Types.ObjectId(input.administratorId),
              startedAt,
              endedAt: null,
            },
          ],
          { session },
        );

        await PlatformAuditService.record(
          {
            actorId: input.administratorId,
            actorKind: "platform_administrator",
            companyId: input.companyId,
            operation: "PLATFORM_COMPANY_SUSPENDED",
            reason,
            after: {
              suspensionId: row._id.toString(),
              startedAt: row.startedAt,
            },
          },
          session,
        );

        return row;
      });

      return this.toResponse(created);
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      if (isDuplicateKeyError(error)) {
        throw new AppError(
          HttpMessages.ADMIN_SUSPENSION_EXISTS,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
    }
  }

  public async lift(input: {
    companyId: string;
    administratorId: string;
    reason: string;
  }) {
    const reason = input.reason.trim();
    if (!reason) {
      throw new AppError(
        HttpMessages.ADMIN_SUSPENSION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.requireCompany(input.companyId);
    const endedAt = new Date();

    const updated = await withCompanyLifecycleTransaction(async (session) => {
      await Company.updateOne(
        { _id: input.companyId, deletedAt: null },
        { $currentDate: { updatedAt: true } },
        { session },
      );

      const active = await AdminSuspension.findOneAndUpdate(
        { companyId: input.companyId, endedAt: null },
        {
          endedAt,
          endedBy: new Types.ObjectId(input.administratorId),
          endReason: reason,
        },
        { session, returnDocument: "after" },
      );
      if (!active) {
        throw new AppError(
          HttpMessages.ADMIN_SUSPENSION_NOT_FOUND,
          HttpStatus.CONFLICT,
        );
      }

      await PlatformAuditService.record(
        {
          actorId: input.administratorId,
          actorKind: "platform_administrator",
          companyId: input.companyId,
          operation: "PLATFORM_COMPANY_REACTIVATED",
          reason,
          before: { suspensionId: active._id.toString(), endedAt: null },
          after: { suspensionId: active._id.toString(), endedAt: active.endedAt },
        },
        session,
      );

      return active;
    });

    return this.toResponse(updated);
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

  private toResponse(row: {
    _id: Types.ObjectId;
    companyId: Types.ObjectId;
    reason: string;
    actorId: Types.ObjectId;
    startedAt: Date;
    endedAt?: Date | null;
    endedBy?: Types.ObjectId | null;
    endReason?: string | null;
  }) {
    return {
      id: row._id.toString(),
      companyId: row.companyId.toString(),
      reason: row.reason,
      actorId: row.actorId.toString(),
      startedAt: row.startedAt,
      endedAt: row.endedAt ?? null,
      endedBy: row.endedBy?.toString() ?? null,
      endReason: row.endReason ?? null,
      active: row.endedAt == null,
    };
  }
}

export default new AdminSuspensionService();
