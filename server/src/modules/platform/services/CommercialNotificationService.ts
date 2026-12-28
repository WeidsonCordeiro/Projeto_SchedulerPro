import User from "../../users/models/User.model";
import NotificationRepository from "../../notifications/repositories/NotificationRepository";
import { NotificationType } from "../../notifications";
import { Role } from "../../../constants/roles";
import ResendProvider from "../../../providers/mail/ResendProvider";
import Logger from "../../../providers/logger";
import PlatformNotificationService from "./PlatformNotificationService";

class CommercialNotificationService {
  public async notifyPaymentSubmitted(input: {
    companyId: string;
    paymentId: string;
  }): Promise<void> {
    await PlatformNotificationService.notifyActiveAdministrators(
      "PAYMENT_SUBMITTED",
      input.paymentId,
    );

    await this.notifyOwner({
      companyId: input.companyId,
      type: NotificationType.PAYMENT_SUBMITTED,
      title: "Pagamento submetido",
      message:
        "O pagamento foi registado e aguarda confirmação do administrador global. Ainda não está confirmado.",
    });
  }

  public async notifyPaymentConfirmed(input: {
    companyId: string;
    paymentId: string;
  }): Promise<void> {
    await PlatformNotificationService.notifyActiveAdministrators(
      "PAYMENT_CONFIRMED",
      input.paymentId,
    );

    await this.notifyOwner({
      companyId: input.companyId,
      type: NotificationType.PAYMENT_CONFIRMED,
      title: "Pagamento confirmado",
      message:
        "O administrador global confirmou o pagamento. O período comercial correspondente ficou registado.",
    });
  }

  public async notifyPaymentRejected(input: {
    companyId: string;
    paymentId: string;
  }): Promise<void> {
    await PlatformNotificationService.notifyActiveAdministrators(
      "PAYMENT_REJECTED",
      input.paymentId,
    );

    await this.notifyOwner({
      companyId: input.companyId,
      type: NotificationType.PAYMENT_REJECTED,
      title: "Pagamento rejeitado",
      message:
        "O administrador global rejeitou o pagamento submetido. O estado comercial da assinatura não foi alterado.",
    });
  }

  private async notifyOwner(input: {
    companyId: string;
    type: NotificationType;
    title: string;
    message: string;
  }): Promise<void> {
    const owner = await User.findOne({
      companyId: input.companyId,
      role: Role.OWNER,
      deletedAt: null,
    });

    if (!owner) {
      return;
    }

    await NotificationRepository.createMany([
      {
        companyId: owner.companyId,
        userId: owner._id,
        type: input.type,
        title: input.title,
        message: input.message,
      },
    ]);

    try {
      await ResendProvider.send({
        to: owner.email,
        subject: input.title,
        html: `<p>${input.message}</p>`,
      });
    } catch (error) {
      Logger.error("Falha ao enviar e-mail comercial.", {
        error: error instanceof Error ? error.message : String(error),
        companyId: input.companyId,
        type: input.type,
      });
    }
  }
}

export default new CommercialNotificationService();
