/**
 * ==========================================================
 * Arquivo: env.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 * Centralizar o acesso às variáveis de ambiente (.env).
 *
 * Em vez de utilizar process.env espalhado pelo projeto,
 * todos os arquivos importarão apenas o objeto "env".
 *
 * Isso facilita manutenção, organização e futuras validações.
 *
 * Exemplo:
 *
 * ❌ process.env.JWT_SECRET
 *
 * ✔ env.JWT_SECRET
 *
 * ==========================================================
 */

import dotenv from "dotenv";
import { validateEnv } from "./validateEnv";
import { resolveAppointmentExpirationIntervalMs } from "../modules/appointments/appointment-expiration.config";

// Carrega o arquivo .env
dotenv.config();

/**
 * Executa a validação
 * antes de exportar qualquer configuração.
 */
validateEnv();

/**
 * ==========================================================
 * Objeto contendo todas as configurações da aplicação.
 *
 * Caso alguma variável obrigatória esteja ausente,
 * o projeto lançará um erro logo ao iniciar.
 * ==========================================================
 */

export const env = {
  app: {
    /**
     * Ambiente atual
     * development | production
     */
    NODE_ENV: process.env.APP_NODE_ENV || "development",

    /**
     * Porta do servidor
     */
    /** Render/Railway expõem `PORT`; local e `.env` usam `APP_PORT`. */
    PORT: Number(process.env.APP_PORT ?? process.env.PORT) || 3000,
  },
  jwt: {
    /**
     * JWT
     */
    JWT_SECRET: process.env.JWT_SECRET!,
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "15m",
    /**
     * Refresh Token
     */
    REFRESH_SECRET: process.env.REFRESH_SECRET!,
    REFRESH_EXPIRES_IN: process.env.REFRESH_EXPIRES_IN || "8h",
    /**
     * Reset Token
     */
    RESET_PASSWORD_SECRET: process.env.RESET_PASSWORD_SECRET!,
    RESET_PASSWORD_EXPIRES_IN: process.env.RESET_PASSWORD_EXPIRES_IN || "1h",
    /**
     * Email Verification Token
     */
    EMAIL_VERIFICATION_SECRET: process.env.EMAIL_VERIFICATION_SECRET!,
    EMAIL_VERIFICATION_EXPIRES_IN:
      process.env.EMAIL_VERIFICATION_EXPIRES_IN || "1h",
    PLATFORM_JWT_SECRET: process.env.PLATFORM_JWT_SECRET!,
    PLATFORM_JWT_EXPIRES_IN: process.env.PLATFORM_JWT_EXPIRES_IN || "15m",
    PLATFORM_REFRESH_SECRET: process.env.PLATFORM_REFRESH_SECRET!,
    PLATFORM_REFRESH_EXPIRES_IN:
      process.env.PLATFORM_REFRESH_EXPIRES_IN || "8h",
  },
  platform: {
    TOTP_ENCRYPTION_KEY: process.env.PLATFORM_TOTP_ENCRYPTION_KEY!,
    INITIAL_ADMIN_EMAIL: process.env.PLATFORM_INITIAL_ADMIN_EMAIL || "",
    INITIAL_ADMIN_SECRET: process.env.PLATFORM_INITIAL_ADMIN_SECRET || "",
    INITIAL_ADMIN_PASSWORD: process.env.PLATFORM_INITIAL_ADMIN_PASSWORD || "",
  },
  mongo: {
    /**
     * MongoDB
     */
    MONGO_URI: process.env.MONGO_URI!, //! = Possível garantir que a variável está definida, pois validateEnv() já validou.
  },
  security: {
    PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_KEYS:
      process.env.PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_KEYS!,
    PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION:
      process.env.PUBLIC_APPOINTMENT_TOKEN_ENCRYPTION_ACTIVE_VERSION!,
  },
  cloudinary: {
    /**
     * Cloudinary
     */
    CLOUDINARY_CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || "",
    CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY || "",
    CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET || "",
  },
  redis: {
    /**
     * Redis
     */
    REDIS_HOST: process.env.REDIS_HOST || "localhost",
    REDIS_PORT: Number(process.env.REDIS_PORT) || 6379,
    REDIS_PASSWORD: process.env.REDIS_PASSWORD || "",
  },
  email: {
    /**
     * Resend
     */
    RESEND_API_KEY: process.env.RESEND_API_KEY || "",

    /**
     * Remetente utilizado nos e-mails transacionais.
     *
     * Deve ser um endereço de um domínio verificado no painel da
     * Resend para entregar para destinatários arbitrários. O valor
     * padrão (onboarding@resend.dev) só entrega para o e-mail
     * cadastrado na conta Resend.
     */
    MAIL_FROM: process.env.MAIL_FROM || "onboarding@resend.dev",
  },
  whatsApp: {
    /**
     * WhatsApp
     */
    WHATSAPP_TOKEN: process.env.WHATSAPP_TOKEN || "",

    WHATSAPP_PHONE_ID: process.env.WHATSAPP_PHONE_ID || "",
  },
  logLevel: {
    /**
     * Logs
     */
    LOG_LEVEL: process.env.LOG_LEVEL || "info",
  },
  sentry: {
    /**
     * Sentry
     */
    SENTRY_DSN: process.env.SENTRY_DSN || "",
  },
  frontend: {
    /**
     * Frontend URL
     * */
    FRONTEND_URL: process.env.FRONTEND_URL || "http://localhost:5173",
  },
  jobs: {
    /**
     * Intervalo do job de expiração de agendamentos scheduled vencidos (ms).
     */
    APPOINTMENT_EXPIRATION_INTERVAL_MS: resolveAppointmentExpirationIntervalMs(
      process.env.APPOINTMENT_EXPIRATION_INTERVAL_MS,
    ),
  },
};
