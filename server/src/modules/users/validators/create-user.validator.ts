import { body } from "express-validator";
import { Role } from "../../../constants/roles";

export const createUserValidator = [
  body("name")
    .isString()
    .withMessage("O nome deve ser um texto.")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("O nome é obrigatório."),
  body("email")
    .isString()
    .withMessage("O e-mail deve ser um texto.")
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage("O e-mail é inválido."),
  body("role")
    .isString()
    .withMessage("A função deve ser um texto.")
    .bail()
    .isIn(Object.values(Role))
    .withMessage("Função inválida."),
];
