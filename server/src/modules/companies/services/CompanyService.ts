/**
 * ==========================================================
 * Arquivo: CompanyService.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Implementar as regras de negócio relacionadas
 * às empresas.
 *
 * ==========================================================
 */

import CompanyMapper from "../mappers/CompanyMapper";
import CompanyRepository from "../repositories/CompanyRepository";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import { UpdateCompanyDto } from "../dto/UpdateCompany.dto";
import { isValidIanaTimezone } from "../../../utils/timezone";
import { Types } from "mongoose";
import { CompanyDocument } from "../models/Company.model";
import imageProvider from "../../../providers/images/CloudinaryImageProvider";
import Logger from "../../../providers/logger";
import UserRepository from "../../users/repositories/UserRepository";
import AppointmentRepository from "../../appointments/repositories/AppointmentRepository";
import { withCompanyLifecycleTransaction } from "./company-lifecycle-transaction";
import type { ClientSession } from "mongoose";
import SubscriptionService from "../../platform/services/SubscriptionService";
import IndependentOperationalBlockService from "../../platform/services/IndependentOperationalBlockService";
import {
  ImageEntity,
  type StoredImage,
  type UploadedFile,
} from "../../../providers/images/types";

class CompanyService {
  private readonly imageProvider = imageProvider;

  private ensureValidId(id: string): void {
    if (!Types.ObjectId.isValid(id)) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
  }

  private ensureTenant(id: string, companyId: string): void {
    this.ensureValidId(id);
    if (id !== companyId) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
  }

  private hasCommercialSnapshot(company: CompanyDocument): boolean {
    return Boolean(
      company.country &&
        company.approvalRequired != null &&
        company.approvalStatus,
    );
  }

  private async hasCompletedFirstActivation(
    company: CompanyDocument,
  ): Promise<boolean> {
    if (!this.hasCommercialSnapshot(company)) {
      return true;
    }

    const current = await SubscriptionService.findCurrentByCompanyId(
      company.id,
    );
    return Boolean(current?.trialStartedAt);
  }

  private async toTenantResponse(company: CompanyDocument) {
    return {
      ...CompanyMapper.toResponse(company),
      approvalStatus: company.approvalStatus ?? null,
      operationalReactivationAllowed:
        await this.hasCompletedFirstActivation(company),
    };
  }
  /**
   * ==========================================================
   * Procura uma empresa pelo ID.
   * ==========================================================
   */
  public async findById(id: string, companyId: string) {
    this.ensureTenant(id, companyId);
    const company = await CompanyRepository.findById(id);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    return this.toTenantResponse(company);
  }

  /**
   * ==========================================================
   * Procura todas as empresas.
   * ==========================================================
   */
  public async findAll(companyId: string) {
    const companies = await CompanyRepository.findAll(companyId);

    return Promise.all(companies.map((company) => this.toTenantResponse(company)));
  }

  /**
   * ==========================================================
   * Cria uma empresa.
   * ==========================================================
   */
  public async create() {}

  /**
   * ==========================================================
   * Atualiza uma empresa.
   * ==========================================================
   */
  public async update(id: string, data: UpdateCompanyDto, companyId: string) {
    this.ensureTenant(id, companyId);
    if (data.timezone !== undefined && !isValidIanaTimezone(data.timezone)) {
      throw new AppError(HttpMessages.TIMEZONE_INVALID, HttpStatus.BAD_REQUEST);
    }
    const company = await CompanyRepository.findById(id);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const updateData: UpdateCompanyDto = {};
    if (data.name !== undefined) updateData.name = data.name;
    if (data.timezone !== undefined) updateData.timezone = data.timezone;

    const updatedCompany = await CompanyRepository.update(id, updateData);

    return this.toTenantResponse(updatedCompany!);
  }

