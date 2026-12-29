import { ClientSession, Types } from "mongoose";
import FounderCounter, {
  FounderCounterDocument,
} from "../models/FounderCounter.model";
import { FOUNDER_MAX_SLOTS } from "../../../constants/platform";

class FounderPricingService {
  public async getOrCreate(
    session?: ClientSession,
  ): Promise<FounderCounterDocument> {
    const existingQuery = FounderCounter.findOne({ key: "global" });
    if (session) {
      existingQuery.session(session);
    }
    const existing = await existingQuery;
    if (existing) {
      return existing;
    }

    try {
      const created = await FounderCounter.create(
        [
          {
            key: "global",
            usedSlots: 0,
            maxSlots: FOUNDER_MAX_SLOTS,
            assignments: [],
          },
        ],
        session ? { session } : undefined,
      );
      return created[0];
    } catch (error) {
      if (!this.isDuplicateKey(error)) {
        throw error;
      }
      const raced = FounderCounter.findOne({ key: "global" });
      if (session) {
        raced.session(session);
      }
      const counter = await raced;
      if (!counter) {
        throw error;
      }
      return counter;
    }
  }

  public async tryAssign(input: {
    companyId: string;
    subscriptionId: string;
    paymentId: string;
    session: ClientSession;
  }): Promise<boolean> {
    await this.getOrCreate(input.session);

    const assignedAt = new Date();
    const updated = await FounderCounter.findOneAndUpdate(
      {
        key: "global",
        usedSlots: { $lt: FOUNDER_MAX_SLOTS },
      },
      {
        $inc: { usedSlots: 1 },
        $push: {
          assignments: {
            companyId: new Types.ObjectId(input.companyId),
            subscriptionId: new Types.ObjectId(input.subscriptionId),
            paymentId: new Types.ObjectId(input.paymentId),
            assignedAt,
          },
        },
      },
      { session: input.session, returnDocument: "after" },
    );

    return Boolean(updated);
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

export default new FounderPricingService();
