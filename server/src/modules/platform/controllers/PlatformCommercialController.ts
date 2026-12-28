import { Request, Response } from "express";
import PriceBookService from "../services/PriceBookService";
import PaymentService from "../services/PaymentService";
import SubscriptionService from "../services/SubscriptionService";
import FounderPricingService from "../services/FounderPricingService";
import { ResponseHandler } from "../../../utils/response";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";

class PlatformCommercialController {
  public async listPriceBook(_req: Request, res: Response): Promise<Response> {
    const prices = await PriceBookService.listActive();
    return ResponseHandler.success(
      res,
      prices.map((price) => ({
        id: price._id.toString(),
        planCode: price.planCode,
        country: price.country,
        currency: price.currency,
        founderAmount: price.founderAmount,
        standardAmount: price.standardAmount,
        active: price.active,
        validFrom: price.validFrom,
      })),
      HttpMessages.PRICE_BOOK_FOUND,
    );
  }

  public async listPriceBookHistory(
    _req: Request,
    res: Response,
  ): Promise<Response> {
    const prices = await PriceBookService.listHistory();
    return ResponseHandler.success(
      res,
      prices.map((price) => ({
        id: price._id.toString(),
        country: price.country,
        currency: price.currency,
        founderAmount: price.founderAmount,
        standardAmount: price.standardAmount,
        active: price.active,
        validFrom: price.validFrom,
        validTo: price.validTo ?? null,
        reason: price.reason ?? null,
      })),
      HttpMessages.PRICE_BOOK_FOUND,
    );
  }

  public async updatePriceBook(req: Request, res: Response): Promise<Response> {
    const updated = await PriceBookService.updateActivePrice({
      country: String(req.body.country ?? ""),
      founderAmount: Number(req.body.founderAmount),
      standardAmount: Number(req.body.standardAmount),
      administratorId: req.platformAdmin!.administratorId,
      reason: String(req.body.reason ?? ""),
    });
    return ResponseHandler.success(
      res,
      {
        id: updated._id.toString(),
        country: updated.country,
        currency: updated.currency,
        founderAmount: updated.founderAmount,
        standardAmount: updated.standardAmount,
        active: updated.active,
      },
      HttpMessages.PRICE_BOOK_UPDATED,
    );
  }

  public async listSubscriptions(
    _req: Request,
    res: Response,
  ): Promise<Response> {
    const subscriptions = await SubscriptionService.listForPlatform();
    return ResponseHandler.success(
      res,
      subscriptions,
      HttpMessages.SUBSCRIPTIONS_FOUND,
    );
  }

  public async listPayments(req: Request, res: Response): Promise<Response> {
    const status =
      typeof req.query.status === "string" ? req.query.status : undefined;
    const payments = await PaymentService.listForPlatform(status);
    return ResponseHandler.success(res, payments, HttpMessages.PAYMENTS_FOUND);
  }

  public async registerPayment(req: Request, res: Response): Promise<Response> {
    const confirmed = await PaymentService.registerByAdministrator({
      companyId: String(req.body.companyId ?? ""),
      administratorId: req.platformAdmin!.administratorId,
      method: String(req.body.method ?? ""),
      reference:
        typeof req.body.reference === "string" ? req.body.reference : undefined,
      idempotencyKey: String(req.body.idempotencyKey ?? ""),
      note: typeof req.body.note === "string" ? req.body.note : undefined,
      currency:
        typeof req.body.currency === "string" ? req.body.currency : undefined,
    });
    return ResponseHandler.success(
      res,
      confirmed,
      HttpMessages.PAYMENT_CONFIRMED,
      HttpStatus.CREATED,
    );
  }

  public async confirmPayment(req: Request, res: Response): Promise<Response> {
    const confirmed = await PaymentService.confirm({
      paymentId: String(req.params.paymentId),
      administratorId: req.platformAdmin!.administratorId,
      note: typeof req.body?.note === "string" ? req.body.note : undefined,
    });
    return ResponseHandler.success(
      res,
      confirmed,
      HttpMessages.PAYMENT_CONFIRMED,
    );
  }

  public async rejectPayment(req: Request, res: Response): Promise<Response> {
    const rejected = await PaymentService.reject({
      paymentId: String(req.params.paymentId),
      administratorId: req.platformAdmin!.administratorId,
      reason: typeof req.body?.reason === "string" ? req.body.reason : undefined,
    });
    return ResponseHandler.success(
      res,
      rejected,
      HttpMessages.PAYMENT_REJECTED,
    );
  }

  public async getFounderCounter(
    _req: Request,
    res: Response,
  ): Promise<Response> {
    const counter = await FounderPricingService.getOrCreate();
    return ResponseHandler.success(
      res,
      {
        usedSlots: counter.usedSlots,
        maxSlots: counter.maxSlots,
        remainingSlots: Math.max(counter.maxSlots - counter.usedSlots, 0),
        assignments: counter.assignments.map((assignment) => ({
          companyId: assignment.companyId.toString(),
          subscriptionId: assignment.subscriptionId.toString(),
          paymentId: assignment.paymentId.toString(),
          assignedAt: assignment.assignedAt,
        })),
      },
      HttpMessages.FOUNDER_COUNTER_FOUND,
    );
  }
}

export default new PlatformCommercialController();
