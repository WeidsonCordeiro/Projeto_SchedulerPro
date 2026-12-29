import { body } from "express-validator";
import { PaymentMethod } from "../../../constants/platform";

export const submitPaymentValidator = [
  body("method")
    .isIn(Object.values(PaymentMethod))
    .withMessage("O método de pagamento é inválido."),
  body("reference")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 200 })
    .withMessage("A referência deve ter no máximo 200 caracteres."),
  body("idempotencyKey")
    .isString()
    .trim()
    .isLength({ min: 8, max: 120 })
    .withMessage("A chave de idempotência é obrigatória."),
  body("currency").optional({ values: "falsy" }).isString().trim(),
];
