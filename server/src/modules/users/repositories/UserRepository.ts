/**
 * ==========================================================
 * Arquivo: UserRepository.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Camada responsável por acessar os dados dos usuários.
 *
 * Nenhuma regra de negócio deve existir aqui.
 *
 * ==========================================================
 */

import { Types } from "mongoose";
import User from "../models/User.model";
import { CreateUserData, UpdateUserData } from "../types";
import { UserDocument } from "../models/User.model";
import { ClientSession } from "mongoose";
import { Role } from "../../../constants/roles";

class UserRepository {
  /**
   * Busca por ID.
   */
  public async findById(id: string | Types.ObjectId) {
    return User.findOne({ _id: id, deletedAt: null });
  }

  /**
   * Busca por email.
   *
   * Inclui passwordHash para autenticação.
   */
  public async findByEmail(email: string): Promise<UserDocument | null> {
    return User.findOne({
      email: email,
      deletedAt: null,
    }).select("+passwordHash");
  }

  /**
   * Verifica existência por email.
   */
  public async existsByEmail(email: string): Promise<boolean> {
    const exists = await User.exists({
      email: email,
      deletedAt: null,
    });

    return exists !== null;
  }

  /**
   * Cria usuário.
   */
  public async create(
    data: CreateUserData,
    session?: ClientSession,
  ): Promise<UserDocument> {
    const [user] = await User.create([data], { session });

    return user;
  }

  /**
   * Atualiza usuário.
   */
  public async update(id: string, data: UpdateUserData) {
    return User.findOneAndUpdate({ _id: id, deletedAt: null }, data, {
      new: true,
      runValidators: true,
    });
  }

