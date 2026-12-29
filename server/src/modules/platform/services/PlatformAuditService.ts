import { ClientSession, Types } from "mongoose";
import PlatformAudit from "../models/PlatformAudit.model";

interface PlatformAuditInput {
  actorId?: string | Types.ObjectId | null;
  actorKind?: "platform_administrator" | "tenant_user" | null;
  companyId?: string | Types.ObjectId | null;
  operation: string;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
}

class PlatformAuditService {
  public async record(
    input: PlatformAuditInput,
    session?: ClientSession,
  ): Promise<void> {
    await PlatformAudit.create(
      [
        {
          actorId: input.actorId ?? null,
          actorKind: input.actorKind ?? null,
          companyId: input.companyId ?? null,
          operation: input.operation,
          at: new Date(),
          reason: input.reason ?? null,
          before: input.before ?? null,
          after: input.after ?? null,
        },
      ],
      session ? { session } : undefined,
    );
  }
}

export default new PlatformAuditService();
