import { Router } from "express";
import { body } from "express-validator";
import PlatformAuthController from "../controllers/PlatformAuthController";
import PlatformRegistrationController from "../controllers/PlatformRegistrationController";
import PlatformOperationRequestController from "../controllers/PlatformOperationRequestController";
import PlatformCommercialController from "../controllers/PlatformCommercialController";
import PlatformAccessController from "../controllers/PlatformAccessController";
import PlatformReentryController from "../controllers/PlatformReentryController";
import { validateRequest } from "../../../middlewares/validation.middleware";
import { validateObjectId } from "../../../middlewares/object-id.middleware";
import RequirePlatformAdminMiddleware from "../../../middlewares/require-platform-admin.middleware";
import { createAuthRateLimit } from "../../../middlewares/auth-rate-limit.middleware";
import { PlatformPermission } from "../../../constants/platform";
import {
  decideOperationRequestValidator,
  listOperationRequestsValidator,
} from "../validators/operation-request-decision.validator";
import {
  confirmPaymentValidator,
  listPaymentsValidator,
  registerPaymentValidator,
  rejectPaymentValidator,
  updatePriceBookValidator,
} from "../validators/commercial.validator";

const router = Router();

const platformLoginRateLimit = createAuthRateLimit({
  routeKey: "POST /platform/auth/login",
  limit: 20,
});
const platformActivateRateLimit = createAuthRateLimit({
  routeKey: "POST /platform/activate",
  limit: 20,
});
const platformRefreshRateLimit = createAuthRateLimit({
  routeKey: "POST /platform/auth/refresh",
  limit: 30,
});

router.post(
  "/activate",
  platformActivateRateLimit,
  body("token").isString().notEmpty(),
  validateRequest,
  PlatformAuthController.beginActivation,
);

router.post(
  "/activate/confirm",
  platformActivateRateLimit,
  body("token").isString().notEmpty(),
  body("totpCode").isString().isLength({ min: 6, max: 6 }),
  validateRequest,
  PlatformAuthController.confirmActivation,
);

router.post(
  "/auth/login",
  platformLoginRateLimit,
  body("email").isEmail(),
  body("password").isString().notEmpty(),
  body("totpCode").isString().isLength({ min: 6, max: 6 }),
  validateRequest,
  PlatformAuthController.login,
);

router.post(
  "/auth/refresh",
  platformRefreshRateLimit,
  PlatformAuthController.refresh,
);

router.post(
  "/auth/logout",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  PlatformAuthController.logout,
);

router.get(
  "/auth/me",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  PlatformAuthController.me,
);

router.get(
  "/settings",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_SETTINGS,
  ),
  PlatformAuthController.settings,
);

router.patch(
  "/settings",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_SETTINGS,
  ),
  body("requireCompanyApproval").isBoolean(),
  validateRequest,
  PlatformRegistrationController.updateSettings,
);

router.get(
  "/registrations",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_READ,
  ),
  PlatformRegistrationController.list,
);

router.post(
  "/registrations/:companyId/approve",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REGISTRATION_REVIEW,
  ),
  validateObjectId("companyId"),
  PlatformRegistrationController.approve,
);

router.post(
  "/registrations/:companyId/reject",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REGISTRATION_REVIEW,
  ),
  validateObjectId("companyId"),
  PlatformRegistrationController.reject,
);

router.post(
  "/registrations/:companyId/reconsider",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REGISTRATION_REVIEW,
  ),
  validateObjectId("companyId"),
  PlatformRegistrationController.reconsider,
);

router.get(
  "/operation-requests",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_OPERATION_REQUEST_REVIEW,
  ),
  listOperationRequestsValidator,
  validateRequest,
  PlatformOperationRequestController.list,
);

router.post(
  "/operation-requests/:requestId/approve",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_OPERATION_REQUEST_REVIEW,
  ),
  validateObjectId("requestId"),
  decideOperationRequestValidator,
  validateRequest,
  PlatformOperationRequestController.approve,
);

