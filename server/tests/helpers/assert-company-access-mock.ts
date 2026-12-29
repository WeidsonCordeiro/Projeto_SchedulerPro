import { AppError } from "../../src/errors/AppError";
import { HttpMessages } from "../../src/constants/http-messages";
import { HttpStatus } from "../../src/constants/http-status";

type CompanyLookup = {
  findById: (companyId: string) => Promise<{ isActive?: boolean } | null>;
};

/**
 * Replica o comportamento anterior dos testes de rotas com repositórios
 * simulados: empresa em falta → 404; empresa inactiva → bloqueio operacional,
 * excepto leitura do OWNER, cancelamento público e expiração.
 */
export function createAssertCompanyAccessMock(companyRepository: CompanyLookup) {
  return async (input: {
    companyId: string;
    operation: string;
    user?: { role?: string };
    deniedMessage?: string;
    deniedStatus?: number;
  }) => {
    const company = await companyRepository.findById(input.companyId);
    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const ownerLimited =
      input.operation === "OWNER_ADMIN_READ" ||
      (input.operation === "AUTHENTICATE" && input.user?.role === "OWNER");
    const alwaysAllowed =
      input.operation === "PUBLIC_CANCEL_EXISTING" ||
      input.operation === "APPOINTMENT_EXPIRE";

    if (company.isActive === false && !ownerLimited && !alwaysAllowed) {
      throw new AppError(
        input.deniedMessage ?? HttpMessages.COMPANY_INACTIVE_OPERATION,
        input.deniedStatus ?? HttpStatus.FORBIDDEN,
      );
    }
  };
}
