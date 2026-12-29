/**
 * Espelha o contrato real de Company do backend
 * (server/src/modules/companies).
 *
 * A resposta (CompanyMapper.toResponse) devolve exatamente:
 *   id, name, timezone, logo, isActive, createdAt, updatedAt.
 *
 * O nome é armazenado em minúsculas pelo schema (trim + lowercase).
 * deletedAt nunca é devolvido pelo backend e não existe nesta resposta.
 * companyId não é um campo separado: o id do recurso É o id da empresa.
 */
import type { StoredImage } from "./image";

export interface Company {
  id: string;
  name: string;
  timezone: string;
  /**
   * Logo da empresa. `null`/ausente quando não existe imagem.
   * Opcional para tolerar respostas parciais; o backend devolve sempre
   * `{ url, publicId } | null`.
   */
  logo?: StoredImage | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  approvalStatus?: string | null;
  /**
   * Falso enquanto a primeira activação comercial ainda não ocorreu.
   * Empresas antigas sem dados comerciais mantêm o lifecycle operacional.
   */
  operationalReactivationAllowed?: boolean;
}

/**
 * Campos realmente editáveis via PATCH /companies/:id
 * (UpdateCompany.dto.ts do backend): apenas name e timezone.
 *
 * companyId, id, isActive, deletedAt, createdAt e updatedAt NÃO podem
 * ser enviados pelo frontend (o backend os ignora/deriva da sessão).
 */
export interface UpdateCompanyPayload {
  name?: string;
  timezone?: string;
}

export interface CompanyPayment {
  id: string;
  companyId: string;
  subscriptionId: string;
  amount: number;
  currency: string;
  method: string;
  reference: string | null;
  status: "submitted" | "confirmed" | "rejected";
  submittedAt: string;
  confirmedAt: string | null;
  rejectedAt: string | null;
  administratorId: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  note: string | null;
}

export interface CompanyAccessStatus {
  ownerReadAllowed: boolean;
  operationalAllowed: boolean;
  reason: string | null;
  reasons: string[];
  evaluatedAt: string;
}

export interface CompanyBilling {
  companyId: string;
  country: string | null;
  currency: string | null;
  subscription: {
    id: string;
    status: string;
    trialStartedAt: string | null;
    trialEndsAt: string | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    graceEndsAt: string | null;
    agreedAmount: number | null;
    priceKind: string | null;
    founder: boolean;
    cancellationRequestedAt?: string | null;
    cancelEffectiveAt?: string | null;
  };
  currentSubscription?: CompanyBilling["subscription"] | null;
  cancelledSubscription?: CompanyBilling["subscription"] | null;
  proposal: {
    founderAmount: number;
    standardAmount: number;
    currency: string;
  } | null;
  payments: CompanyPayment[];
}

export interface ReentryRequest {
  id: string;
  companyId: string;
  status: "pending" | "approved" | "rejected";
  decisionReason: string | null;
  createdAt: string;
}

export interface OperationRequest {
  id: string;
  companyId: string;
  type: "deactivate" | "reactivate";
  status: "pending" | "approved" | "rejected";
  requestedBy: string;
  reason: string | null;
  decidedBy: string | null;
  decidedAt: string | null;
  decisionReason: string | null;
  createdAt: string;
  updatedAt: string;
}