router.post(
  "/operation-requests/:requestId/reject",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_OPERATION_REQUEST_REVIEW,
  ),
  validateObjectId("requestId"),
  decideOperationRequestValidator,
  validateRequest,
  PlatformOperationRequestController.reject,
);

router.post(
  "/registrations/:companyId/extend-trial",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_TRIAL_EXTEND,
  ),
  validateObjectId("companyId"),
  body("days").isInt({ min: 1, max: 15 }),
  body("reason").isString().trim().notEmpty(),
  validateRequest,
  PlatformRegistrationController.extendTrial,
);

router.get(
  "/price-book",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PRICE_READ,
  ),
  PlatformCommercialController.listPriceBook,
);

router.get(
  "/price-book/history",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PRICE_READ,
  ),
  PlatformCommercialController.listPriceBookHistory,
);

router.patch(
  "/price-book",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PRICE_UPDATE,
  ),
  updatePriceBookValidator,
  validateRequest,
  PlatformCommercialController.updatePriceBook,
);

router.get(
  "/subscriptions",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_SUBSCRIPTION_READ,
  ),
  PlatformCommercialController.listSubscriptions,
);

router.get(
  "/payments",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PAYMENT_READ,
  ),
  listPaymentsValidator,
  validateRequest,
  PlatformCommercialController.listPayments,
);

router.post(
  "/payments",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PAYMENT_RECORD,
  ),
  registerPaymentValidator,
  validateRequest,
  PlatformCommercialController.registerPayment,
);

router.post(
  "/payments/:paymentId/confirm",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PAYMENT_RECORD,
  ),
  validateObjectId("paymentId"),
  confirmPaymentValidator,
  validateRequest,
  PlatformCommercialController.confirmPayment,
);

router.post(
  "/payments/:paymentId/reject",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_PAYMENT_RECORD,
  ),
  validateObjectId("paymentId"),
  rejectPaymentValidator,
  validateRequest,
  PlatformCommercialController.rejectPayment,
);

router.get(
  "/companies/:companyId/access",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_READ,
  ),
  validateObjectId("companyId"),
  PlatformAccessController.getAccess,
);

router.get(
  "/companies/:companyId/admin-suspensions",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_READ,
  ),
  validateObjectId("companyId"),
  PlatformAccessController.listSuspensions,
);

router.post(
  "/companies/:companyId/admin-suspensions",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_SUSPEND,
  ),
  validateObjectId("companyId"),
  body("reason").isString().trim().notEmpty(),
  validateRequest,
  PlatformAccessController.suspend,
);

router.post(
  "/companies/:companyId/admin-suspensions/lift",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_REACTIVATE,
  ),
  validateObjectId("companyId"),
  body("reason").isString().trim().notEmpty(),
  validateRequest,
  PlatformAccessController.lift,
);

router.get(
  "/companies/:companyId/financial-exceptions",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_COMPANY_READ,
  ),
  validateObjectId("companyId"),
  PlatformAccessController.listExceptions,
);

router.post(
  "/companies/:companyId/financial-exceptions",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_FINANCIAL_EXCEPTION,
  ),
  validateObjectId("companyId"),
  body("reason").isString().trim().notEmpty(),
  body("days").isInt({ min: 1, max: 7 }),
  validateRequest,
  PlatformAccessController.grantException,
);

router.get(
  "/reentries",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REENTRY_REVIEW,
  ),
  PlatformReentryController.list,
);

router.post(
  "/reentries/:requestId/approve",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REENTRY_REVIEW,
  ),
  validateObjectId("requestId"),
  PlatformReentryController.approve,
);

router.post(
  "/reentries/:requestId/reject",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_REENTRY_REVIEW,
  ),
  validateObjectId("requestId"),
  body("reason").isString().trim().notEmpty(),
  validateRequest,
  PlatformReentryController.reject,
);

router.get(
  "/founder-counter",
  RequirePlatformAdminMiddleware.requirePlatformAdmin,
  RequirePlatformAdminMiddleware.requirePermission(
    PlatformPermission.PLATFORM_FOUNDER_READ,
  ),
  PlatformCommercialController.getFounderCounter,
);

export default router;
