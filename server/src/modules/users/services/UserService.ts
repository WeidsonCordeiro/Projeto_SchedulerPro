/**
 * ==========================================================
 * Arquivo: UserService.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Implementar as regras de negócio relacionadas
 * aos utilizadores.
 *
 * ==========================================================
 */

import { CreateUserDto } from "../dto/CreateUser.dto";
import UserRepository from "../repositories/UserRepository";
import UserMapper from "../mappers/UserMapper";
import { AppError } from "../../../errors/AppError";
import { HttpMessages } from "../../../constants/http-messages";
import { HttpStatus } from "../../../constants/http-status";
import PasswordProvider from "../../../providers/security/PasswordProvider";
import { Types } from "mongoose";
import { UpdateUserDto } from "../dto/UpdateUser.dto";
import { ChangePasswordDto } from "../dto/ChangePassword.dto";
import ResendProvider from "../../../providers/mail/ResendProvider";
import { welcomeTemplate } from "../../../providers/mail/templates/welcome.template";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import Logger from "../../../providers/logger";
import { env } from "../../../config/env";
import { Role, canAssignRole, canManageUser } from "../../../constants/roles";
import JwtProvider from "../../../providers/security/JwtProvider";
import { TokenType } from "../../../constants/token-type";
import { TokenExpiration } from "../../../constants/token-expiration";
import PasswordResetRepository from "../../auth/repositories/PasswordResetRepository";
import { randomBytes } from "crypto";
import type { UserDocument } from "../models/User.model";
import imageProvider from "../../../providers/images/CloudinaryImageProvider";
import {
  ImageEntity,
  type StoredImage,
  type UploadedFile,
} from "../../../providers/images/types";

class UserService {
  private readonly userRepository = UserRepository;
  private readonly passwordProvider = PasswordProvider;
  private readonly resendProvider = ResendProvider;
  private readonly companyRepository = CompanyRepository;
  private readonly jwtProvider = JwtProvider;
  private readonly imageProvider = imageProvider;
  private readonly passwordResetRepository = PasswordResetRepository;

  /**
   * ==========================================================
   * Cria um novo utilizador.
   * ==========================================================
   */
  public async create(dto: CreateUserDto, companyId: string, actorRole: Role) {
    /**
     * Contas CLIENT representam acesso ao portal e só existem vinculadas
     * a um cliente. A criação via /users não possui clientId e geraria
     * uma conta órfã (FAIL OPEN). O vínculo correto é criado pelo fluxo
     * de convite do cliente (POST /clients/:id/invite + aceite público).
     */
    if (dto.role === Role.CLIENT) {
      throw new AppError(
        HttpMessages.CLIENT_ROLE_FORBIDDEN,
        HttpStatus.FORBIDDEN,
      );
    }

    this.validateRoleAssignment(actorRole, dto.role);
    const exists = await this.userRepository.existsByEmail(dto.email);

    if (exists) {
      throw new AppError(
        HttpMessages.EMAIL_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
      );
    }

    const company = await this.companyRepository.findById(companyId);

    if (!company) {
      throw new AppError(HttpMessages.COMPANY_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const passwordHash = await this.passwordProvider.hash(
      randomBytes(32).toString("hex"),
    );

    const user = await this.userRepository.create({
      name: dto.name,
      email: dto.email,
      passwordHash,
      role: dto.role,
      companyId: new Types.ObjectId(companyId),
      mustChangePassword: false,
    });

    const loginUrl = `${env.frontend.FRONTEND_URL}/login`;

    const verificationToken = this.jwtProvider.generateEmailVerificationToken({
      userId: user.id,
      companyId: user.companyId.toString(),
      role: user.role,
      type: TokenType.EMAIL_VERIFICATION,
    });

    const verificationUrl = `${env.frontend.FRONTEND_URL}/verify-email?token=${verificationToken}`;

    const resetToken = this.jwtProvider.generateResetPasswordToken({
      userId: user.id,
      companyId: user.companyId.toString(),
      role: user.role,
      type: TokenType.RESET_PASSWORD,
    });

    await this.passwordResetRepository.create({
      userId: user.id,
      token: resetToken,
      expiresAt: new Date(Date.now() + TokenExpiration.RESET_PASSWORD_TOKEN),
    });

    const setPasswordUrl = `${env.frontend.FRONTEND_URL}/reset-password?token=${resetToken}`;

    const html = welcomeTemplate({
      name: user.name,
      companyName: company.name,
      loginUrl,
      verificationUrl,
      setPasswordUrl,
    });

    try {
      await this.resendProvider.send({
        to: user.email,
        subject: "Bem-vindo ao SchedulerPro",
        html,
      });

      Logger.auth(`E-mail de boas-vindas enviado para ${user.email}`);
    } catch (error) {
      Logger.error(`Falha ao enviar e-mail de boas-vindas para ${user.email}`, {
        error: error instanceof Error ? error.message : String(error),
        userId: user._id.toString(),
        companyId: company._id.toString(),
      });
    }

    return UserMapper.toResponse(user);
  }

  /**
   * ==========================================================
   * Lista todos os utilizadores.
   * ==========================================================
   */
  public async findAll(companyId: string) {
    const users = await this.userRepository.findByCompanyId(companyId);

    /**
     * A listagem de funcionários não trata CLIENT como funcionário:
     * o User com role CLIENT representa acesso ao Portal do Cliente
     * e não pertence à equipe da empresa.
     */
    return users
      .filter((user) => user.role !== Role.CLIENT)
      .map(UserMapper.toResponse);
  }

  /**
   * ==========================================================
   * Procura um utilizador pelo ID.
   * ==========================================================
   */

  public async findById(id: string, companyId: string) {
    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }
    return UserMapper.toResponse(user);
  }

  /**
   * ==========================================================
   * Remove um utilizador.
   * ==========================================================
   */
  public async delete(
    id: string,
    companyId: string,
    actorRole: Role,
  ): Promise<void> {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }
    this.assertCanManageUser(actorRole, user.role);
    await this.userRepository.softDelete(id);
  }

