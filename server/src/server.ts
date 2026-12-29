/**
 * ==========================================================
 * Arquivo: server.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Inicializar toda a aplicação.
 *
 * Ordem:
 *
 * 1 - Banco de Dados
 * 2 - Express
 * 3 - Shutdown Graceful
 *
 * ==========================================================
 */

import app from "./app";
import { env } from "./config/env";
import Database from "./providers/database";
import Logger from "./providers/logger";
import ReminderScheduler from "./modules/reminders/scheduler/ReminderScheduler";
import AppointmentExpirationScheduler from "./modules/appointments/scheduler/AppointmentExpirationScheduler";
import SubscriptionStatusScheduler from "./modules/platform/scheduler/SubscriptionStatusScheduler";
import PriceBookService from "./modules/platform/services/PriceBookService";
import { resolveTrustProxy } from "./config/resolveTrustProxy";

let server: ReturnType<typeof app.listen>;

/**
 * Inicializa a API.
 */
async function startServer() {
  try {
    await Database.connect();

    /**
     * Lembretes automáticos: roda uma vez na inicialização
     * (catch-up após indisponibilidade) e depois periodicamente.
     */
    ReminderScheduler.start();
    AppointmentExpirationScheduler.start();
    await PriceBookService.ensureInitialCatalog();
    SubscriptionStatusScheduler.start();

    server = app.listen(env.app.PORT, () => {
      Logger.success(`API iniciada na porta ${env.app.PORT}`);
      if (
        env.app.NODE_ENV === "production" &&
        resolveTrustProxy(process.env.TRUST_PROXY) === false
      ) {
        Logger.warn(
          "TRUST_PROXY não definido: rate limits e req.ip usam o endereço do proxy.",
        );
      }
    });
  } catch (error) {
    Logger.error(error as Error);

    process.exit(1);
  }
}

/**
 * Encerra a aplicação corretamente.
 */
async function shutdown(signal: string): Promise<void> {
  Logger.system(`Recebido sinal ${signal}. Encerrando aplicação...`);

  try {
    await AppointmentExpirationScheduler.stop();
    await SubscriptionStatusScheduler.stop();

    if (server) {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => {
          if (err) {
            reject(err);
            return;
          }

          resolve();
        });
      });

      Logger.success("Servidor HTTP encerrado.");
    }

    await ReminderScheduler.stop();

    await Database.disconnect();

    Logger.success("Aplicação encerrada com sucesso.");

    process.exit(0);
  } catch (error) {
    Logger.error(error as Error);

    process.exit(1);
  }
}

process.once("SIGINT", async () => {
  await shutdown("SIGINT");
});

process.once("SIGTERM", async () => {
  await shutdown("SIGTERM");
});

startServer();
