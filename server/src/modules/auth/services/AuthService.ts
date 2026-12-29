/**
 * ==========================================================
 * Arquivo: AuthService.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Centralizar toda a regra de negócio referente à
 * autenticação dos usuários.
 *
 * O AuthService não conhece Express e não acessa o banco
 * diretamente. Toda persistência é realizada através do
 * UserRepository.
 *
 * Responsabilidades deste serviço:
 *
 * • Validar credenciais
 * • Verificar status do usuário
 * • Gerar Access Token
 * • Gerar Refresh Token
 * • Atualizar informações de login
 * • Registrar eventos de autenticação
 *
 * Fluxo principal:
 *
 * login()
 *    │
 *    ├── findUserByEmail()
 *    ├── validatePassword()
 *    ├── validateUserStatus()
 *    ├── generateTokens()
 *    ├── updateLoginInfo()
 *
 * Este serviço será utilizado por:
 *
 * • AuthController
 * • Refresh Token
 * • Logout
 * • Recuperação de Senha
 * • Alteração de Senha
 *
 * ==========================================================
 */

import UserRepository from "../../users/repositories/UserRepository";
import PasswordProvider from "../../../providers/security/PasswordProvider";
import JwtProvider from "../../../providers/security/JwtProvider";
import { AuthTokens } from "../../../providers/security/types";
import Logger from "../../../providers/logger";
import { AppError } from "../../../errors/AppError";
import { HttpStatus } from "../../../constants/http-status";
import { HttpMessages } from "../../../constants/http-messages";
import { LoginDto } from "../dto/Login.dto";
import { UserDocument } from "../../users/models/User.model";
import { LoginResult } from "../types";
import { RegisterDto } from "../dto/Register.dto";
import CompanyRepository from "../../companies/repositories/CompanyRepository";
import { CompanyDocument } from "../../companies/models/Company.model";
import { Role } from "../../../constants/roles";
import AuthMapper from "../mapper/AuthMapper";
import { TokenType } from "../../../constants/token-type";
import { TokenExpiration } from "../../../constants/token-expiration";
import PasswordResetRepository from "../repositories/PasswordResetRepository";
import ResendProvider from "../../../providers/mail/ResendProvider";
import { resetPasswordTemplate } from "../../../providers/mail/templates/reset-password.template";
import { welcomeTemplate } from "../../../providers/mail/templates/welcome.template";
import { env } from "../../../config/env";
import mongoose, { ClientSession, Types } from "mongoose";
import {
  isValidIanaTimezone,
  resolveCompanyTimezone,
} from "../../../utils/timezone";
import SessionService from "./SessionService";
import { ErrorCode } from "../../../constants/error-codes";
import { assertUserMayAuthenticateAgainstCompany } from "../utils/assert-company-active-for-auth";
import { assertUserIsActiveForAccess } from "../utils/assert-user-access-active";
import {
  LOGIN_LOCKOUT_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
} from "../../../constants/login-lockout";
import { CompanyApprovalStatus } from "../../../constants/platform";
import PriceBookService from "../../platform/services/PriceBookService";
import PlatformSettingsService from "../../platform/services/PlatformSettingsService";
import PlatformNotificationService from "../../platform/services/PlatformNotificationService";
import TrialStartService, {
  TrialStartResult,
} from "../../platform/services/TrialStartService";

export interface RegisterResult {
  email: string;
}

export interface VerifyEmailResult {
  emailVerified: boolean;
  approvalStatus: string | null;
  trialStarted: boolean;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  companyActive: boolean;
}

class AuthService {
  private readonly userRepository = UserRepository;
  private readonly passwordProvider = PasswordProvider;
  private readonly jwtProvider = JwtProvider;
  private readonly companyRepository = CompanyRepository;
  private readonly passwordResetRepository = PasswordResetRepository;
  private readonly resendProvider = ResendProvider;
  private readonly sessionService = SessionService;

  // ==========================================================
  // Métodos Públicos
  // ==========================================================

