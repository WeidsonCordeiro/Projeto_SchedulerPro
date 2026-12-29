import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/providers/mail/ResendProvider", () => ({
  default: { send: vi.fn().mockResolvedValue(undefined) },
}));

vi.mock("../../../src/modules/notifications/services/NotificationDispatcher", () => ({
  default: {
    dispatchAppointmentEvent: vi.fn().mockResolvedValue(undefined),
    dispatchReminderEmail: vi.fn().mockResolvedValue(undefined),
  },
}));

import app from "../../../src/app";
import AuthService from "../../../src/modules/auth/services/AuthService";
import Company from "../../../src/modules/companies/models/Company.model";
import User from "../../../src/modules/users/models/User.model";
import Session from "../../../src/modules/auth/models/Session.model";
import Subscription from "../../../src/modules/platform/models/Subscription.model";
import Payment from "../../../src/modules/platform/models/Payment.model";
import PriceBook from "../../../src/modules/platform/models/PriceBook.model";
import FounderCounter from "../../../src/modules/platform/models/FounderCounter.model";
import AdminSuspension from "../../../src/modules/platform/models/AdminSuspension.model";
import FinancialException from "../../../src/modules/platform/models/FinancialException.model";
import PlatformAudit from "../../../src/modules/platform/models/PlatformAudit.model";
import PlatformAdministrator from "../../../src/modules/platform/models/PlatformAdministrator.model";
import PlatformNotification from "../../../src/modules/platform/models/PlatformNotification.model";
import Notification from "../../../src/modules/notifications/models/Notification.model";
import Appointment from "../../../src/modules/appointments/models/Appointment.model";
import Client from "../../../src/modules/Clients/models/Client.model";
import Service from "../../../src/modules/services/models/Service.model";
import ClientInvite from "../../../src/modules/client-invites/models/ClientInvite.model";
import OperationRequest from "../../../src/modules/platform/models/OperationRequest.model";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import CompanyAccessPolicy from "../../../src/modules/platform/services/CompanyAccessPolicy";
import FinancialExceptionService from "../../../src/modules/platform/services/FinancialExceptionService";
import ReminderService from "../../../src/modules/reminders/services/ReminderService";
import NotificationDispatcher from "../../../src/modules/notifications/services/NotificationDispatcher";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import PublicAppointmentTokenProvider from "../../../src/providers/security/PublicAppointmentTokenProvider";
import ClientInviteTokenProvider from "../../../src/providers/security/ClientInviteTokenProvider";
import PasswordProvider from "../../../src/providers/security/PasswordProvider";
import { TokenType } from "../../../src/constants/token-type";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  SubscriptionStatus,
} from "../../../src/constants/platform";
import { Role } from "../../../src/constants/roles";
import { HttpMessages } from "../../../src/constants/http-messages";
import { AppointmentStatus } from "../../../src/constants/appointment-status";
import { DateTime } from "luxon";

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
    Payment.syncIndexes(),
    AdminSuspension.syncIndexes(),
    FinancialException.syncIndexes(),
    PlatformAdministrator.syncIndexes(),
    Appointment.syncIndexes(),
    ClientInvite.syncIndexes(),
  ]);
}

