import User from "../../users/models/User.model";
import NotificationRepository from "../../notifications/repositories/NotificationRepository";
import { NotificationType } from "../../notifications";
import { Role } from "../../../constants/roles";
import ResendProvider from "../../../providers/mail/ResendProvider";
import Logger from "../../../providers/logger";
import PlatformNotificationService from "./PlatformNotificationService";
import { OperationRequestType } from "../../../constants/platform";

class OperationalNotificationService {
  public async notifyRequestSubmitted(input: {
    companyId: string;
    requestId: string;
    type: OperationRequestType;
  }): Promise<void> {
    await PlatformNotificationService.notifyActiveAdministrators(
      "OPERATION_REQUEST_SUBMITTED",
      input.requestId,
    );

    await this.notifyOwner({
      companyId: input.companyId,
      type: NotificationType.OPERATION_REQUEST_SUBMITTED,
      title: "Pedido operacional submetido",
      message:
        input.type === OperationRequestType.DEACTIVATE
          ? "O pedido de desactivação operacional foi registado e aguarda decisão. A empresa continua operacional até essa decisão."
          : "O pedido de reactivação operacional foi registado e aguarda decisão. A empresa permanece inactiva até essa decisão.",
    });
  }

  public async notifyDecision(input: {
    companyId: string;
    requestId: string;
    type: OperationRequestType;
    approved: boolean;
  }): Promise<void> {
    await PlatformNotificationService.notifyActiveAdministrators(
      input.approved
        ? "OPERATION_REQUEST_APPROVED"
        : "OPERATION_REQUEST_REJECTED",
      input.requestId,
    );

    if (!input.approved) {
      await this.notifyOwner({
        companyId: input.companyId,
        type: NotificationType.OPERATION_REQUEST_REJECTED,
        title: "Pedido operacional rejeitado",
        message:
          "O administrador global rejeitou o pedido operacional. A disponibilidade da empresa não foi alterada.",
      });
      return;
    }

    await this.notifyOwner({
      companyId: input.companyId,
      type: NotificationType.OPERATION_REQUEST_APPROVED,
      title: "Pedido operacional aprovado",
      message:
        input.type === OperationRequestType.DEACTIVATE
          ? "O pedido de desactivação operacional foi aprovado."
          : "O pedido de reactivação operacional foi aprovado.",
    });

    await this.notifyOwner({
      companyId: input.companyId,
      type:
        input.type === OperationRequestType.DEACTIVATE
          ? NotificationType.OPERATIONAL_DEACTIVATION_APPLIED
          : NotificationType.OPERATIONAL_REACTIVATION_APPLIED,
      title:
        input.type === OperationRequestType.DEACTIVATE
          ? "Desactivação operacional efectivada"
          : "Reactivação operacional efectivada",
      message:
        input.type === OperationRequestType.DEACTIVATE
          ? "A empresa ficou operacionalmente inactiva. A assinatura e os dados comerciais não foram alterados."
          : "O impedimento operacional foi removido. Outros bloqueios independentes, quando existirem, mantêm-se.",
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
      Logger.error("Falha ao enviar e-mail de pedido operacional.", {
        error: error instanceof Error ? error.message : String(error),
        companyId: input.companyId,
        type: input.type,
      });
    }
  }
}

export default new OperationalNotificationService();
