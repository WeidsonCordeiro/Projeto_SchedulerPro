import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

vi.mock("../../../src/providers/mail/ResendProvider", () => ({
  default: { send: vi.fn().mockResolvedValue(undefined) },
}));

import app from "../../../src/app";
import AuthService from "../../../src/modules/auth/services/AuthService";
import Company from "../../../src/modules/companies/models/Company.model";
import User from "../../../src/modules/users/models/User.model";
import Session from "../../../src/modules/auth/models/Session.model";
import Subscription from "../../../src/modules/platform/models/Subscription.model";
import PlatformAudit from "../../../src/modules/platform/models/PlatformAudit.model";
import PlatformAdministrator from "../../../src/modules/platform/models/PlatformAdministrator.model";
import PlatformActivationToken from "../../../src/modules/platform/models/PlatformActivationToken.model";
import PlatformInitialAdmin from "../../../src/modules/platform/models/PlatformInitialAdmin.model";
import PlatformSession from "../../../src/modules/platform/models/PlatformSession.model";
import PlatformSettings from "../../../src/modules/platform/models/PlatformSettings.model";
import PlatformNotification from "../../../src/modules/platform/models/PlatformNotification.model";
import OperationRequest from "../../../src/modules/platform/models/OperationRequest.model";
import Notification from "../../../src/modules/notifications/models/Notification.model";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import IndependentOperationalBlockService from "../../../src/modules/platform/services/IndependentOperationalBlockService";
import OperationalNotificationService from "../../../src/modules/platform/services/OperationalNotificationService";
import PlatformNotificationService from "../../../src/modules/platform/services/PlatformNotificationService";
import { NotificationType } from "../../../src/modules/notifications";
import UserRepository from "../../../src/modules/users/repositories/UserRepository";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import PasswordProvider from "../../../src/providers/security/PasswordProvider";
import ResendProvider from "../../../src/providers/mail/ResendProvider";
import { TokenType } from "../../../src/constants/token-type";
import { Role } from "../../../src/constants/roles";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  PlatformPermission,
} from "../../../src/constants/platform";

let replSet: MongoMemoryReplSet | undefined;
let adminSession: { cookies: string[]; secret: string } | undefined;

async function connectTestDatabase(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 120_000 }],
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    Company.syncIndexes(),
    User.syncIndexes(),
    Subscription.syncIndexes(),
    PlatformAdministrator.syncIndexes(),
    PlatformActivationToken.syncIndexes(),
    PlatformInitialAdmin.syncIndexes(),
    PlatformNotification.syncIndexes(),
    PlatformSettings.syncIndexes(),
    OperationRequest.syncIndexes(),
  ]);
}

async function createActivatedAdmin(permissions?: string[]) {
  const created = await PlatformInitialAdminService.run({
    email: env.platform.INITIAL_ADMIN_EMAIL,
    secret: env.platform.INITIAL_ADMIN_SECRET,
    password: env.platform.INITIAL_ADMIN_PASSWORD,
  });
  const setup = await request(app)
    .post("/api/platform/activate")
    .send({ token: created.activationToken });
  const totpCode = TotpProvider.generateCode(setup.body.data.secret);
  await request(app).post("/api/platform/activate/confirm").send({
    token: created.activationToken,
    totpCode,
  });

  if (permissions) {
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions },
    );
  }

  const login = await request(app).post("/api/platform/auth/login").send({
    email: env.platform.INITIAL_ADMIN_EMAIL,
    password: env.platform.INITIAL_ADMIN_PASSWORD,
    totpCode: TotpProvider.generateCode(setup.body.data.secret),
  });

  return {
    cookies: login.headers["set-cookie"] as string[],
    secret: setup.body.data.secret as string,
  };
}

function registerPayload(suffix: string) {
  return {
    name: "Owner Teste",
    email: `owner-${suffix}@example.com`,
    password: "password123",
    confirmPassword: "password123",
    company: {
      name: `empresa-${suffix}`,
      timezone: "Europe/Lisbon",
      country: "PT",
    },
  };
}

async function verificationTokenFor(email: string) {
  const user = await User.findOne({ email });
  return JwtProvider.generateEmailVerificationToken({
    userId: user!._id.toString(),
    companyId: user!.companyId.toString(),
    role: user!.role,
    type: TokenType.EMAIL_VERIFICATION,
  });
}