  public async register(dto: RegisterDto): Promise<RegisterResult> {
    if (!dto.company.timezone) {
      throw new AppError(HttpMessages.TIMEZONE_REQUIRED, HttpStatus.BAD_REQUEST);
    }
    if (!isValidIanaTimezone(dto.company.timezone)) {
      throw new AppError(HttpMessages.TIMEZONE_INVALID, HttpStatus.BAD_REQUEST);
    }
    if (dto.company.country !== "PT" && dto.company.country !== "BR") {
      throw new AppError(HttpMessages.COUNTRY_INVALID, HttpStatus.BAD_REQUEST);
    }
    await PriceBookService.assertActivePriceForCountry(dto.company.country);
    Logger.auth("Tentativa de registro.", {
      name: dto.name,
      email: dto.email,
      company: dto.company.name,
    });

    this.validatePasswords(dto);

    await this.validateEmail(dto.email);

    await this.validateCompany(dto.company.name);

    const session = await mongoose.startSession();
    let transactionCommitted = false;

    try {
      session.startTransaction();

      const company = await this.createCompany(dto, session);

      const user = await this.createOwner(dto, company, session);

      await session.commitTransaction();
      transactionCommitted = true;

      await this.sendWelcomeEmail(user, company);
      await this.notifyRegistration(company._id.toString(), company.approvalStatus);

      return { email: user.email };
    } catch (error) {
      Logger.error("Erro ao registar usuário.", {
        name: dto.name,
        email: dto.email,
        company: dto.company.name,
      });
      if (!transactionCommitted) {
        await session.abortTransaction();
      }
      const duplicate = this.resolveDuplicateKeyError(error);
      if (duplicate) {
        throw duplicate;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  public async login(dto: LoginDto): Promise<LoginResult> {
    Logger.auth("Tentativa de login.", {
      email: dto.email,
    });

    const user = await this.findUserByEmail(dto.email);

    this.validateUserStatus(user);

    await this.validatePassword(dto.password, user);

    await this.assertCompanyAllowsAuthentication(user);

    return this.authenticateWithSession(user);
  }

  // ==========================================================
  // Fluxo de Autenticação
  // ==========================================================

  private async authenticateWithSession(
    user: UserDocument,
    existingSessionId?: string,
  ): Promise<LoginResult> {
    const sessionId =
      existingSessionId ??
      (await this.sessionService.start(user.id))._id.toString();

    const tokens = this.generateTokens(user, sessionId);

    await this.updateLoginInfo(user);

    const { companyTimezone, companyName } =
      await this.resolveCompanyAuthContext(user.companyId);

    return {
      user: AuthMapper.toAuthUser(user, companyTimezone, companyName),
      tokens,
      mustChangePassword: user.mustChangePassword,
    };
  }

  private async resolveCompanyAuthContext(
    companyId: string | Types.ObjectId,
  ): Promise<{ companyTimezone: string; companyName: string }> {
    const company = await this.companyRepository.findById(companyId);
    return {
      companyTimezone: resolveCompanyTimezone(company?.timezone),
      companyName: company?.name ?? "",
    };
  }

  private generateTokens(user: UserDocument, sessionId: string): AuthTokens {
    const accessToken = this.jwtProvider.generateAccessToken({
      userId: user.id,
      companyId: user.companyId.toString(),
      role: user.role,
      type: TokenType.ACCESS,
      sessionId,
    });

    const refreshToken = this.jwtProvider.generateRefreshToken({
      userId: user.id,
      companyId: user.companyId.toString(),
      role: user.role,
      type: TokenType.REFRESH,
      sessionId,
    });

    return {
      accessToken,
      refreshToken,
    };
  }

  private async updateLoginInfo(user: UserDocument): Promise<void> {
    user.lastLogin = new Date();
    user.failedLoginAttempts = 0;
    user.lockUntil = null;

    Logger.auth(HttpMessages.LOGIN_UPDATED, {
      userId: user.id,
    });

    await user.save();
  }

  /**
   * ==========================================================
   * Renova o Access Token utilizando o Refresh Token.
   * ==========================================================
   */
  public async refresh(refreshToken: string): Promise<LoginResult> {
    Logger.auth("Tentativa de renovação do token.");

    const payload = this.jwtProvider.verifyRefreshToken(refreshToken);

    Logger.auth("Refresh token validado.", {
      userId: payload.userId,
    });

    if (!payload.sessionId) {
      throw new AppError(
        HttpMessages.INVALID_SESSION,
        HttpStatus.UNAUTHORIZED,
        undefined,
        ErrorCode.INVALID_SESSION,
      );
    }

    await this.sessionService.validate(payload.sessionId, payload.userId);

    const user = await this.userRepository.findById(payload.userId);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    Logger.auth("Usuário encontrado.", {
      userId: user.id,
    });

    this.validateUserStatus(user);

    await this.assertCompanyAllowsAuthentication(user);

    return this.authenticateWithSession(user, payload.sessionId);
  }

  /**
   * ==========================================================
   * Encerra a sessão atual.
   * ==========================================================
   */
  public async logout(sessionId?: string): Promise<void> {
    await this.sessionService.revoke(sessionId);
  }

  // ==========================================================
  // Validações
  // ==========================================================

  private async findUserByEmail(email: string) {
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      Logger.security(HttpMessages.USER_NOT_FOUND, {
        email,
      });

      throw new AppError(
        HttpMessages.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
      );
    }

    Logger.auth(HttpMessages.USER_FOUND, {
      email,
    });

    return user;
  }

  /**
   * ==========================================================
   * Valida a senha informada.
   *
   * A comparação é realizada utilizando bcrypt através
   * do PasswordProvider.
   *
   * Lança AppError caso a senha seja inválida.
   * ==========================================================
   */

  private async validatePassword(
    password: string,
    user: UserDocument,
  ): Promise<void> {
    const valid = await this.passwordProvider.compare(
      password,
      user.passwordHash,
    );

    if (!valid) {
      Logger.security(HttpMessages.INVALID_CREDENTIALS, {
        email: user.email,
      });

      await this.recordFailedLoginAttempt(user.id);

      throw new AppError(
        HttpMessages.INVALID_CREDENTIALS,
        HttpStatus.UNAUTHORIZED,
      );
    }

    Logger.auth(HttpMessages.PASSWORD_VALID, {
      email: user.email,
    });
  }

  private async recordFailedLoginAttempt(userId: string): Promise<void> {
    const attempts = await this.userRepository.incrementFailedLogin(userId);

    if (attempts < MAX_FAILED_LOGIN_ATTEMPTS) {
      return;
    }

    const lockUntil = new Date(Date.now() + LOGIN_LOCKOUT_MS);
    await this.userRepository.lockUser(userId, lockUntil);

    Logger.security(HttpMessages.ACCOUNT_LOCKED, {
      userId,
      attempts,
      lockUntil: lockUntil.toISOString(),
    });
  }

  /**
   * ==========================================================
   * Valida se o usuário pode acessar o sistema.
   *
   * Regras atuais:
   *
   * • Usuário ativo
   * • Conta não bloqueada
   *
   * Futuramente:
   *
   * • E-mail confirmado
   * • MFA habilitado
   * • Empresa ativa
   * ==========================================================
   */

  private validateUserStatus(user: UserDocument): void {
    assertUserIsActiveForAccess(user);

    const locked =
      user.lockUntil != null && user.lockUntil.getTime() > Date.now();

    if (locked) {
      throw new AppError(HttpMessages.USER_BLOCKED, HttpStatus.FORBIDDEN);
    }

    if (!user.emailVerified) {
      throw new AppError(HttpMessages.EMAIL_NOT_VERIFIED, HttpStatus.FORBIDDEN);
    }
  }

  private async assertCompanyAllowsAuthentication(
    user: UserDocument,
  ): Promise<void> {
    const company = await this.companyRepository.findById(user.companyId);
    await assertUserMayAuthenticateAgainstCompany(user, company);
  }

  /**
   * ==========================================================
   * Retorna os dados do usuário autenticado.
   *
   * Utilizado para validar o Access Token e obter
   * as informações básicas do usuário logado.
   * ==========================================================
   */
  public async me(userId: string) {
    const user = await this.userRepository.findById(userId);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    const { companyTimezone, companyName } =
      await this.resolveCompanyAuthContext(user.companyId);

    return {
      ...AuthMapper.toAuthUser(user, companyTimezone, companyName),
      mustChangePassword: user.mustChangePassword,
    };
  }

  /**
   * ==========================================================
   * Valida se a senha e a confirmação são iguais.
   *
   * Esta validação é realizada antes de qualquer acesso ao
   * banco de dados para evitar operações desnecessárias.
   *
   * ==========================================================
   */
  private validatePasswords(dto: RegisterDto): void {
    if (dto.password !== dto.confirmPassword) {
      throw new AppError(
        HttpMessages.PASSWORDS_DO_NOT_MATCH,
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  /**
   * ==========================================================
   * Verifica se já existe um usuário cadastrado com o
   * e-mail informado.
   *
   * Lança AppError caso o e-mail já esteja em uso.
   * ==========================================================
   */
  private async validateEmail(email: string): Promise<void> {
    const exists = await this.userRepository.existsByEmail(email);

    if (exists) {
      throw new AppError(
        HttpMessages.EMAIL_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
      );
    }
  }

  /**
   * ==========================================================
   * Verifica se já existe uma empresa cadastrada com o
   * nome informado.
   *
   * Lança AppError caso a empresa já exista.
   * ==========================================================
   */
  private async validateCompany(name: string): Promise<void> {
    const company = await this.companyRepository.findByName(name);

    if (company) {
      throw new AppError(
        HttpMessages.COMPANY_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
      );
    }
  }

  private resolveDuplicateKeyError(error: unknown): AppError | null {
    if (
      typeof error !== "object" ||
      error === null ||
      !("code" in error) ||
      (error as { code?: number }).code !== 11000
    ) {
      return null;
    }

    const duplicate = error as {
      keyPattern?: Record<string, unknown>;
      keyValue?: Record<string, unknown>;
      message?: string;
    };
    const fields = [
      ...Object.keys(duplicate.keyPattern ?? {}),
      ...Object.keys(duplicate.keyValue ?? {}),
    ];
    const message = duplicate.message ?? "";

    if (fields.includes("email") || /index:\s+email_/i.test(message)) {
      return new AppError(
        HttpMessages.EMAIL_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
      );
    }

    if (fields.includes("name") || /index:\s+name_/i.test(message)) {
      return new AppError(
        HttpMessages.COMPANY_ALREADY_EXISTS,
        HttpStatus.CONFLICT,
      );
    }

    return new AppError(
      HttpMessages.COMPANY_ALREADY_EXISTS,
      HttpStatus.CONFLICT,
    );
  }

  // ==========================================================
  // Criação
  // ==========================================================

  private async createCompany(
    dto: RegisterDto,
    session: ClientSession,
  ): Promise<CompanyDocument> {
    const settings = await PlatformSettingsService.getOrCreate();
    const approvalRequired = settings.requireCompanyApproval;

    return this.companyRepository.create(
      {
        name: dto.company.name,
        timezone: dto.company.timezone,
        country: dto.company.country,
        isActive: false,
        approvalRequired,
        approvalStatus: approvalRequired
          ? CompanyApprovalStatus.PENDING
          : CompanyApprovalStatus.NOT_REQUIRED,
      },
      session,
    );
  }

  private async notifyRegistration(
    companyId: string,
    approvalStatus?: string | null,
  ): Promise<void> {
    try {
      await PlatformNotificationService.notifyActiveAdministrators(
        "REGISTRATION_CREATED",
        companyId,
      );
      if (approvalStatus === CompanyApprovalStatus.NOT_REQUIRED) {
        await PlatformNotificationService.notifyActiveAdministrators(
          "REGISTRATION_NOT_REQUIRED",
          companyId,
        );
      }
    } catch (error) {
      Logger.error("Falha ao registar notificação de novo registo.", {
        error: error instanceof Error ? error.message : String(error),
        companyId,
      });
    }
  }

  private async createOwner(
    dto: RegisterDto,
    company: CompanyDocument,
    session: ClientSession,
  ): Promise<UserDocument> {
    const passwordHash = await this.passwordProvider.hash(dto.password);

    return this.userRepository.create(
      {
        name: dto.name,
        email: dto.email,
        passwordHash,
        companyId: company._id,
        role: Role.OWNER,
        mustChangePassword: false,
      },
      session,
    );
  }

  /**
   * ==========================================================
   * Solicita a recuperação da palavra-passe.
   * ==========================================================
   */
  public async forgotPassword(email: string): Promise<void> {
    const user = await UserRepository.findByEmail(email);

    /**
     * Não revela se o utilizador existe.
     */
    if (!user) {
      return;
    }

    const token = JwtProvider.generateResetPasswordToken({
      userId: user._id.toString(),
      companyId: user.companyId.toString(),
      role: user.role,
      type: TokenType.RESET_PASSWORD,
    });

    await this.passwordResetRepository.create({
      userId: user._id.toString(),
      token,
      expiresAt: new Date(Date.now() + TokenExpiration.RESET_PASSWORD_TOKEN),
    });

    const resetUrl = `${env.frontend.FRONTEND_URL}/reset-password?token=${token}`;

    const html = resetPasswordTemplate({
      name: user.name,
      resetUrl,
    });

    /**
     * A falha do provider não é silenciosamente ignorada: o erro é
     * registado (com detalhe) para diagnóstico. A resposta HTTP
     * continua a ser 200 (anti-enumeração), preservando o desenho
     * existente do fluxo de recuperação.
     */
    try {
      await this.resendProvider.send({
        to: user.email,
        subject: "Recuperação de palavra-passe",
        html,
      });

      Logger.auth(`Token de recuperação enviado para ${user.email}`);
    } catch (error) {
      Logger.error(
        `Falha ao enviar e-mail de recuperação para ${user.email}`,
        {
          error: error instanceof Error ? error.message : String(error),
          userId: user._id.toString(),
        },
      );
    }
  }

  /**
   * ==========================================================
   * Redefine a palavra-passe do utilizador.
   * ==========================================================
   */
  public async resetPassword(token: string, password: string): Promise<void> {
    const resetToken = await this.passwordResetRepository.findByToken(token);

    if (!resetToken) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.BAD_REQUEST);
    }

    if (resetToken.usedAt) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.BAD_REQUEST);
    }

    if (resetToken.expiresAt < new Date()) {
      throw new AppError(HttpMessages.TOKEN_EXPIRED, HttpStatus.BAD_REQUEST);
    }

    const payload = this.jwtProvider.verifyResetPasswordToken(token);

    const user = await this.userRepository.findById(payload.userId);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    user.passwordHash = await this.passwordProvider.hash(password);

    user.passwordChangedAt = new Date();

    user.lastPasswordResetAt = new Date();

    user.mustChangePassword = false;

    await user.save();

    await this.passwordResetRepository.invalidate(token);

    Logger.auth(`Palavra-passe redefinida para o utilizador ${user.email}`);
  }

  /**
   * ==========================================================
   * Envia o e-mail de boas-vindas ao usuário.
   * ==========================================================
   */
  private async sendWelcomeEmail(
    user: UserDocument,
    company: CompanyDocument,
  ): Promise<void> {
    try {
      const loginUrl = `${env.frontend.FRONTEND_URL}/login`;

      const verificationToken = this.jwtProvider.generateEmailVerificationToken({
        userId: user.id,
        companyId: user.companyId.toString(),
        role: user.role,
        type: TokenType.EMAIL_VERIFICATION,
      });

      const verificationUrl = `${env.frontend.FRONTEND_URL}/verify-email?token=${verificationToken}`;

      const html = welcomeTemplate({
        name: user.name,
        companyName: company.name,
        loginUrl,
        verificationUrl,
      });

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
  }

  /**
   * ==========================================================
   * Verifica o e-mail de um utilizador.
   * ==========================================================
   */
  public async verifyEmail(token: string): Promise<VerifyEmailResult> {
    const payload = this.jwtProvider.verifyEmailVerificationToken(token);

    if (payload.type !== TokenType.EMAIL_VERIFICATION) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.UNAUTHORIZED);
    }

    const user = await this.userRepository.findById(payload.userId);

    if (!user) {
      throw new AppError(HttpMessages.USER_NOT_FOUND, HttpStatus.NOT_FOUND);
    }

    if (
      !payload.companyId ||
      payload.companyId !== user.companyId.toString()
    ) {
      throw new AppError(HttpMessages.INVALID_TOKEN, HttpStatus.UNAUTHORIZED);
    }

    if (!user.emailVerified) {
      await this.userRepository.verifyEmail(payload.userId);
    }

    const trial = await TrialStartService.evaluateAndStart(
      user.companyId.toString(),
    );

    return this.toVerifyEmailResult(trial);
  }

  public async resendVerification(email: string): Promise<void> {
    const user = await this.userRepository.findByEmail(email);

    if (!user || user.emailVerified) {
      return;
    }

    const company = await this.companyRepository.findById(user.companyId);
    if (!company) {
      return;
    }

    await this.sendWelcomeEmail(user, company);
  }

  private toVerifyEmailResult(trial: TrialStartResult): VerifyEmailResult {
    return {
      emailVerified: true,
      approvalStatus: trial.approvalStatus,
      trialStarted: Boolean(trial.trialStartedAt),
      trialStartedAt: trial.trialStartedAt
        ? trial.trialStartedAt.toISOString()
        : null,
      trialEndsAt: trial.trialEndsAt ? trial.trialEndsAt.toISOString() : null,
      companyActive: trial.companyActive,
    };
  }
}

export default new AuthService();