  /**
   * ==========================================================
   * Atualizar um utilizador.
   * ==========================================================
   */
  public async update(
    id: string,
    dto: UpdateUserDto,
    companyId: string,
    actorUserId: string,
    actorRole: Role,
  ) {
    const user = await this.userRepository.findById(id);
    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }
    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }
    if (actorUserId !== id) {
      this.assertCanManageUser(actorRole, user.role);
    }
    if (dto.role !== undefined) {
      /**
       * Alterar o role de um usuário para CLIENT também criaria uma conta
       * órfã sem clientId; o acesso ao portal deve passar pelo fluxo de
       * convite (POST /clients/:id/invite + aceite público).
       */
      if (dto.role === Role.CLIENT) {
        throw new AppError(
          HttpMessages.CLIENT_ROLE_FORBIDDEN,
          HttpStatus.FORBIDDEN,
        );
      }
      if (actorUserId === id && dto.role !== actorRole) {
        throw new AppError(
          HttpMessages.USER_NOT_PREVILEGES,
          HttpStatus.FORBIDDEN,
        );
      }
      this.validateRoleAssignment(actorRole, dto.role);
    }
    const updateData: UpdateUserDto = {};
    if (dto.name !== undefined) updateData.name = dto.name;
    if (dto.email !== undefined) updateData.email = dto.email;
    if (dto.role !== undefined) updateData.role = dto.role;
    /**
     * `avatar` é ignorado deliberadamente: a foto só muda
     * através de updatePhoto()/removePhoto(), que passam
     * pelo imageProvider.
     */

    const updatedUser = await this.userRepository.update(id, updateData);
    return UserMapper.toResponse(updatedUser!);
  }

  private validateRoleAssignment(actorRole: Role, targetRole: Role): void {
    if (!canAssignRole(actorRole, targetRole)) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private assertCanManageUser(actorRole: Role, targetRole: Role): void {
    if (!canManageUser(actorRole, targetRole)) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }
  }

  /**
   * ==========================================================
   * Localiza um funcionário para uma operação de imagem.
   *
   * Aplica, pela ordem, as três barreiras:
   *
   * 1. existe e não está soft-deleted (o repository já
   *    filtra por `deletedAt: null`);
   * 2. pertence à empresa do utilizador autenticado
   *    (tenant — nunca confiar apenas no `:id`);
   * 3. tem mesmo o perfil EMPLOYEE.
   *
   * Erros de empresa e de perfil são ambos 403 para não
   * revelar a existência do registo a terceiros.
   * ==========================================================
   */
  private async findEmployeeForPhoto(
    id: string,
    companyId: string,
  ): Promise<UserDocument> {
    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }

    if (user.role !== Role.EMPLOYEE) {
      throw new AppError(
        HttpMessages.USER_NOT_EMPLOYEE,
        HttpStatus.FORBIDDEN,
      );
    }

    return user;
  }

  /**
   * ==========================================================
   * Atualiza a foto de um funcionário.
   *
   * Delega a substituição ao `imageProvider.replace()`, que
   * valida o ficheiro novo ANTES de destruir o anterior e
   * trata a primeira foto (quando `previous` é null).
   *
   * Não existe sequência manual remove+upload aqui: isso
   * duplicaria a lógica da Parte 1.
   * ==========================================================
   */
  public async updatePhoto(
    id: string,
    file: UploadedFile,
    companyId: string,
  ) {
    const employee = await this.findEmployeeForPhoto(id, companyId);

    const avatar = await this.imageProvider.replace({
      file,
      entity: ImageEntity.EMPLOYEE,
      previous: employee.avatar ?? null,
    });

    const updatedUser = await this.userRepository.update(id, { avatar });

    if (!updatedUser) {
      /**
       * A imagem já foi enviada para o storage mas não foi
       * possível associá-la ao registo. O `publicId` fica
       * registado no log para não se tornar um órfão
       * silencioso.
       */
      Logger.error(
        "Foto enviada mas utilizador não foi atualizado",
        {
          userId: id,
          companyId,
          orphanPublicId: avatar.publicId,
        },
      );

      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    Logger.upload(`Foto do funcionário ${id} atualizada`, {
      userId: id,
      companyId,
      publicId: avatar.publicId,
    });

    return UserMapper.toResponse(updatedUser);
  }

  /**
   * ==========================================================
   * Remove a foto de um funcionário.
   *
   * Idempotente: um funcionário sem foto é um estado
   * válido, devolve o utilizador e não chama o storage.
   * Nunca se limita a apagar o campo no MongoDB deixando o
   * recurso no Cloudinary.
   * ==========================================================
   */
  public async removePhoto(id: string, companyId: string) {
    const employee = await this.findEmployeeForPhoto(id, companyId);

    if (!employee.avatar) {
      Logger.info(`Funcionário ${id} não possui foto para remover`, {
        userId: id,
        companyId,
      });

      return UserMapper.toResponse(employee);
    }

    const image: StoredImage = employee.avatar;

    await this.imageProvider.remove({ image });

    const updatedUser = await this.userRepository.update(id, { avatar: null });

    if (!updatedUser) {
      /**
       * A imagem já saiu do storage, mas o campo do MongoDB
       * continua a apontar para ela. Sem este log, a
       * referência ficaria quebrada sem rasto.
       */
      Logger.error("Foto removida mas utilizador não foi atualizado", {
        userId: id,
        companyId,
        stalePublicId: image.publicId,
      });

      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    Logger.upload(`Foto do funcionário ${id} removida`, {
      userId: id,
      companyId,
      publicId: image.publicId,
    });

    return UserMapper.toResponse(updatedUser);
  }

  /**
   * ==========================================================
   * Ativa um utilizador.
   * ==========================================================
   */
  public async activate(id: string, companyId: string, actorRole: Role) {
    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }

    this.assertCanManageUser(actorRole, user.role);

    const updatedUser = await this.userRepository.activate(id);

    return UserMapper.toResponse(updatedUser!);
  }

  /**
   * ==========================================================
   * Desativa um utilizador.
   * ==========================================================
   */
  public async deactivate(id: string, companyId: string, actorRole: Role) {
    const user = await this.userRepository.findById(id);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (user.companyId.toString() !== companyId) {
      throw new AppError(
        HttpMessages.USER_NOT_PREVILEGES,
        HttpStatus.FORBIDDEN,
      );
    }

    this.assertCanManageUser(actorRole, user.role);

    const updatedUser = await this.userRepository.deactivate(id);

    return UserMapper.toResponse(updatedUser!);
  }

  /**
   * ==========================================================
   * Atualiza a senha de um utilizador.
   * ==========================================================
   */
  public async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<void> {
    const user = await this.userRepository.findByIdWithPassword(userId);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const isValidPassword = await this.passwordProvider.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!isValidPassword) {
      throw new AppError(
        HttpMessages.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
      );
    }

    const passwordHash = await this.passwordProvider.hash(dto.newPassword);

    await this.userRepository.updatePassword(user.id, passwordHash);
  }
}

export default new UserService();
