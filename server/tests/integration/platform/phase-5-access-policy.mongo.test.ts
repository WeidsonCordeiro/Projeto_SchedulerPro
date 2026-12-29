import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../src/providers/mail/ResendProvider", () => ({
  default: { send: vi.fn().mockResolvedValue(undefined) },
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
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import CompanyAccessPolicy from "../../../src/modules/platform/services/CompanyAccessPolicy";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import { TokenType } from "../../../src/constants/token-type";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  PlatformPermission,
  SubscriptionStatus,
} from "../../../src/constants/platform";
import { Role } from "../../../src/constants/roles";
import { HttpMessages } from "../../../src/constants/http-messages";
import { addCivilDays } from "../../../src/utils/civil-time";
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
  const graceEndsAt = DateTime.now().minus({ days: 6 }).toJSDate();
  subscription!.trialStartedAt = DateTime.now().minus({ days: 40 }).toJSDate();
  subscription!.trialEndsAt = trialEndsAt;
  subscription!.status = SubscriptionStatus.PAST_DUE;
  subscription!.currentPeriodStart = trialEndsAt;
  subscription!.currentPeriodEnd = DateTime.now().minus({ days: 9 }).toJSDate();
  subscription!.graceEndsAt = graceEndsAt;
  await subscription!.save();
}