async function loginAs(email: string) {
  const result = await AuthService.login({
    email,
    password: "password123",
  });
  return [
    `accessToken=${result.tokens.accessToken}`,
    `refreshToken=${result.tokens.refreshToken}`,
  ];
}

async function loginExistingAdmin() {
  const login = await request(app).post("/api/platform/auth/login").send({
    email: env.platform.INITIAL_ADMIN_EMAIL,
    password: env.platform.INITIAL_ADMIN_PASSWORD,
    totpCode: TotpProvider.generateCode(adminSession!.secret),
  });
  adminSession = {
    cookies: login.headers["set-cookie"] as string[],
    secret: adminSession!.secret,
  };
  return adminSession;
}

async function startOperationalCompany(suffix: string) {
  const admin = adminSession ?? (await loginExistingAdmin());
  await AuthService.register(registerPayload(suffix));
  const token = await verificationTokenFor(`owner-${suffix}@example.com`);
  await request(app).get("/api/auth/verify-email").query({ token });
  const company = await Company.findOne({ name: `empresa-${suffix}` });
  await request(app)
    .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
    .set("Cookie", admin.cookies);
  const ownerCookies = await loginAs(`owner-${suffix}@example.com`);
  return {
    admin,
    company: (await Company.findById(company!._id))!,
    ownerCookies,
  };
}

async function createStaff(input: {
  companyId: mongoose.Types.ObjectId;
  email: string;
  role: Role;
  isActive?: boolean;
  companyDeactivationSuspended?: boolean;
}) {
  return User.create({
    name: input.email,
    email: input.email,
    passwordHash: await PasswordProvider.hash("password123"),
    companyId: input.companyId,
    role: input.role,
    emailVerified: true,
    isActive: input.isActive ?? true,
    companyDeactivationSuspended: input.companyDeactivationSuspended ?? false,
  });
}

