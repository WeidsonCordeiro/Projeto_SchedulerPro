import Company from "../../src/modules/companies/models/Company.model";
import Subscription from "../../src/modules/platform/models/Subscription.model";
import {
  CompanyApprovalStatus,
  SubscriptionStatus,
} from "../../src/constants/platform";
import { computeTrialEndsAt } from "../../src/utils/civil-time";

export async function entitleCompanyForTests(
  companyId: string,
  timezone = "Europe/Lisbon",
) {
  const trialStartedAt = new Date();
  const trialEndsAt = computeTrialEndsAt(trialStartedAt, timezone);

  await Company.updateOne(
    { _id: companyId },
    {
      country: "PT",
      approvalStatus: CompanyApprovalStatus.APPROVED,
      isActive: true,
    },
  );

  const existing = await Subscription.findOne({
    companyId,
    status: { $in: ["trialing", "active", "past_due"] },
  });
  if (existing) {
    return existing;
  }

  return Subscription.create({
    companyId,
    status: SubscriptionStatus.TRIALING,
    timezone,
    country: "PT",
    trialStartedAt,
    trialEndsAt,
    founder: false,
  });
}