  /**
   * ==========================================================
   * Localiza uma empresa para uma operação de logo.
   *
   * Aplica, pela ordem, as barreiras:
   *
   * 1. existe e não está soft-deleted (o repository filtra por
   *    `deletedAt: null`);
   * 2. é a própria empresa do utilizador autenticado (tenant —
   *    a empresa é identificada pelo próprio `_id`, e o
   *    `companyId` do token tem de ser igual a esse `_id`).
   *
   * Segue o padrão de tenant do módulo Company: ninguém de
   * outra empresa pode operar sobre uma empresa cujo `_id` não
   * seja o do próprio token; o erro é 404 (mesma semântica do
   * `findById`/`update` existentes).
   * ==========================================================
   */
  private async findCompanyForLogo(
    id: string,
    companyId: string,
  ): Promise<CompanyDocument> {
    this.ensureTenant(id, companyId);

    const company = await CompanyRepository.findById(id);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    return company;
  }

  /**
   * ==========================================================
   * Envia ou substitui a logo de uma empresa.
   *
   * Delega a substituição ao `imageProvider.replace()`, que
   * valida o ficheiro novo ANTES de destruir o anterior e
   * trata a primeira logo (quando `previous` é null).
   *
   * Não existe sequência manual remove+upload aqui: isso
   * duplicaria a lógica do provider.
   * ==========================================================
   */
  public async updateLogo(id: string, file: UploadedFile, companyId: string) {
    const company = await this.findCompanyForLogo(id, companyId);

    const logo = await this.imageProvider.replace({
      file,
      entity: ImageEntity.COMPANY,
      previous: company.logo ?? null,
    });

    const updatedCompany = await CompanyRepository.updateLogo(id, logo);

    if (!updatedCompany) {
      /**
       * A imagem já foi enviada para o storage mas não foi
       * possível associá-la ao registo. O `publicId` fica
       * registado no log para não se tornar um órfão
       * silencioso.
       */
      Logger.error("Logo enviado mas empresa não foi atualizada", {
        id,
        companyId,
        orphanPublicId: logo.publicId,
      });

      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    Logger.upload(`Logo da empresa ${id} atualizada`, {
      id,
      companyId,
      publicId: logo.publicId,
    });

    return this.toTenantResponse(updatedCompany);
  }

  /**
   * ==========================================================
   * Remove a logo de uma empresa.
   *
   * Idempotente: uma empresa sem logo é um estado válido,
   * devolve a empresa e não chama o storage. Nunca se limita
   * a apagar o campo no MongoDB deixando o recurso no
   * Cloudinary.
   * ==========================================================
   */
  public async removeLogo(id: string, companyId: string) {
    const company = await this.findCompanyForLogo(id, companyId);

    if (!company.logo) {
      Logger.info(`Empresa ${id} não possui logo para remover`, {
        id,
        companyId,
      });

      return this.toTenantResponse(company);
    }

    const image: StoredImage = company.logo;

    await this.imageProvider.remove({ image });

    const updatedCompany = await CompanyRepository.updateLogo(id, null);

    if (!updatedCompany) {
      /**
       * A imagem já saiu do storage, mas o campo do MongoDB
       * continua a apontar para ela. Sem este log, a
       * referência ficaria quebrada sem rasto.
       */
      Logger.error("Logo removido mas empresa não foi atualizada", {
        id,
        companyId,
        stalePublicId: image.publicId,
      });

      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    Logger.upload(`Logo da empresa ${id} removida`, {
      id,
      companyId,
      publicId: image.publicId,
    });

    return this.toTenantResponse(updatedCompany);
  }

  /**
   * ==========================================================
   * Remove uma empresa.
   * ==========================================================
   */
  public async delete(id: string, companyId: string): Promise<void> {
    this.ensureTenant(id, companyId);
    const company = await CompanyRepository.findById(id);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    await withCompanyLifecycleTransaction(async (session: ClientSession) => {
      const referenceNow = new Date();

      const locked = await CompanyRepository.touchBookingSerialization(id, session);

      if (!locked) {
        throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
      }

      const hasOpen = await AppointmentRepository.hasOpenAppointmentsForCompany(
        id,
        referenceNow,
        { session },
      );

      if (hasOpen) {
        throw new AppError(
          HttpMessages.COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS,
          HttpStatus.CONFLICT,
          undefined,
          "COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS",
        );
      }

      const stillActive = await CompanyRepository.touchBookingSerialization(
        id,
        session,
      );

      if (!stillActive) {
        throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
      }

      const stillHasOpen =
        await AppointmentRepository.hasOpenAppointmentsForCompany(
          id,
          referenceNow,
          { session },
        );

      if (stillHasOpen) {
        throw new AppError(
          HttpMessages.COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS,
          HttpStatus.CONFLICT,
          undefined,
          "COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS",
        );
      }

      const hasOpenCommitted =
        await AppointmentRepository.hasOpenAppointmentsForCompany(
          id,
          referenceNow,
        );

      if (hasOpenCommitted) {
        throw new AppError(
          HttpMessages.COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS,
          HttpStatus.CONFLICT,
          undefined,
          "COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS",
        );
      }

      const hasOpenCommittedFinal =
        await AppointmentRepository.hasOpenAppointmentsForCompany(
          id,
          referenceNow,
        );

      if (hasOpenCommittedFinal) {
        throw new AppError(
          HttpMessages.COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS,
          HttpStatus.CONFLICT,
          undefined,
          "COMPANY_DELETE_BLOCKED_OPEN_APPOINTMENTS",
        );
      }

      const closed = await CompanyRepository.softDelete(id, session);

      if (!closed) {
        throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
      }
    });
  }

  /**
   * ==========================================================
   * Ativa uma empresa.
   * ==========================================================
   */
  public async activate(id: string, companyId: string) {
    this.ensureTenant(id, companyId);
    throw new AppError(
      HttpMessages.COMPANY_OPERATION_REQUEST_REQUIRED,
      HttpStatus.FORBIDDEN,
    );
  }

  /**
   * ==========================================================
   * Desativa uma empresa.
   * ==========================================================
   */
  public async deactivate(id: string, companyId: string) {
    this.ensureTenant(id, companyId);
    throw new AppError(
      HttpMessages.COMPANY_OPERATION_REQUEST_REQUIRED,
      HttpStatus.FORBIDDEN,
    );
  }

  public async applyOperationalDeactivation(
    id: string,
    session: ClientSession,
  ) {
    const company = await CompanyRepository.findById(id, { session });

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const deactivated =
      company.isActive === false
        ? company
        : await CompanyRepository.deactivate(id, session);

    if (!deactivated) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    await UserRepository.suspendActiveNonOwnerStaffForCompanyDeactivation(
      id,
      session,
    );

    return deactivated;
  }

  public async applyOperationalReactivation(
    id: string,
    session: ClientSession,
  ) {
    const company = await CompanyRepository.findById(id, { session });

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (!(await this.hasCompletedFirstActivation(company))) {
      throw new AppError(
        HttpMessages.COMPANY_FIRST_ACTIVATION_REQUIRED,
        HttpStatus.FORBIDDEN,
      );
    }

    const activated =
      company.isActive === true
        ? company
        : await CompanyRepository.activate(id, session);

    if (!activated) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    await CompanyRepository.touchAccessSerialization(id, session);

    const independentBlock =
      await IndependentOperationalBlockService.hasIndependentBlock(id, session);

    if (!independentBlock) {
      await UserRepository.restoreUsersSuspendedByCompanyDeactivation(
        id,
        session,
      );
    }

    return activated;
  }

  public async hasCompletedFirstActivationFor(companyId: string) {
    const company = await CompanyRepository.findById(companyId);
    if (!company) {
      return false;
    }
    return this.hasCompletedFirstActivation(company);
  }
}

export default new CompanyService();
