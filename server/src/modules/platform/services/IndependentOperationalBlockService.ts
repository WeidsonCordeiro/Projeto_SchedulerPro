import { ClientSession } from "mongoose";
import CompanyAccessPolicy from "./CompanyAccessPolicy";

/**
 * Bloqueios independentes da desactivação operacional.
 * A reactivação operacional não remove suspensão financeira,
 * suspensão administrativa nem cancelamento. O restauro de
 * funcionários só ocorre quando nenhum desses bloqueios está activo.
 */
class IndependentOperationalBlockService {
  public async hasIndependentBlock(
    companyId: string,
    session?: ClientSession,
  ): Promise<boolean> {
    const decision = await CompanyAccessPolicy.evaluate({
      companyId,
      operation: "TENANT_OPERATE",
      session,
    });

    return decision.reasons.some((reason) =>
      [
        "ADMIN_SUSPENSION",
        "FINANCIAL_SUSPENSION",
        "SUBSCRIPTION_CANCELLED",
        "TRIAL_EXPIRED",
        "NO_ACTIVE_ENTITLEMENT",
        "LEGACY_COMMERCIAL_DATA_MISSING",
        "REGISTRATION_PENDING",
        "REGISTRATION_REJECTED",
      ].includes(reason),
    );
  }
}

export default new IndependentOperationalBlockService();
