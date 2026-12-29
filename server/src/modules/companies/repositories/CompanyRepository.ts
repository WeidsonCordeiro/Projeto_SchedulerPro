/**
 * ==========================================================
 * Arquivo: CompanyRepository.ts
 * ----------------------------------------------------------
 * Responsabilidade:
 *
 * Camada responsável por acessar os dados das empresas.
 *
 * Nenhuma regra de negócio deve existir aqui.
 *
 * Toda operação relacionada à persistência de empresas
 * deve passar por este repositório.
 *
 * ==========================================================
 */

import Company, { CompanyDocument } from "../models/Company.model";
import { CreateCompanyDto, UpdateCompanyDto } from "../types";
import { Types } from "mongoose";
import { ClientSession } from "mongoose";
import { StoredImage } from "../../../providers/images/types";

class CompanyRepository {
  /**
   * ==========================================================
   * Busca uma empresa pelo ID.
   *
   * Apenas empresas não removidas.
   * ==========================================================
   */
  public async findById(
    id: string | Types.ObjectId,
    options?: { session?: ClientSession },
  ): Promise<CompanyDocument | null> {
    let query = Company.findOne({
      _id: id,
      deletedAt: null,
    });

    if (options?.session) {
      query = query.session(options.session);
    }

    return query;
  }

  /**
   * ==========================================================
   * Busca uma empresa pelo nome.
   *
   * Apenas empresas não removidas.
   * ==========================================================
   */
  public async findByName(name: string): Promise<CompanyDocument | null> {
    return Company.findOne({
      name: name.trim(),
      deletedAt: null,
    });
  }

  /**
   * ==========================================================
   * Busca todas as empresas.
   * ==========================================================
   */
  public async findAll(
    companyId: string | Types.ObjectId,
  ): Promise<CompanyDocument[]> {
    return Company.find({
      _id: companyId,
      deletedAt: null,
    });
  }

  /**
   * ==========================================================
   * Lista empresas operacionais (ativas e não eliminadas).
   *
   * Usado por processamentos em lote multi-tenant.
   * ==========================================================
   */
  public async findAllActiveNotDeleted(): Promise<CompanyDocument[]> {
    return Company.find({
      deletedAt: null,
      isActive: true,
    });
  }

  public async findAllNotDeleted(): Promise<CompanyDocument[]> {
    return Company.find({
      deletedAt: null,
    });
  }

  /**
   * ==========================================================
   * Ativa uma empresa.
   * ==========================================================
   */
  public async activate(
    id: string,
    session?: ClientSession,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { isActive: true },
      { new: true, ...(session ? { session } : {}) },
    );
  }

  /**
   * ==========================================================
   * Desativa uma empresa.
   * ==========================================================
   */
  public async deactivate(
    id: string,
    session?: ClientSession,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { isActive: false },
      { new: true, ...(session ? { session } : {}) },
    );
  }

  /**
   * ==========================================================
   * Cria uma nova empresa.
   * ==========================================================
   */
  public async create(
    data: CreateCompanyDto,
    session?: ClientSession,
  ): Promise<CompanyDocument> {
    const [company] = await Company.create([data], { session });

    return company;
  }

  /**
   * ==========================================================
   * Atualiza uma empresa.
   * ==========================================================
   */
  public async update(
    id: string,
    data: UpdateCompanyDto,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      data,
      { new: true, runValidators: true },
    );
  }

  /**
   * ==========================================================
   * Persiste apenas a logo da empresa.
   *
   * O repository não conhece o storage: recebe um
   * `StoredImage | null` pronto a gravar.
   * ==========================================================
   */
  public async updateLogo(
    id: string,
    logo: StoredImage | null,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { logo },
      { new: true, runValidators: true },
    );
  }

  /**
   * Serializa reservas e exclusão lógica que partilham a mesma empresa.
   */
  public async touchBookingSerialization(
    id: string | Types.ObjectId,
    session: ClientSession,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $inc: { bookingSerializationVersion: 1 } },
      { session, new: true },
    );
  }

  /**
   * Serializa mutações de autorização efectiva com a reactivação operacional.
   */
  public async touchAccessSerialization(
    id: string | Types.ObjectId,
    session: ClientSession,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { $currentDate: { updatedAt: true } },
      { session, new: true },
    );
  }

  /**
   * ==========================================================
   * Remove logicamente uma empresa.
   * ==========================================================
   */
  public async softDelete(
    id: string,
    session?: ClientSession,
  ): Promise<CompanyDocument | null> {
    return Company.findOneAndUpdate(
      { _id: id, deletedAt: null },
      { deletedAt: new Date(), isActive: false },
      { new: true, ...(session ? { session } : {}) },
    );
  }
}

export default new CompanyRepository();
