import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import CompanyAccessPolicy, {
  CompanyAccessOperation,
  CompanyAccessUserSnapshot,
} from "./CompanyAccessPolicy";

export async function assertCompanyAccess(input: {
  companyId: string;
  operation: CompanyAccessOperation;
  user?: CompanyAccessUserSnapshot;
  deniedStatus?: number;
  deniedMessage?: string;
  evaluatedAt?: Date;
}): Promise<void> {
  const decision = await CompanyAccessPolicy.evaluate({
    companyId: input.companyId,
    operation: input.operation,
    user: input.user,
    evaluatedAt: input.evaluatedAt,
  });

  if (decision.allowed) {
    return;
  }

  if (decision.reason === "COMPANY_NOT_FOUND") {
    throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
  }

  throw new AppError(
    input.deniedMessage ?? HttpMessages.COMPANY_ACCESS_DENIED,
    input.deniedStatus ?? HttpStatus.FORBIDDEN,
  );
}
