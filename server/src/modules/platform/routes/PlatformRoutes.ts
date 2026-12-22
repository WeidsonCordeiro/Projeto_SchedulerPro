import { Router } from "express";
import { body } from "express-validator";
import PlatformAuthController from "../controllers/PlatformAuthController";
import { validateRequest } from "../../../middlewares/validation.middleware";
import RequirePlatformAdminMiddleware from "../../../middlewares/require-platform-admin.middleware";
import { createAuthRateLimit } from "../../../middlewares/auth-rate-limit.middleware";
import { PlatformPermission } from "../../../constants/platform";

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

export default router;