async function createActivatedAdmin() {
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
      country: "PT" as const,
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

async function startTrialCompany(suffix: string) {
  await AuthService.register(registerPayload(suffix));
  const token = await verificationTokenFor(`owner-${suffix}@example.com`);
  await request(app).get("/api/auth/verify-email").query({ token });
  const company = await Company.findOne({ name: `empresa-${suffix}` });
  await request(app)
    .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
    .set("Cookie", adminSession!.cookies);
  const ownerCookies = await loginAs(`owner-${suffix}@example.com`);
  return {
    company: (await Company.findById(company!._id))!,
    ownerCookies,
  };
}

async function expirePastGrace(companyId: string) {
  const subscription = await Subscription.findOne({ companyId });
  const trialEndsAt = DateTime.now().minus({ days: 10 }).toJSDate();
  subscription!.trialStartedAt = DateTime.now().minus({ days: 40 }).toJSDate();
  subscription!.trialEndsAt = trialEndsAt;
  subscription!.status = SubscriptionStatus.PAST_DUE;
  subscription!.currentPeriodStart = trialEndsAt;
  subscription!.currentPeriodEnd = DateTime.now().minus({ days: 9 }).toJSDate();
  subscription!.graceEndsAt = DateTime.now().minus({ days: 6 }).toJSDate();
  await subscription!.save();
}

async function expireTrialPastGrace(companyId: string) {
  const subscription = await Subscription.findOne({ companyId });
  subscription!.trialStartedAt = DateTime.now().minus({ days: 40 }).toJSDate();
  subscription!.trialEndsAt = DateTime.now().minus({ days: 10 }).toJSDate();
  subscription!.status = SubscriptionStatus.PAST_DUE;
  subscription!.currentPeriodStart = null;
  subscription!.currentPeriodEnd = null;
  subscription!.graceEndsAt = DateTime.now().minus({ days: 6 }).toJSDate();
  await subscription!.save();
}

async function seedAppointment(companyId: Types.ObjectId) {
  const suffix = `${companyId.toString()}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const employee = await User.create({
    name: "Funcionario",
    email: `staff-${suffix}@example.com`,
    passwordHash: await PasswordProvider.hash("password123"),
    companyId,
    role: Role.EMPLOYEE,
    emailVerified: true,
    isActive: true,
  });
  const client = await Client.create({
    name: "Cliente Publico",
    email: `client-${suffix}@example.com`,
    phone: "910000001",
    companyId,
    isActive: true,
  });
  const service = await Service.create({
    companyId,
    name: "Consulta",
    duration: 30,
    price: 50,
    isActive: true,
  });
  const token = PublicAppointmentTokenProvider.generate();
  const tokenHash = PublicAppointmentTokenProvider.hash(token);
  const startAt = DateTime.now().plus({ days: 2 }).toJSDate();
  const appointment = await Appointment.create({
    companyId,
    clientId: client._id,
    serviceId: service._id,
    employeeId: employee._id,
    startAt,
    endAt: DateTime.fromJSDate(startAt).plus({ minutes: 30 }).toJSDate(),
    status: AppointmentStatus.SCHEDULED,
    priceAtTime: 50,
    publicAccessTokenHash: tokenHash,
    publicAccessTokenCiphertext: PublicAppointmentTokenProvider.encrypt(
      token,
      tokenHash,
    ),
  });
  return { appointment, token, client, employee, service };
}

describe("fase 5.1: correcções pós-auditoria", () => {
  beforeAll(async () => {
    await connectTestDatabase();
    await PlatformSettingsService.getOrCreate();
    adminSession = await createActivatedAdmin();
  }, 180_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet?.stop();
  });

  beforeEach(async () => {
    await Promise.all([
      Company.deleteMany({}),
      User.deleteMany({}),
      Session.deleteMany({}),
      Subscription.deleteMany({}),
      Payment.deleteMany({}),
      PriceBook.deleteMany({}),
      FounderCounter.deleteMany({}),
      AdminSuspension.deleteMany({}),
      FinancialException.deleteMany({}),
      PlatformAudit.deleteMany({}),
      PlatformNotification.deleteMany({}),
      Notification.deleteMany({}),
      Appointment.deleteMany({}),
      Client.deleteMany({}),
      Service.deleteMany({}),
      ClientInvite.deleteMany({}),
      OperationRequest.deleteMany({}),
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
    vi.mocked(NotificationDispatcher.dispatchReminderEmail).mockClear();
  });

  it("aceita só uma de duas concessões simultâneas e permite nova após expirar", async () => {
    const { company } = await startTrialCompany("exc-conc");
    const companyId = company._id.toString();

    for (let round = 0; round < 5; round += 1) {
      await FinancialException.deleteMany({ companyId: company._id });
      const results = await Promise.allSettled([
        FinancialExceptionService.grant({
          companyId,
          administratorId: (
            await PlatformAdministrator.findOne({
              email: env.platform.INITIAL_ADMIN_EMAIL,
            })
          )!._id.toString(),
          reason: `Ronda ${round} A`,
          days: 3,
        }),
        FinancialExceptionService.grant({
          companyId,
          administratorId: (
            await PlatformAdministrator.findOne({
              email: env.platform.INITIAL_ADMIN_EMAIL,
            })
          )!._id.toString(),
          reason: `Ronda ${round} B`,
          days: 3,
        }),
      ]);

      const fulfilled = results.filter((row) => row.status === "fulfilled");
      const rejected = results.filter((row) => row.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
        statusCode: 409,
        message: HttpMessages.FINANCIAL_EXCEPTION_EXISTS,
      });

      const now = new Date();
      const validCount = await FinancialException.countDocuments({
        companyId: company._id,
        startsAt: { $lte: now },
        expiresAt: { $gt: now },
      });
      const openCount = await FinancialException.countDocuments({
        companyId: company._id,
        closedAt: null,
      });
      expect(validCount).toBe(1);
      expect(openCount).toBe(1);
    }

    const other = await startTrialCompany("exc-other");
    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/platform/companies/${companyId}/financial-exceptions`)
        .set("Cookie", adminSession!.cookies)
        .send({ reason: "Empresa A", days: 2 }),
      request(app)
        .post(
          `/api/platform/companies/${other.company._id.toString()}/financial-exceptions`,
        )
        .set("Cookie", adminSession!.cookies)
        .send({ reason: "Empresa B", days: 2 }),
    ]);
    expect(first.status).toBe(409);
    expect(second.status).toBe(201);

    const otherRepeat = await request(app)
      .post(
        `/api/platform/companies/${other.company._id.toString()}/financial-exceptions`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Empresa B repetida", days: 2 });
    expect(otherRepeat.status).toBe(409);

    await FinancialException.updateMany(
      { companyId: company._id, closedAt: null },
      { expiresAt: DateTime.now().minus({ minutes: 1 }).toJSDate() },
    );
    const renewed = await request(app)
      .post(`/api/platform/companies/${companyId}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Nova autorização após expirar", days: 2 });
    expect(renewed.status).toBe(201);
    expect(
      await FinancialException.countDocuments({ companyId: company._id }),
    ).toBeGreaterThan(1);
  });

  it("mapeia suspensão administrativa duplicada para 409", async () => {
    const { company } = await startTrialCompany("susp-dup");
    const companyId = company._id.toString();
    const first = await request(app)
      .post(`/api/platform/companies/${companyId}/admin-suspensions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Primeira" });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post(`/api/platform/companies/${companyId}/admin-suspensions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Segunda" });
    expect(second.status).toBe(409);
    expect(second.body.message).toBe(HttpMessages.ADMIN_SUSPENSION_EXISTS);

    const concurrentCompany = await startTrialCompany("susp-conc");
    const concurrentId = concurrentCompany.company._id.toString();
    const concurrent = await Promise.all([
      request(app)
        .post(`/api/platform/companies/${concurrentId}/admin-suspensions`)
        .set("Cookie", adminSession!.cookies)
        .send({ reason: "Concorrente A" }),
      request(app)
        .post(`/api/platform/companies/${concurrentId}/admin-suspensions`)
        .set("Cookie", adminSession!.cookies)
        .send({ reason: "Concorrente B" }),
    ]);
    const statuses = concurrent.map((row) => row.status).sort();
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBe(409);
    expect(
      await AdminSuspension.countDocuments({
        companyId: concurrentCompany.company._id,
        endedAt: null,
      }),
    ).toBe(1);
  });

  it("neutraliza TRIAL_EXPIRED antes de expiresAt e volta a bloquear no instante", async () => {
    const { company } = await startTrialCompany("trial-exc");
    await expireTrialPastGrace(company._id.toString());

    const blocked = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(blocked.reason).toBe("TRIAL_EXPIRED");

    const granted = await request(app)
      .post(
        `/api/platform/companies/${company._id.toString()}/financial-exceptions`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Pagamento do primeiro período", days: 2 });
    expect(granted.status).toBe(201);

    const exception = await FinancialException.findOne({
      companyId: company._id,
    });
    const before = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date(exception!.expiresAt.getTime() - 1000),
    });
    expect(before.allowed).toBe(true);

    const atExpiry = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: exception!.expiresAt,
    });
    expect(atExpiry.allowed).toBe(false);
    expect(atExpiry.reason).toBe("TRIAL_EXPIRED");

    const after = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date(exception!.expiresAt.getTime() + 1000),
    });
    expect(after.allowed).toBe(false);

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.trialEndsAt?.getTime()).toBe(
      (await Subscription.findOne({ companyId: company._id }))?.trialEndsAt?.getTime(),
    );
    expect(subscription?.currentPeriodEnd).toBeNull();
  });

  it("cancela por HTTP com token real durante bloqueio comercial e recusa empresa eliminada", async () => {
    const { company } = await startTrialCompany("public-http");
    const seeded = await seedAppointment(company._id);
    await expirePastGrace(company._id.toString());

    const cancelled = await request(app).delete(
      `/api/public/appointments/${seeded.token}`,
    );
    expect(cancelled.status).toBe(200);
    expect((await Appointment.findById(seeded.appointment._id))?.status).toBe(
      AppointmentStatus.CANCELLED,
    );

    const invalid = await request(app).delete(
      "/api/public/appointments/token-invalido",
    );
    expect(invalid.status).toBe(404);

    const missing = await request(app).delete(
      `/api/public/appointments/${PublicAppointmentTokenProvider.generate()}`,
    );
    expect(missing.status).toBe(404);

    const deletedSeed = await seedAppointment(company._id);
    await Company.updateOne(
      { _id: company._id },
      { deletedAt: new Date(), isActive: false },
    );
    const deleted = await request(app).delete(
      `/api/public/appointments/${deletedSeed.token}`,
    );
    expect(deleted.status).toBe(404);
    expect(
      (await Appointment.findById(deletedSeed.appointment._id))?.status,
    ).toBe(AppointmentStatus.SCHEDULED);
  });

  it("bloqueia operação interna e staff, preserva OWNER e recusa convite e lembrete", async () => {
    const { company, ownerCookies } = await startTrialCompany("http-policy");
    const staff = await User.create({
      name: "Admin Tenant",
      email: "admin-tenant-51@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: company._id,
      role: Role.ADMIN,
      emailVerified: true,
      isActive: true,
    });
    const staffCookies = await loginAs(staff.email);
    await expirePastGrace(company._id.toString());

    const dashboard = await request(app)
      .get("/api/dashboard/summary")
      .set("Cookie", ownerCookies);
    expect(dashboard.status).toBe(403);

    const access = await request(app)
      .get(`/api/companies/${company._id.toString()}/access`)
      .set("Cookie", ownerCookies);
    expect(access.status).toBe(200);
    expect(access.body.data.operationalAllowed).toBe(false);

    const staffLogin = await request(app).post("/api/auth/login").send({
      email: staff.email,
      password: "password123",
    });
    expect(staffLogin.status).toBe(403);

    const staffAccess = await request(app)
      .get(`/api/companies/${company._id.toString()}/access`)
      .set("Cookie", staffCookies);
    expect(staffAccess.status).toBe(403);

    const seeded = await seedAppointment(company._id);
    const inviteToken = ClientInviteTokenProvider.generate();
    await ClientInvite.create({
      tokenHash: ClientInviteTokenProvider.hash(inviteToken),
      companyId: company._id,
      clientId: seeded.client._id,
      expiresAt: DateTime.now().plus({ days: 2 }).toJSDate(),
    });
    const invite = await request(app)
      .post("/api/public/client-invites/accept")
      .send({
        token: inviteToken,
        password: "password123",
        confirmPassword: "password123",
      });
    expect(invite.status).toBe(403);
    expect(
      (await ClientInvite.findOne({ clientId: seeded.client._id }))?.usedAt,
    ).toBeNull();

    const reminderStart = DateTime.now().plus({ hours: 24 }).toJSDate();
    await Appointment.updateOne(
      { _id: seeded.appointment._id },
      {
        startAt: reminderStart,
        endAt: DateTime.fromJSDate(reminderStart).plus({ minutes: 30 }).toJSDate(),
      },
    );
    const summary = await ReminderService.processDueReminders(new Date());
    expect(summary.sent).toBe(0);
    expect(NotificationDispatcher.dispatchReminderEmail).not.toHaveBeenCalled();
    expect(
      (await Appointment.findById(seeded.appointment._id))?.reminder24hSentAt,
    ).toBeFalsy();
  });

  it("reactiva só o bloqueio operacional e não restaura staff com bloqueio independente", async () => {
    const { company, ownerCookies } = await startTrialCompany("react-block");
    const staff = await User.create({
      name: "Staff Activo",
      email: "staff-react-51@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: company._id,
      role: Role.EMPLOYEE,
      emailVerified: true,
      isActive: true,
    });
    const inactive = await User.create({
      name: "Staff Inactivo",
      email: "staff-inactive-51@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: company._id,
      role: Role.EMPLOYEE,
      emailVerified: true,
      isActive: false,
      companyDeactivationSuspended: false,
    });

    const deactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "deactivate" });
    expect(deactivate.status).toBe(201);
    await request(app)
      .post(
        `/api/platform/operation-requests/${deactivate.body.data.id}/approve`,
      )
      .set("Cookie", adminSession!.cookies);

    await expirePastGrace(company._id.toString());
    await request(app)
      .post(
        `/api/platform/companies/${company._id.toString()}/admin-suspensions`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Suspensão independente" });
    await request(app)
      .post(
        `/api/platform/companies/${company._id.toString()}/financial-exceptions`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Excepção temporária", days: 2 });

    const subscriptionBefore = await Subscription.findOne({
      companyId: company._id,
    });
    const paymentsBefore = await Payment.countDocuments({
      companyId: company._id,
    });
    const exceptionsBefore = await FinancialException.countDocuments({
      companyId: company._id,
    });

    const reactivate = await request(app)
      .post(`/api/companies/${company._id.toString()}/operation-requests`)
      .set("Cookie", ownerCookies)
      .send({ type: "reactivate" });
    expect(reactivate.status).toBe(201);
    const approved = await request(app)
      .post(
        `/api/platform/operation-requests/${reactivate.body.data.id}/approve`,
      )
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    const reloaded = await Company.findById(company._id);
    expect(reloaded?.isActive).toBe(true);
    expect((await User.findById(staff._id))?.isActive).toBe(false);
    expect((await User.findById(staff._id))?.companyDeactivationSuspended).toBe(
      true,
    );
    expect((await User.findById(inactive._id))?.isActive).toBe(false);
    expect(
      (await User.findById(inactive._id))?.companyDeactivationSuspended,
    ).toBe(false);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toEqual(
      expect.arrayContaining(["ADMIN_SUSPENSION"]),
    );

    const subscriptionAfter = await Subscription.findOne({
      companyId: company._id,
    });
    expect(subscriptionAfter?.status).toBe(subscriptionBefore?.status);
    expect(subscriptionAfter?.currentPeriodEnd?.getTime()).toBe(
      subscriptionBefore?.currentPeriodEnd?.getTime(),
    );
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(
      paymentsBefore,
    );
    expect(
      await FinancialException.countDocuments({ companyId: company._id }),
    ).toBe(exceptionsBefore);
  });
});