describe("fase 3: gestão operacional", () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await PlatformSettingsService.getOrCreate();
    adminSession = await createActivatedAdmin();
  }, 180_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet?.stop();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.mocked(ResendProvider.send).mockResolvedValue(undefined);
  });

  beforeEach(async () => {
    vi.mocked(ResendProvider.send).mockClear();
    vi.mocked(ResendProvider.send).mockResolvedValue(undefined);
    await Promise.all([
      Company.deleteMany({}),
      User.deleteMany({}),
      Session.deleteMany({}),
      Subscription.deleteMany({}),
      PlatformAudit.deleteMany({}),
      PlatformNotification.deleteMany({}),
      OperationRequest.deleteMany({}),
      Notification.deleteMany({}),
    ]);
    await PlatformSettingsService.getOrCreate();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("OWNER solicita desactivação e o pedido pendente não altera a disponibilidade", async () => {
    const { company, ownerCookies } = await startOperationalCompany("deact");

    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate", reason: "Encerramento temporário" });

    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("pending");
    expect((await Company.findById(company._id))?.isActive).toBe(true);

    const listed = await request(app)
      .get(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies);
    expect(listed.status).toBe(200);
    expect(listed.body.data[0].status).toBe("pending");

    const booking = await request(app).get(
      `/api/public/companies/${company._id.toString()}/services`,
    );
    expect(booking.status).not.toBe(400);
  });

  it("OWNER solicita reactivação e o pedido pendente não reativa a empresa", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("react");
    const deactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await request(app)
      .post(
        `/api/platform/operation-requests/${deactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    expect((await Company.findById(company._id))?.isActive).toBe(false);

    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "reactivate" });

    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("pending");
    expect((await Company.findById(company._id))?.isActive).toBe(false);
  });

  it.each([Role.ADMIN, Role.MANAGER, Role.EMPLOYEE])(
    "%s do tenant não pode solicitar pedido operacional",
    async (role) => {
      const { company } = await startOperationalCompany(`role-${role}`);
      await createStaff({
        companyId: company._id,
        email: `${role.toLowerCase()}@example.com`,
        role,
      });
      const staffCookies = await loginAs(`${role.toLowerCase()}@example.com`);
      const response = await request(app)
        .post(`/api/companies/${company._id.toString()}/operation-requests`)
        .set("Cookie", staffCookies)
        .send({ type: "deactivate" });
      expect(response.status).toBe(403);
      expect(await OperationRequest.countDocuments()).toBe(0);
    },
  );

  it("OWNER não pode decidir o próprio pedido e o administrador autorizado aprova", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("approve");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const ownerDecision = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", ownerCookies);
    expect(ownerDecision.status).toBe(401);

    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies)
      .send({ reason: "Pedido confirmado" });
    expect(approved.status).toBe(200);
    expect((await Company.findById(company._id))?.isActive).toBe(false);

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.status).toBe("trialing");
    expect(subscription?.trialStartedAt).toBeTruthy();
  });

  it("administrador autorizado rejeita sem alterar a disponibilidade", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("reject");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const rejected = await request(app)
      .post(`/api/platform/operation-requests/${created.body.data.id}/reject`)
      .set("Cookie", admin.cookies)
      .send({ reason: "Manter operacional" });
    expect(rejected.status).toBe(200);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
    expect((await OperationRequest.findById(created.body.data.id))?.status).toBe(
      "rejected",
    );
  });

  it("administrador sem permissão não decide", async () => {
    const { company, ownerCookies } = await startOperationalCompany("noperm");
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: [PlatformPermission.PLATFORM_COMPANY_READ] },
    );
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const decision = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", adminSession!.cookies);
    expect(decision.status).toBe(403);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("decisão duplicada é recusada", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("dup");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const first = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    const second = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    expect(first.status).toBe(200);
    expect(second.status).toBe(409);
  });

  it("OWNER não acede a pedidos de outra empresa", async () => {
    const first = await startOperationalCompany("iso-a");
    await AuthService.register(registerPayload("iso-b"));
    const token = await verificationTokenFor("owner-iso-b@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const companyB = await Company.findOne({ name: "empresa-iso-b" });
    await request(app)
      .post(`/api/platform/registrations/${companyB!._id.toString()}/approve`)
      .set("Cookie", first.admin.cookies);
    const cookiesB = await loginAs("owner-iso-b@example.com");

    const foreign = await request(app)
      .get(`/api/companies/${first.company._id.toString()}/operation-requests`)
      .set("Cookie", cookiesB);
    expect(foreign.status).toBe(404);

    const foreignCreate = await request(app)
      .post(`/api/companies/${first.company._id.toString()}/operation-requests`)
      .set("Cookie", cookiesB)
      .send({ type: "deactivate" });
    expect(foreignCreate.status).toBe(404);
  });

  it("o gancho simulado de bloqueio independente impede o restauro de funcionários", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("block");
    const staff = await createStaff({
      companyId: company._id,
      email: "staff-block@example.com",
      role: Role.EMPLOYEE,
    });
    const deactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await request(app)
      .post(
        `/api/platform/operation-requests/${deactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    vi.spyOn(
      IndependentOperationalBlockService,
      "hasIndependentBlock",
    ).mockResolvedValue(true);

    const reactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "reactivate" });
    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${reactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    expect(approved.status).toBe(200);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
    expect((await User.findById(staff._id))?.isActive).toBe(false);
    expect(
      (await User.findById(staff._id))?.companyDeactivationSuspended,
    ).toBe(true);
    expect((await Subscription.findOne({ companyId: company._id }))?.status).toBe(
      "trialing",
    );
  });

  it("recupera só funcionários suspensos pela empresa e preserva estados individuais", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("staff");
    const previouslyInactive = await createStaff({
      companyId: company._id,
      email: "ja-inactivo@example.com",
      role: Role.EMPLOYEE,
      isActive: false,
    });
    const suspendedByCompany = await createStaff({
      companyId: company._id,
      email: "suspenso-empresa@example.com",
      role: Role.EMPLOYEE,
    });
    const individuallyDuring = await createStaff({
      companyId: company._id,
      email: "individual-durante@example.com",
      role: Role.MANAGER,
    });
    const owner = await User.findOne({
      companyId: company._id,
      role: Role.OWNER,
    });

    const deactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await request(app)
      .post(
        `/api/platform/operation-requests/${deactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    expect((await User.findById(previouslyInactive._id))?.isActive).toBe(false);
    expect(
      (await User.findById(previouslyInactive._id))?.companyDeactivationSuspended,
    ).toBe(false);
    expect((await User.findById(suspendedByCompany._id))?.isActive).toBe(false);
    expect(
      (await User.findById(suspendedByCompany._id))?.companyDeactivationSuspended,
    ).toBe(true);

    await UserRepository.deactivate(individuallyDuring._id.toString());
    expect(
      (await User.findById(individuallyDuring._id))?.companyDeactivationSuspended,
    ).toBe(false);

    const reactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "reactivate" });
    await request(app)
      .post(
        `/api/platform/operation-requests/${reactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    expect((await User.findById(previouslyInactive._id))?.isActive).toBe(false);
    expect((await User.findById(individuallyDuring._id))?.isActive).toBe(false);
    expect((await User.findById(suspendedByCompany._id))?.isActive).toBe(true);
    expect((await User.findById(owner!._id))?.isActive).toBe(true);
  });

  it("falha de notificação não desfaz a decisão persistida e a auditoria regista a decisão", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("audit");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    vi.spyOn(
      OperationalNotificationService,
      "notifyDecision",
    ).mockRejectedValue(new Error("notify fail"));

    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies)
      .send({ reason: "Auditoria" });

    expect(approved.status).toBe(200);
    expect((await Company.findById(company._id))?.isActive).toBe(false);
    expect((await OperationRequest.findById(created.body.data.id))?.status).toBe(
      "approved",
    );

    const submitted = await PlatformAudit.findOne({
      operation: "OPERATION_REQUEST_SUBMITTED",
      companyId: company._id,
    });
    const decided = await PlatformAudit.findOne({
      operation: "OPERATION_REQUEST_APPROVED",
      companyId: company._id,
    });
    const owner = await User.findOne({ email: "owner-audit@example.com" });
    const administrator = await PlatformAdministrator.findOne({
      email: env.platform.INITIAL_ADMIN_EMAIL,
    });
    expect(submitted?.actorId?.toString()).toBe(owner?._id.toString());
    expect(submitted?.actorKind).toBe("tenant_user");
    expect(decided?.actorId?.toString()).toBe(administrator?._id.toString());
    expect(decided?.actorKind).toBe("platform_administrator");
    expect(decided?.after).toMatchObject({
      status: "approved",
      type: "deactivate",
    });
    expect(decided?.reason).toBe("Auditoria");
  });

  it("recusa pedido duplicado pendente do mesmo tipo", async () => {
    const { company, ownerCookies } = await startOperationalCompany("pending");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    const second = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    expect(first.status).toBe(201);
    expect(second.status).toBe(409);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("persiste notificação do OWNER e da plataforma após a submissão", async () => {
    const { company, ownerCookies } =
      await startOperationalCompany("notify-submit");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate", reason: "Pausa" });
    expect(submitted.status).toBe(201);

    const owner = await User.findOne({
      email: "owner-notify-submit@example.com",
    });
    const submittedNotification = await Notification.findOne({
      userId: owner!._id,
      type: NotificationType.OPERATION_REQUEST_SUBMITTED,
    });
    expect(submittedNotification?.companyId.toString()).toBe(
      company._id.toString(),
    );
    expect(submittedNotification?.title).toBe("Pedido operacional submetido");
    expect(
      await PlatformNotification.countDocuments({
        eventType: "OPERATION_REQUEST_SUBMITTED",
        milestoneKey: submitted.body.data.id,
      }),
    ).toBe(1);
  });

  it("persiste notificações do OWNER após a aprovação", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("notify-approve");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${submitted.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    expect(approved.status).toBe(200);

    const owner = await User.findOne({
      email: "owner-notify-approve@example.com",
    });
    expect(
      await Notification.countDocuments({
        userId: owner!._id,
        type: NotificationType.OPERATION_REQUEST_APPROVED,
      }),
    ).toBe(1);
    expect(
      await Notification.countDocuments({
        userId: owner!._id,
        type: NotificationType.OPERATIONAL_DEACTIVATION_APPLIED,
      }),
    ).toBe(1);
    expect(
      await PlatformNotification.countDocuments({
        eventType: "OPERATION_REQUEST_APPROVED",
        milestoneKey: submitted.body.data.id,
      }),
    ).toBe(1);
  });

  it("persiste notificação do OWNER após a rejeição", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("notify-reject");
    const rejectRequest = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    const rejected = await request(app)
      .post(
        `/api/platform/operation-requests/${rejectRequest.body.data.id}/reject`,
      )
      .set("Cookie", admin.cookies);
    expect(rejected.status).toBe(200);
    const rejectOwner = await User.findOne({
      email: "owner-notify-reject@example.com",
    });
    const rejectedNotification = await Notification.findOne({
      userId: rejectOwner!._id,
      type: NotificationType.OPERATION_REQUEST_REJECTED,
    });
    expect(rejectedNotification?.title).toBe("Pedido operacional rejeitado");
    expect(
      await Notification.countDocuments({
        userId: rejectOwner!._id,
        type: NotificationType.OPERATIONAL_DEACTIVATION_APPLIED,
      }),
    ).toBe(0);
    expect(
      await PlatformNotification.countDocuments({
        eventType: "OPERATION_REQUEST_REJECTED",
        milestoneKey: rejectRequest.body.data.id,
      }),
    ).toBe(1);
  });

  it("a notificação de plataforma é idempotente para o mesmo marco", async () => {
    const administrator = await PlatformAdministrator.findOne({
      email: env.platform.INITIAL_ADMIN_EMAIL,
    });
    await PlatformNotificationService.notifyActiveAdministrators(
      "OPERATION_REQUEST_SUBMITTED",
      "milestone-idempotent",
    );
    await PlatformNotificationService.notifyActiveAdministrators(
      "OPERATION_REQUEST_SUBMITTED",
      "milestone-idempotent",
    );
    expect(
      await PlatformNotification.countDocuments({
        recipientId: administrator!._id,
        eventType: "OPERATION_REQUEST_SUBMITTED",
        milestoneKey: "milestone-idempotent",
      }),
    ).toBe(1);
  });

  it("OWNER consulta notificações com empresa activa e desactivada, sem reabrir módulos operacionais", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("notify-access");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const activeList = await request(app)
      .get("/api/notifications")
      .set("Cookie", ownerCookies);
    expect(activeList.status).toBe(200);
    expect(activeList.body.data.length).toBeGreaterThan(0);

    await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    const inactiveList = await request(app)
      .get("/api/notifications")
      .set("Cookie", ownerCookies);
    expect(inactiveList.status).toBe(200);
    expect(
      inactiveList.body.data.some(
        (item: { type: string }) =>
          item.type === NotificationType.OPERATIONAL_DEACTIVATION_APPLIED,
      ),
    ).toBe(true);

    const users = await request(app)
      .get("/api/users")
      .set("Cookie", ownerCookies);
    expect(users.status).toBe(403);

    const staff = await createStaff({
      companyId: company._id,
      email: "staff-notify@example.com",
      role: Role.EMPLOYEE,
    });
    const deactivateUser = await request(app)
      .patch(`/api/users/${staff._id.toString()}/deactivate`)
      .set("Cookie", ownerCookies);
    expect(deactivateUser.status).toBe(403);
  });

  it("utilizador sem permissão não consulta as notificações operacionais de outro tenant", async () => {
    const first = await startOperationalCompany("notify-iso-a");
    await request(app)
      .post(`/api/companies/${first.company._id.toString()}/operation-requests`)
      .set("Cookie", first.ownerCookies)
      .send({ type: "deactivate" });

    await AuthService.register(registerPayload("notify-iso-b"));
    const token = await verificationTokenFor("owner-notify-iso-b@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const companyB = await Company.findOne({ name: "empresa-notify-iso-b" });
    await request(app)
      .post(`/api/platform/registrations/${companyB!._id.toString()}/approve`)
      .set("Cookie", first.admin.cookies);
    const cookiesB = await loginAs("owner-notify-iso-b@example.com");

    const foreign = await request(app)
      .get("/api/notifications")
      .set("Cookie", cookiesB);
    expect(foreign.status).toBe(200);
    expect(
      foreign.body.data.some(
        (item: { type: string }) =>
          item.type === NotificationType.OPERATION_REQUEST_SUBMITTED,
      ),
    ).toBe(false);
  });

  it("recusa aprovação de desactivação quando a empresa já está inactiva", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("stale-deact");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await Company.updateOne({ _id: company._id }, { isActive: false });

    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    expect(approved.status).toBe(409);
    expect((await OperationRequest.findById(created.body.data.id))?.status).toBe(
      "pending",
    );
    expect((await Company.findById(company._id))?.isActive).toBe(false);
  });

  it("recusa aprovação de reactivação quando a empresa já está activa", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("stale-react");
    const deactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await request(app)
      .post(
        `/api/platform/operation-requests/${deactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);

    const reactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "reactivate" });
    await Company.updateOne({ _id: company._id }, { isActive: true });

    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${reactivate.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies);
    expect(approved.status).toBe(409);
    expect(
      (await OperationRequest.findById(reactivate.body.data.id))?.status,
    ).toBe("pending");
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("permite rejeitar um pedido pendente cujo estado operacional mudou entretanto", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("stale-reject");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    await Company.updateOne({ _id: company._id }, { isActive: false });

    const rejected = await request(app)
      .post(`/api/platform/operation-requests/${created.body.data.id}/reject`)
      .set("Cookie", admin.cookies);
    expect(rejected.status).toBe(200);
    expect((await OperationRequest.findById(created.body.data.id))?.status).toBe(
      "rejected",
    );
    expect((await Company.findById(company._id))?.isActive).toBe(false);
  });

  it("duas decisões concorrentes aplicam uma única transição", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("concurrent");
    const staff = await createStaff({
      companyId: company._id,
      email: "staff-concurrent@example.com",
      role: Role.EMPLOYEE,
    });
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const [first, second] = await Promise.all([
      request(app)
        .post(
          `/api/platform/operation-requests/${created.body.data.id}/approve`,
        )
        .set("Cookie", admin.cookies),
      request(app)
        .post(
          `/api/platform/operation-requests/${created.body.data.id}/reject`,
        )
        .set("Cookie", admin.cookies),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses).toEqual([200, 409]);

    const decided = await OperationRequest.findById(created.body.data.id);
    const currentCompany = await Company.findById(company._id);
    const currentStaff = await User.findById(staff._id);

    if (decided?.status === "approved") {
      expect(currentCompany?.isActive).toBe(false);
      expect(currentStaff?.isActive).toBe(false);
      expect(currentStaff?.companyDeactivationSuspended).toBe(true);
    } else {
      expect(decided?.status).toBe("rejected");
      expect(currentCompany?.isActive).toBe(true);
      expect(currentStaff?.isActive).toBe(true);
      expect(currentStaff?.companyDeactivationSuspended).toBe(false);
    }

    expect(
      await PlatformAudit.countDocuments({
        companyId: company._id,
        operation: {
          $in: ["OPERATION_REQUEST_APPROVED", "OPERATION_REQUEST_REJECTED"],
        },
      }),
    ).toBe(1);
  });

  it("recusa motivo de decisão acima de 500 caracteres e estado de filtro inválido", async () => {
    const { admin, company, ownerCookies } =
      await startOperationalCompany("validate");
    const created = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });

    const longReason = await request(app)
      .post(
        `/api/platform/operation-requests/${created.body.data.id}/approve`,
      )
      .set("Cookie", admin.cookies)
      .send({ reason: "x".repeat(501) });
    expect(longReason.status).toBe(400);
    expect((await OperationRequest.findById(created.body.data.id))?.status).toBe(
      "pending",
    );

    const invalidStatus = await request(app)
      .get("/api/platform/operation-requests")
      .query({ status: "unknown" })
      .set("Cookie", admin.cookies);
    expect(invalidStatus.status).toBe(400);

    const validStatus = await request(app)
      .get("/api/platform/operation-requests")
      .query({ status: "pending" })
      .set("Cookie", admin.cookies);
    expect(validStatus.status).toBe(200);
    expect(validStatus.body.data[0].reason).toBeNull();
    expect(validStatus.body.data[0].subscriptionStatus).toBe("trialing");
  });
});
