import { body } from "express-validator";

export const resendVerificationValidator = [
  body("email")
    .trim()
    .toLowerCase()
    .notEmpty()
    .withMessage("O e-mail é obrigatório.")
    .isEmail()
    .withMessage("E-mail inválido."),
];
