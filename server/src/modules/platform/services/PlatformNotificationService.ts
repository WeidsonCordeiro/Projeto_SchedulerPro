import PlatformAdministrator from "../models/PlatformAdministrator.model";
import PlatformNotification from "../models/PlatformNotification.model";
import { PlatformAdministratorStatus } from "../../../constants/platform";

class PlatformNotificationService {
  public async notifyActiveAdministrators(
    eventType: string,
    milestoneKey: string,
  ): Promise<void> {
    const administrators = await PlatformAdministrator.find({
      status: PlatformAdministratorStatus.ACTIVE,
    }).select("_id");

    await Promise.all(
      administrators.map(async (administrator) => {
        try {
          await PlatformNotification.create({
            recipientType: "platform_administrator",
            recipientId: administrator._id,
            eventType,
            milestoneKey,
            status: "sent",
            sentAt: new Date(),
          });
        } catch (error) {
          if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            (error as { code?: number }).code === 11000
          ) {
            return;
          }
          throw error;
        }
      }),
    );
  }
}

export default new PlatformNotificationService();
