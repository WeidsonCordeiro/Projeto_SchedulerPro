import { body, query } from "express-validator";
import {
  CommercialCountry,
  PaymentMethod,
  PaymentStatus,
} from "../../../constants/platform";

export const updatePriceBookValidator = [
  body("country")
    .isIn(Object.values(CommercialCountry))
    .withMessage("O país deve ser PT ou BR."),
  body("founderAmount").isFloat({ gt: 0 }),
  body("standardAmount").isFloat({ gt: 0 }),
  body("reason").isString().trim().notEmpty().isLength({ max: 500 }),
];

export const listPaymentsValidator = [
  query("status")
    .optional({ values: "falsy" })
    .isIn(Object.values(PaymentStatus))
    .withMessage("O estado do pagamento é inválido."),
];

export const registerPaymentValidator = [
  body("companyId").isString().notEmpty(),
  body("method").isIn(Object.values(PaymentMethod)),
  body("reference")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 200 }),
  body("idempotencyKey").isString().trim().isLength({ min: 8, max: 120 }),
  body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 500 }),
  body("currency").optional({ values: "falsy" }).isString().trim(),
];

export const confirmPaymentValidator = [
  body("note").optional({ values: "falsy" }).isString().trim().isLength({ max: 500 }),
];

export const rejectPaymentValidator = [
  body("reason")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 500 }),
];
