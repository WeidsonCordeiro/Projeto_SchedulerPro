import mongoose from "mongoose";
import { env } from "../config/env";
import PlatformInitialAdminService from "../modules/platform/services/PlatformInitialAdminService";

async function main(): Promise<void> {
  await mongoose.connect(env.mongo.MONGO_URI);
  await PlatformInitialAdminService.runFromEnv();
  await mongoose.disconnect();
  console.log(
    "Criação inicial concluída. O administrador deve activar o MFA através do e-mail enviado.",
  );
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
