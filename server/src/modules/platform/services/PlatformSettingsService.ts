import PlatformSettings, {
  PlatformSettingsDocument,
} from "../models/PlatformSettings.model";

class PlatformSettingsService {
  public async getOrCreate(): Promise<PlatformSettingsDocument> {
    const existing = await PlatformSettings.findOne({ key: "global" });
    if (existing) {
      return existing;
    }

    try {
      return await PlatformSettings.create({
        key: "global",
        requireCompanyApproval: true,
      });
    } catch {
      const created = await PlatformSettings.findOne({ key: "global" });
      if (!created) {
        throw new Error("Não foi possível inicializar PlatformSettings.");
      }
      return created;
    }
  }
}

export default new PlatformSettingsService();
