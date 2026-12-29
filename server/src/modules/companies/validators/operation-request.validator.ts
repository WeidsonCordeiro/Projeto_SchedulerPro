import { body } from "express-validator";
import { OperationRequestType } from "../../../constants/platform";

export const createOperationRequestValidator = [
  body("type")
    .isIn(Object.values(OperationRequestType))
    .withMessage("O tipo de pedido deve ser deactivate ou reactivate."),
  body("reason")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage("O motivo deve ter no máximo 500 caracteres."),
];
