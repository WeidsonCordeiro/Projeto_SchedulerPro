import { ClientSession, Types } from "mongoose";
import FinancialException from "../models/FinancialException.model";
import Company from "../../companies/models/Company.model";
import SubscriptionService from "./SubscriptionService";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { FINANCIAL_EXCEPTION_MAX_DAYS } from "../../../constants/platform";
import { addCivilDays } from "../../../utils/civil-time";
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

class FinancialExceptionService {
  public async findValid(
    companyId: string,
    now: Date = new Date(),
    session?: ClientSession,
  ) {
    if (!Types.ObjectId.isValid(companyId)) {
      return null;
    }

    const query = FinancialException.findOne({
      companyId,
      startsAt: { $lte: now },
      expiresAt: { $gt: now },
    }).sort({ expiresAt: -1 });

    if (session) {
      query.session(session);
    }

    return query;
  }

  public async listByCompany(companyId: string) {
    await this.requireCompany(companyId);
    const rows = await FinancialException.find({ companyId }).sort({
      startsAt: -1,
    });
    return rows.map((row) => this.toResponse(row));
  }

  public async grant(input: {
    companyId: string;
    administratorId: string;
    reason: string;
    days: number;
  }) {
    const reason = input.reason.trim();
    if (
      !reason ||
      !Number.isInteger(input.days) ||
      input.days < 1 ||
      input.days > FINANCIAL_EXCEPTION_MAX_DAYS
    ) {
      throw new AppError(
        HttpMessages.FINANCIAL_EXCEPTION_INVALID,
        HttpStatus.BAD_REQUEST,
      );
    }

    const company = await this.requireCompany(input.companyId);
    const subscription = await SubscriptionService.findCurrentByCompanyId(
      input.companyId,
    );
    const timezone = subscription?.timezone || company.timezone;
    const startsAt = new Date();
    const expiresAt = addCivilDays(startsAt, input.days, timezone);

    if (
      subscription?.cancelEffectiveAt &&
      expiresAt.getTime() > subscription.cancelEffectiveAt.getTime()
    ) {
      throw new AppError(
        HttpMessages.FINANCIAL_EXCEPTION_CANCEL_LIMIT,
        HttpStatus.CONFLICT,
      );
    }

    try {
      const created = await withCompanyLifecycleTransaction(async (session) => {
        await Company.updateOne(
          { _id: company._id, deletedAt: null },
          { $currentDate: { updatedAt: true } },
          { session },
        );

        const open = await FinancialException.findOne({
          companyId: company._id,
          closedAt: null,
        }).session(session);

        if (open && open.expiresAt.getTime() > startsAt.getTime()) {
          throw new AppError(
            HttpMessages.FINANCIAL_EXCEPTION_EXISTS,
            HttpStatus.CONFLICT,
          );
        }

        if (open) {
          await FinancialException.updateOne(
            { _id: open._id, closedAt: null },
            { $set: { closedAt: startsAt } },
            { session },
          );
        }

        const [row] = await FinancialException.create(
          [
            {
              companyId: company._id,
              reason,
              actorId: new Types.ObjectId(input.administratorId),
              startsAt,
              expiresAt,
              closedAt: null,
            },
          ],
          { session },
        );

        await PlatformAuditService.record(
          {
            actorId: input.administratorId,
            actorKind: "platform_administrator",
            companyId: input.companyId,
            operation: "PLATFORM_FINANCIAL_EXCEPTION_GRANTED",
            reason,
            after: {
              exceptionId: row._id.toString(),
              startsAt: row.startsAt,
              expiresAt: row.expiresAt,
              days: input.days,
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
          HttpMessages.FINANCIAL_EXCEPTION_EXISTS,
          HttpStatus.CONFLICT,
        );
      }
      throw error;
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

  private toResponse(row: {
    _id: Types.ObjectId;
    companyId: Types.ObjectId;
    reason: string;
    actorId: Types.ObjectId;
    startsAt: Date;
    expiresAt: Date;
  }) {
    const now = Date.now();
    return {
      id: row._id.toString(),
      companyId: row.companyId.toString(),
      reason: row.reason,
      actorId: row.actorId.toString(),
      startsAt: row.startsAt,
      expiresAt: row.expiresAt,
      valid: row.startsAt.getTime() <= now && row.expiresAt.getTime() > now,
    };
  }
}

export default new FinancialExceptionService();
