import { ClientSession } from "mongoose";
import PriceBook, { PriceBookDocument } from "../models/PriceBook.model";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import {
  CommercialCountry,
  CommercialCurrency,
  INITIAL_FOUNDER_AMOUNT,
  INITIAL_STANDARD_AMOUNT,
  PLAN_CODE_BARBEARIA,
} from "../../../constants/platform";
import { currencyForCountry, isValidCommercialAmount } from "./commercial-market";
import PlatformAuditService from "./PlatformAuditService";
import { withCompanyLifecycleTransaction } from "../../companies/services/company-lifecycle-transaction";
import Logger from "../../../providers/logger";

const INITIAL_ROWS: Array<{
  country: CommercialCountry;
  currency: CommercialCurrency;
}> = [
  { country: CommercialCountry.PT, currency: CommercialCurrency.EUR },
  { country: CommercialCountry.BR, currency: CommercialCurrency.BRL },
];

class PriceBookService {
  public async ensureInitialCatalog(): Promise<void> {
    for (const row of INITIAL_ROWS) {
      const existing = await PriceBook.findOne({
        planCode: PLAN_CODE_BARBEARIA,
        country: row.country,
      });
      if (existing) {
        continue;
      }

      try {
        await PriceBook.create({
          planCode: PLAN_CODE_BARBEARIA,
          country: row.country,
          currency: row.currency,
          founderAmount: INITIAL_FOUNDER_AMOUNT,
          standardAmount: INITIAL_STANDARD_AMOUNT,
          active: true,
          validFrom: new Date(),
          reason: "Tabela inicial aprovada.",
        });
      } catch (error) {
        if (!this.isDuplicateKey(error)) {
          throw error;
        }
      }
    }
  }

  public async listActive(): Promise<PriceBookDocument[]> {
    await this.ensureInitialCatalog();
    return PriceBook.find({
      planCode: PLAN_CODE_BARBEARIA,
      active: true,
    }).sort({ country: 1 });
  }

  public async listHistory(): Promise<PriceBookDocument[]> {
    await this.ensureInitialCatalog();
    return PriceBook.find({ planCode: PLAN_CODE_BARBEARIA }).sort({
      country: 1,
      validFrom: -1,
    });
  }

  public async findActiveByCountry(
    country: CommercialCountry,
    session?: ClientSession,
  ): Promise<PriceBookDocument | null> {
    await this.ensureInitialCatalog();
    const query = PriceBook.findOne({
      planCode: PLAN_CODE_BARBEARIA,
      country,
      active: true,
    });
    if (session) {
      query.session(session);
    }
    return query;
  }

  public async assertActivePriceForCountry(
    country: CommercialCountry,
  ): Promise<void> {
    const price = await this.findActiveByCountry(country);
    if (!price) {
      throw new AppError(
        HttpMessages.PRICE_BOOK_UNAVAILABLE,
        HttpStatus.CONFLICT,
      );
    }
  }

  public async updateActivePrice(input: {
    country: string;
    founderAmount: number;
    standardAmount: number;
    administratorId: string;
    reason: string;
  }): Promise<PriceBookDocument> {
    const reason = input.reason.trim();
    const currency = currencyForCountry(input.country);
    if (
      (input.country !== CommercialCountry.PT &&
        input.country !== CommercialCountry.BR) ||
      !currency ||
      !reason ||
      !isValidCommercialAmount(input.founderAmount) ||
      !isValidCommercialAmount(input.standardAmount)
    ) {
      throw new AppError(HttpMessages.PRICE_BOOK_INVALID, HttpStatus.BAD_REQUEST);
    }

    const country = input.country;
    await this.ensureInitialCatalog();

    const result = await withCompanyLifecycleTransaction(async (session) => {
      const current = await PriceBook.findOne({
        planCode: PLAN_CODE_BARBEARIA,
        country,
        active: true,
      }).session(session);

      const now = new Date();
      if (current) {
        const deactivated = await PriceBook.findOneAndUpdate(
          {
            _id: current._id,
            active: true,
          },
          {
            active: false,
            validTo: now,
          },
          { session, returnDocument: "after" },
        );
        if (!deactivated) {
          throw new AppError(
            HttpMessages.PRICE_BOOK_INVALID,
            HttpStatus.CONFLICT,
          );
        }
      }

      const created = await PriceBook.create(
        [
          {
            planCode: PLAN_CODE_BARBEARIA,
            country,
            currency,
            founderAmount: input.founderAmount,
            standardAmount: input.standardAmount,
            active: true,
            validFrom: now,
            updatedBy: input.administratorId,
            reason,
          },
        ],
        { session },
      );

      return {
        created: created[0],
        previous: current,
      };
    });

    try {
      await PlatformAuditService.record({
        actorId: input.administratorId,
        actorKind: "platform_administrator",
        operation: "PLATFORM_PRICE_BOOK_UPDATED",
        reason,
        before: result.previous
          ? {
              country: result.previous.country,
              founderAmount: result.previous.founderAmount,
              standardAmount: result.previous.standardAmount,
            }
          : null,
        after: {
          country: result.created.country,
          founderAmount: result.created.founderAmount,
          standardAmount: result.created.standardAmount,
        },
      });
    } catch (error) {
      Logger.error("Falha ao auditar alteração da tabela de preços.", {
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return result.created;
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

export default new PriceBookService();
