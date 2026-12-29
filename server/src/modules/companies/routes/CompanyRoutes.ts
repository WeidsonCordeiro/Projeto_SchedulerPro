/**
 * ==========================================================
 * Arquivo: CompanyRoutes.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Registar as rotas relacionadas às empresas.
 *
 * ==========================================================
 */

import { Router } from "express";

import CompanyController from "../controllers/CompanyController";
import AuthMiddleware from "../../../middlewares/auth.middleware";
import { hasPermission } from "../../../middlewares/permission.middleware";
import { Permission } from "../../../constants/permissions";
import PasswordChangeMiddleware from "../../../middlewares/require-password-change.middleware";
import { validateObjectId } from "../../../middlewares/object-id.middleware";
import { updateCompanyValidator } from "../validators/update-company.validator";
import { createOperationRequestValidator } from "../validators/operation-request.validator";
import CompanyOperationRequestController from "../controllers/CompanyOperationRequestController";
import CompanyBillingController from "../controllers/CompanyBillingController";
import CompanyCommercialLifecycleController from "../controllers/CompanyCommercialLifecycleController";
import { submitPaymentValidator } from "../validators/payment.validator";
import { validateRequest } from "../../../middlewares/validation.middleware";
import { uploadSingleImage } from "../../../providers/images/imageUpload.middleware";
import RequireOperationalCompanyMiddleware from "../../../middlewares/require-operational-company.middleware";

const router = Router();

router.get(
  "/",
  AuthMiddleware.authenticate,
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_READ),
  CompanyController.findAll,
);

router.get(
  "/:id",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_READ),
  CompanyController.findById,
);

router.patch(
  "/:id",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  RequireOperationalCompanyMiddleware.requireOperationalCompany,
  hasPermission(Permission.COMPANY_UPDATE),
  updateCompanyValidator,
  validateRequest,
  CompanyController.update,
);

router.delete(
  "/:id",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_DELETE),
  CompanyController.delete,
);

router.get(
  "/:id/access",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_BILLING_READ),
  CompanyBillingController.getAccess,
);

router.get(
  "/:id/billing",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_BILLING_READ),
  CompanyBillingController.getBilling,
);

router.get(
  "/:id/payments",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_BILLING_READ),
  CompanyBillingController.listPayments,
);

router.post(
  "/:id/subscription/cancel",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_SUBSCRIPTION_CANCEL),
  CompanyCommercialLifecycleController.cancel,
);

router.get(
  "/:id/reentry",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_REENTRY_REQUEST),
  CompanyCommercialLifecycleController.listReentry,
);

router.post(
  "/:id/reentry",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_REENTRY_REQUEST),
  CompanyCommercialLifecycleController.requestReentry,
);

router.post(
  "/:id/payments",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_PAYMENT_SUBMIT),
  submitPaymentValidator,
  validateRequest,
  CompanyBillingController.submitPayment,
);

router.get(
  "/:id/operation-requests",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_OPERATION_REQUEST),
  CompanyOperationRequestController.list,
);

router.post(
  "/:id/operation-requests",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_OPERATION_REQUEST),
  createOperationRequestValidator,
  validateRequest,
  CompanyOperationRequestController.create,
);

router.patch(
  "/:id/activate",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  hasPermission(Permission.COMPANY_ACTIVATE),
  CompanyController.activate,
);

router.patch(
  "/:id/deactivate",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  RequireOperationalCompanyMiddleware.requireOperationalCompany,
  hasPermission(Permission.COMPANY_DEACTIVATE),
  CompanyController.deactivate,
);

/**
 * ==========================================================
 * Enviar ou substituir a logo de uma empresa.
 *
 * A logo usa a permission `COMPANY_UPDATE` já existente (a
 * logo faz parte da atualização da empresa). A empresa é a
 * própria entidade autenticada: o tenant é garantido no
 * serviço comparando o `:id` com o `companyId` do token.
 * ==========================================================
 */
router.post(
  "/:id/logo",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  RequireOperationalCompanyMiddleware.requireOperationalCompany,
  hasPermission(Permission.COMPANY_UPDATE),
  uploadSingleImage("logo"),
  CompanyController.uploadLogo,
);

/**
 * ==========================================================
 * Remover a logo de uma empresa.
 *
 * Idempotente: uma empresa sem logo é um estado válido e a
 * operação devolve sucesso sem chamar o storage.
 * ==========================================================
 */
router.delete(
  "/:id/logo",
  AuthMiddleware.authenticate,
  validateObjectId("id"),
  PasswordChangeMiddleware.requirePasswordChangeCompleted,
  RequireOperationalCompanyMiddleware.requireOperationalCompany,
  hasPermission(Permission.COMPANY_UPDATE),
  CompanyController.removeLogo,
);

export default router;
