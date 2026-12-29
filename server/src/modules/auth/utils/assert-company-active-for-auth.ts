import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { AppError } from "../../../errors/AppError";
import type { CompanyDocument } from "../../companies/models/Company.model";
import type { UserDocument } from "../../users/models/User.model";
import { assertCompanyAccess } from "../../platform/services/assertCompanyAccess";

/**
 * A autenticação consulta a CompanyAccessPolicy.
 * O OWNER mantém login mesmo com bloqueios comerciais ou operacionais.
 */
export async function assertUserMayAuthenticateAgainstCompany(
  user: Pick<
    UserDocument,
    "role" | "emailVerified" | "isActive" | "companyDeactivationSuspended"
  >,
  company: Pick<CompanyDocument, "_id"> | null,
): Promise<void> {
  if (!company) {
    throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
  }

  await assertCompanyAccess({
    companyId: company._id.toString(),
    operation: "AUTHENTICATE",
    user: {
      role: user.role,
      emailVerified: user.emailVerified,
      isActive: user.isActive,
      companyDeactivationSuspended: user.companyDeactivationSuspended,
    },
    deniedMessage: HttpMessages.COMPANY_INACTIVE_ACCESS,
    deniedStatus: HttpStatus.FORBIDDEN,
  });
}
