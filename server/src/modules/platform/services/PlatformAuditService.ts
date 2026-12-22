import { Types } from "mongoose";
import PlatformAudit from "../models/PlatformAudit.model";

interface PlatformAuditInput {
  actorId?: string | Types.ObjectId | null;
  companyId?: string | Types.ObjectId | null;
  operation: string;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

class PlatformAuditService {
  public async record(input: PlatformAuditInput): Promise<void> {
    await PlatformAudit.create({
      actorId: input.actorId ?? null,
      companyId: input.companyId ?? null,
      operation: input.operation,
      at: new Date(),
      reason: input.reason ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
    });
  }
}

export default new PlatformAuditService();
