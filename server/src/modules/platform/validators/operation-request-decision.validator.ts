import { body, query } from "express-validator";
import { OperationRequestStatus } from "../../../constants/platform";
import { HttpMessages } from "../../../constants/http-messages";

export const listOperationRequestsValidator = [
  query("status")
    .optional({ values: "falsy" })
    .isIn(Object.values(OperationRequestStatus))
    .withMessage(HttpMessages.OPERATION_REQUEST_STATUS_INVALID),
];

export const decideOperationRequestValidator = [
  body("reason")
    .optional({ values: "falsy" })
    .isString()
    .trim()
    .isLength({ max: 500 })
    .withMessage("O motivo deve ter no máximo 500 caracteres."),
];