describe("fase 5: suspensões e autorização efectiva", () => {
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
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("autoriza empresa aprovada em trial e o OWNER consulta durante bloqueio", async () => {
    const { company, ownerCookies } = await startTrialCompany("trial-ok");
    const allowed = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(allowed.allowed).toBe(true);

    await expirePastGrace(company._id.toString());
    const blocked = await request(app)
      .get("/api/dashboard/summary")
      .set("Cookie", ownerCookies);
    expect(blocked.status).toBe(403);

    const access = await request(app)
      .get(`/api/companies/${company._id.toString()}/access`)
      .set("Cookie", ownerCookies);
    expect(access.status).toBe(200);
    expect(access.body.data.operationalAllowed).toBe(false);
    expect(access.body.data.reasons).toContain("FINANCIAL_SUSPENSION");

    const billing = await request(app)
      .get(`/api/companies/${company._id.toString()}/billing`)
      .set("Cookie", ownerCookies);
    expect(billing.status).toBe(200);
  });

  it("mantém a operação durante a tolerância e bloqueia depois dela", async () => {
    const { company } = await startTrialCompany("grace");
    const subscription = await Subscription.findOne({ companyId: company._id });
    const due = DateTime.now().minus({ days: 1 }).toJSDate();
    subscription!.status = SubscriptionStatus.PAST_DUE;
    subscription!.trialEndsAt = DateTime.now().minus({ days: 20 }).toJSDate();
    subscription!.currentPeriodEnd = due;
    subscription!.graceEndsAt = addCivilDays(due, 3, "Europe/Lisbon");
    await subscription!.save();

    const duringGrace = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(duringGrace.allowed).toBe(true);

    const afterGrace = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: addCivilDays(due, 3, "Europe/Lisbon"),
    });
    expect(afterGrace.allowed).toBe(false);
    expect(afterGrace.reason).toBe("FINANCIAL_SUSPENSION");
  });

  it("não prolonga excepção expirada quando o scheduler está atrasado", async () => {
    const { company } = await startTrialCompany("exception-expired");
    await expirePastGrace(company._id.toString());

    const granted = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Regularização em curso", days: 7 });
    expect(granted.status).toBe(201);

    await FinancialException.updateOne(
      { companyId: company._id },
      { expiresAt: DateTime.now().minus({ minutes: 1 }).toJSDate() },
    );

    const decision = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date(),
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reasons).toContain("FINANCIAL_SUSPENSION");
  });

  it("recusa excepção acima de sete dias, sem motivo e sem permissão", async () => {
    const { company } = await startTrialCompany("exception-rules");
    const tooLong = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Prazo excessivo", days: 8 });
    expect(tooLong.status).toBe(400);

    const missingReason = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ days: 3 });
    expect(missingReason.status).toBe(400);

    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: [PlatformPermission.PLATFORM_COMPANY_READ] },
    );
    const login = await request(app).post("/api/platform/auth/login").send({
      email: env.platform.INITIAL_ADMIN_EMAIL,
      password: env.platform.INITIAL_ADMIN_PASSWORD,
      totpCode: TotpProvider.generateCode(adminSession!.secret),
    });
    const refused = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", login.headers["set-cookie"] as string[])
      .send({ reason: "Sem permissão", days: 2 });
    expect(refused.status).toBe(403);
  });

  it("mantém suspensão administrativa depois do pagamento e da excepção", async () => {
    const { company, ownerCookies } = await startTrialCompany("admin-block");
    const suspended = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/admin-suspensions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Revisão administrativa" });
    expect(suspended.status).toBe(201);

    await expirePastGrace(company._id.toString());
    await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Excepção temporária", days: 2 });

    const decision = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("ADMIN_SUSPENSION");
    expect(decision.reasons).toEqual(
      expect.arrayContaining(["ADMIN_SUSPENSION"]),
    );
    expect((await Company.findById(company._id))?.isActive).toBe(true);

    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-admin-block" });
    expect(submitted.status).toBe(201);
    const confirmed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);

    const afterPayment = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(afterPayment.reasons).toContain("ADMIN_SUSPENSION");
    expect(afterPayment.reasons).not.toContain("FINANCIAL_SUSPENSION");
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("permite cancelamento público e bloqueia marcação e convite durante suspensão", async () => {
    const { company } = await startTrialCompany("public-ops");
    await expirePastGrace(company._id.toString());

    const booking = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "PUBLIC_BOOK",
    });
    const reschedule = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "PUBLIC_RESCHEDULE",
    });
    const cancel = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "PUBLIC_CANCEL_EXISTING",
    });
    const invite = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "CLIENT_INVITE_ACCEPT",
    });
    const reminder = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "REMINDER_SEND",
    });
    const expire = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "APPOINTMENT_EXPIRE",
    });

    expect(booking.allowed).toBe(false);
    expect(reschedule.allowed).toBe(false);
    expect(cancel.allowed).toBe(true);
    expect(invite.allowed).toBe(false);
    expect(reminder.allowed).toBe(false);
    expect(expire.allowed).toBe(true);
  });

  it("bloqueia empresa antiga sem criar dados comerciais", async () => {
    const legacy = await Company.create({
      name: "empresa-legada-fase5",
      timezone: "Europe/Lisbon",
      isActive: true,
    });
    const decision = await CompanyAccessPolicy.evaluate({
      companyId: legacy._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(decision.allowed).toBe(false);
    expect(decision.reason).toBe("LEGACY_COMMERCIAL_DATA_MISSING");
    expect(await Subscription.countDocuments({ companyId: legacy._id })).toBe(0);
  });

  it("não remove desactivação operacional ao levantar suspensão administrativa", async () => {
    const { company } = await startTrialCompany("operational");
    await Company.updateOne({ _id: company._id }, { isActive: false });
    await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/admin-suspensions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Suspensão com empresa inactiva" });

    const lifted = await request(app)
      .post(
        `/api/platform/companies/${company._id.toString()}/admin-suspensions/lift`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Levantamento administrativo" });
    expect(lifted.status).toBe(200);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(decision.reasons).toContain("OPERATIONAL_DEACTIVATION");
    expect(decision.reasons).not.toContain("ADMIN_SUSPENSION");
    expect((await Company.findById(company._id))?.isActive).toBe(false);
  });

  it("regulariza o bloqueio financeiro sem reactivar empresa desactivada", async () => {
    const { company, ownerCookies } = await startTrialCompany("pay-operational");
    await expirePastGrace(company._id.toString());
    await Company.updateOne({ _id: company._id }, { isActive: false });

    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-operational" });
    expect(submitted.status).toBe(201);
    const confirmed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);

    const decision = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(decision.reasons).not.toContain("FINANCIAL_SUSPENSION");
    expect(decision.reasons).toContain("OPERATIONAL_DEACTIVATION");
    expect((await Company.findById(company._id))?.isActive).toBe(false);
  });

  it("regulariza pagamento durante a tolerância e depois da suspensão", async () => {
    const graceCompany = await startTrialCompany("pay-grace");
    const graceSub = await Subscription.findOne({
      companyId: graceCompany.company._id,
    });
    const due = DateTime.now().minus({ days: 1 }).toJSDate();
    graceSub!.status = SubscriptionStatus.PAST_DUE;
    graceSub!.trialEndsAt = DateTime.now().minus({ days: 20 }).toJSDate();
    graceSub!.currentPeriodEnd = due;
    graceSub!.graceEndsAt = addCivilDays(due, 3, "Europe/Lisbon");
    await graceSub!.save();

    const duringGrace = await CompanyAccessPolicy.evaluate({
      companyId: graceCompany.company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(duringGrace.allowed).toBe(true);

    const gracePay = await request(app)
      .post(`/api/companies/${graceCompany.company._id.toString()}/payments`)
      .set("Cookie", graceCompany.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-grace" });
    expect(gracePay.status).toBe(201);
    const graceConfirm = await request(app)
      .post(`/api/platform/payments/${gracePay.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(graceConfirm.status).toBe(200);
    expect(
      (
        await CompanyAccessPolicy.evaluate({
          companyId: graceCompany.company._id.toString(),
          operation: "TENANT_OPERATE",
        })
      ).allowed,
    ).toBe(true);

    const suspended = await startTrialCompany("pay-after");
    await expirePastGrace(suspended.company._id.toString());
    const blocked = await CompanyAccessPolicy.evaluate({
      companyId: suspended.company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(blocked.allowed).toBe(false);

    const latePay = await request(app)
      .post(`/api/companies/${suspended.company._id.toString()}/payments`)
      .set("Cookie", suspended.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-after" });
    expect(latePay.status).toBe(201);
    const lateConfirm = await request(app)
      .post(`/api/platform/payments/${latePay.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(lateConfirm.status).toBe(200);
    const restored = await CompanyAccessPolicy.evaluate({
      companyId: suspended.company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(restored.allowed).toBe(true);
    expect(restored.reasons).not.toContain("FINANCIAL_SUSPENSION");
  });

  it("recusa excepção que ultrapassa o cancelamento agendado e impede o tenant de a conceder", async () => {
    const { company, ownerCookies } = await startTrialCompany("cancel-limit");
    await Subscription.updateOne(
      { companyId: company._id },
      { cancelEffectiveAt: DateTime.now().plus({ days: 2 }).toJSDate() },
    );

    const refused = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Ultrapassa o cancelamento", days: 7 });
    expect(refused.status).toBe(409);

    const tenantAttempt = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/financial-exceptions`)
      .set("Cookie", ownerCookies)
      .send({ reason: "Tenant sem permissão", days: 2 });
    expect(tenantAttempt.status).toBe(401);
  });

  it("impede OWNER de outra empresa de ler a autorização", async () => {
    const first = await startTrialCompany("iso-a");
    const second = await startTrialCompany("iso-b");
    const response = await request(app)
      .get(`/api/companies/${second.company._id.toString()}/access`)
      .set("Cookie", first.ownerCookies);
    expect(response.status).toBe(404);
    expect(response.body.message).toBe(HttpMessages.COMPANY_NOT_FOUND);
  });
});