  /**
   * Soft Delete.
   */
  public async softDelete(id: string): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      deletedAt: new Date(),
    });
  }

  /**
   * Atualiza data do último login.
   */
  public async updateLastLogin(id: string): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      lastLogin: new Date(),
    });
  }

  /**
   * Reseta tentativas de login.
   */
  public async resetFailedLogin(id: string): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      failedLoginAttempts: 0,
      lockUntil: null,
    });
  }

  /**
   * Incrementa tentativas de login.
   */
  public async incrementFailedLogin(id: string): Promise<number> {
    const doc = await User.findOneAndUpdate(
      { _id: id, deletedAt: null },
      {
        $inc: {
          failedLoginAttempts: 1,
        },
      },
      { new: true },
    ).select("failedLoginAttempts");

    return doc?.failedLoginAttempts ?? 0;
  }

  /**
   * Bloqueia usuário.
   */
  public async lockUser(id: string, until: Date): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      lockUntil: until,
    });
  }

  /**
   * ==========================================================
   * Busca todos os usuários de uma empresa.
   * ==========================================================
   */
  public async findByCompanyId(
    companyId: string | Types.ObjectId,
  ): Promise<UserDocument[]> {
    return User.find({
      companyId,
      deletedAt: null,
    });
  }

  /**
   * ==========================================================
   * Busca os profissionais ATIVOS de uma empresa.
   *
   * `role: { $nin: [CLIENT] }` em vez de `role: EMPLOYEE`: no
   * modelo, `EMPLOYEE` é o valor por omissão e o dono, o
   * gestor e o administrador também atendem. Excluir apenas
   * `CLIENT` é o mesmo critério de `UserService.findAll`, e é o
   * que a criação pública aceita (`requireActiveEmployee`
   * rejeita `CLIENT`, não exige `EMPLOYEE`).
   *
   * O filtro é feito na consulta, e não depois em memória como
   * em `findAll`, porque o índice `{ companyId, isActive }`
   * já existe e o catálogo público não precisa deler os campos
   * de autenticação de contas inativas.
   * ==========================================================
   */
  public async findActiveEmployeesByCompanyId(
    companyId: string | Types.ObjectId,
  ): Promise<UserDocument[]> {
    return User.find({
      companyId,
      isActive: true,
      role: { $nin: [Role.CLIENT] },
      deletedAt: null,
    }).sort({
      name: 1,
    });
  }

  /**
   * ==========================================================
   * Ativa um utilizador.
   * ==========================================================
   */
  public async activate(id: string) {
    return User.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { isActive: true },
      { new: true },
    );
  }

  /**
   * ==========================================================
   * Desativa um utilizador.
   * ==========================================================
   */
  public async deactivate(id: string) {
    return User.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { isActive: false, companyDeactivationSuspended: false },
      { new: true },
    );
  }

  /**
   * Suspende utilizadores activos (excepto OWNER) quando a empresa
   * é desactivada. Não altera soft-deletes nem contas já inactivas.
   */
  public async suspendActiveNonOwnerStaffForCompanyDeactivation(
    companyId: string | Types.ObjectId,
    session?: ClientSession,
  ): Promise<number> {
    const result = await User.updateMany(
      {
        companyId,
        role: { $ne: Role.OWNER },
        isActive: true,
        deletedAt: null,
      },
      {
        $set: {
          isActive: false,
          companyDeactivationSuspended: true,
        },
      },
      { session },
    );

    return result.modifiedCount;
  }

  /**
   * Restaura apenas utilizadores suspensos pela desactivação da empresa.
   */
  public async restoreUsersSuspendedByCompanyDeactivation(
    companyId: string | Types.ObjectId,
    session?: ClientSession,
  ): Promise<number> {
    const result = await User.updateMany(
      {
        companyId,
        companyDeactivationSuspended: true,
        deletedAt: null,
      },
      {
        $set: {
          isActive: true,
          companyDeactivationSuspended: false,
        },
      },
      { session },
    );

    return result.modifiedCount;
  }

  /**
   * ==========================================================
   * Atualiza a senha de um utilizador.
   * ==========================================================
   */
  public async updatePassword(id: string, passwordHash: string): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      passwordHash,
      mustChangePassword: false,
      passwordChangedAt: new Date(),
    });
  }
  /**
   * ==========================================================
   * Procura um utilizador por ID incluindo a palavra-passe.
   * ==========================================================
   */
  public async findByIdWithPassword(
    id: string | Types.ObjectId,
  ): Promise<UserDocument | null> {
    return User.findOne({ _id: id, deletedAt: null }).select("+passwordHash");
  }

  /**
   * ==========================================================
   * Busca dados necessários para controle de acesso.
   * ==========================================================
   */
  public async findByIdForAccessControl(
    id: string | Types.ObjectId,
  ): Promise<UserDocument | null> {
    return User.findOne({ _id: id, deletedAt: null }).select(
      "_id companyId role mustChangePassword isActive lockUntil deletedAt clientId emailVerified companyDeactivationSuspended",
    );
  }

  /**
   * ==========================================================
   * Busca o utilizador (CLIENT) vinculado a um cliente.
   * ==========================================================
   */
  public async findByClientId(
    clientId: string | Types.ObjectId,
  ): Promise<UserDocument | null> {
    return User.findOne({ clientId: clientId, deletedAt: null });
  }

  /**
   * ==========================================================
   * Busca o utilizador (CLIENT) vinculado a um cliente,
   * incluindo documentos soft-deleted.
   *
   * O índice unique de email no MongoDB continua reservando o
   * e-mail mesmo após soft delete; essa consulta permite
   * restaurar o vínculo em vez de duplicá-lo.
   * ==========================================================
   */
  public async findByClientIdIncludingDeleted(
    clientId: string | Types.ObjectId,
    companyId?: string | Types.ObjectId,
  ): Promise<UserDocument | null> {
    const filter: Record<string, unknown> = { clientId };
    if (companyId !== undefined) {
      filter.companyId = companyId;
    }

    return User.findOne(filter);
  }

  /**
   * ==========================================================
   * Busca os utilizadores (CLIENT) vinculados a uma lista de
   * clientes de uma empresa, incluindo soft-deleted.
   *
   * Usado para resolver, em lote, o estado de acesso ao portal
   * da listagem de clientes.
   * ==========================================================
   */
  public async findByClientIdsAndCompanyIncludingDeleted(
    clientIds: (string | Types.ObjectId)[],
    companyId: string | Types.ObjectId,
  ): Promise<UserDocument[]> {
    return User.find({
      clientId: { $in: clientIds },
      companyId,
    });
  }

  /**
   * ==========================================================
   * Busca por email, incluindo documentos soft-deleted.
   * ==========================================================
   */
  public async findByEmailIncludingDeleted(
    email: string,
  ): Promise<UserDocument | null> {
    return User.findOne({ email });
  }

  /**
   * ==========================================================
   * Marca o e-mail do utilizador como verificado.
   * ==========================================================
   */
  public async verifyEmail(id: string): Promise<void> {
    await User.findOneAndUpdate({ _id: id, deletedAt: null }, {
      emailVerified: true,
    });
  }

  /**
   * Serializa reservas concorrentes que partilham o mesmo funcionário.
   */
  public async touchBookingSerialization(
    id: string | Types.ObjectId,
    companyId: string | Types.ObjectId,
    session: ClientSession,
  ): Promise<void> {
    const updated = await User.findOneAndUpdate(
      { _id: id, companyId, deletedAt: null },
      { $set: { updatedAt: new Date() } },
      { session, new: false },
    );

    if (!updated) {
      return;
    }
  }
}

export default new UserRepository();
