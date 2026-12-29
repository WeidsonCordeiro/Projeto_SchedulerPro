import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import {
  afterAll,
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
import Payment from "../../../src/modules/platform/models/Payment.model";
import PriceBook from "../../../src/modules/platform/models/PriceBook.model";
import FounderCounter from "../../../src/modules/platform/models/FounderCounter.model";
import PlatformAudit from "../../../src/modules/platform/models/PlatformAudit.model";
import PlatformAdministrator from "../../../src/modules/platform/models/PlatformAdministrator.model";
import PlatformNotification from "../../../src/modules/platform/models/PlatformNotification.model";
import Notification from "../../../src/modules/notifications/models/Notification.model";
import ReentryRequest from "../../../src/modules/platform/models/ReentryRequest.model";
import AdminSuspension from "../../../src/modules/platform/models/AdminSuspension.model";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import CompanyAccessPolicy from "../../../src/modules/platform/services/CompanyAccessPolicy";
import TrialStartService from "../../../src/modules/platform/services/TrialStartService";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import PasswordProvider from "../../../src/providers/security/PasswordProvider";
import { TokenType } from "../../../src/constants/token-type";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  SubscriptionStatus,
} from "../../../src/constants/platform";
import { Role } from "../../../src/constants/roles";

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
    PriceBook.syncIndexes(),
    FounderCounter.syncIndexes(),
    ReentryRequest.syncIndexes(),
    AdminSuspension.syncIndexes(),
    PlatformAdministrator.syncIndexes(),
    PlatformNotification.syncIndexes(),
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

describe("fase 6: cancelamento comercial e reentrada", () => {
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
      PlatformAudit.deleteMany({}),
      PlatformNotification.deleteMany({}),
      Notification.deleteMany({}),
      ReentryRequest.deleteMany({}),
      AdminSuspension.deleteMany({}),
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("cancela de imediato o trial sem pagamento e preserva dados e histórico", async () => {
    const { company, ownerCookies } = await startTrialCompany("trial-cancel");
    const ownerBefore = await User.findOne({
      companyId: company._id,
      role: Role.OWNER,
    });

    const cancelled = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("cancelled");
    expect(cancelled.body.data.cancelEffectiveAt).toBeTruthy();

    const again = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(again.status).toBe(200);
    expect(again.body.data.cancelEffectiveAt).toBe(
      cancelled.body.data.cancelEffectiveAt,
    );

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.status).toBe(SubscriptionStatus.CANCELLED);
    expect(await Company.findById(company._id)).toMatchObject({
      isActive: true,
      deletedAt: null,
    });
    const ownerAfter = await User.findById(ownerBefore!._id);
    expect(ownerAfter?.isActive).toBe(true);

    const billing = await request(app)
      .get(`/api/companies/${company._id.toString()}/billing`)
      .set("Cookie", ownerCookies);
    expect(billing.status).toBe(200);
    expect(billing.body.data.subscription.status).toBe("cancelled");
    expect(billing.body.data.cancelledSubscription.status).toBe("cancelled");
    expect(billing.body.data.currentSubscription).toBeNull();

    const access = await request(app)
      .get(`/api/companies/${company._id.toString()}/access`)
      .set("Cookie", ownerCookies);
    expect(access.status).toBe(200);
    expect(access.body.data.operationalAllowed).toBe(false);
    expect(access.body.data.reasons).toContain("SUBSCRIPTION_CANCELLED");
    expect(access.body.data.reasons).not.toContain(
      "LEGACY_COMMERCIAL_DATA_MISSING",
    );

    const audits = await PlatformAudit.find({
      companyId: company._id,
      operation: {
        $in: [
          "PLATFORM_SUBSCRIPTION_CANCEL_REQUESTED",
          "PLATFORM_SUBSCRIPTION_CANCEL_EFFECTIVE",
        ],
      },
    });
    expect(audits).toHaveLength(2);
  });

  it("recusa cancelamento de ADMIN, de outro tenant e mantém o trial inicial", async () => {
    const first = await startTrialCompany("first-trial");
    const subscriptions = await Subscription.find({
      companyId: first.company._id,
    });
    expect(subscriptions).toHaveLength(1);
    expect(subscriptions[0].status).toBe(SubscriptionStatus.TRIALING);

    const staff = await User.create({
      name: "Admin Tenant",
      email: "admin-cancel@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: first.company._id,
      role: Role.ADMIN,
      emailVerified: true,
      isActive: true,
    });
    const staffCookies = await loginAs(staff.email);
    const staffCancel = await request(app)
      .post(
        `/api/companies/${first.company._id.toString()}/subscription/cancel`,
      )
      .set("Cookie", staffCookies);
    expect(staffCancel.status).toBe(403);

    const other = await startTrialCompany("other-tenant");
    const cross = await request(app)
      .post(`/api/companies/${first.company._id.toString()}/subscription/cancel`)
      .set("Cookie", other.ownerCookies);
    expect(cross.status).toBe(404);

    const billingCross = await request(app)
      .get(`/api/companies/${first.company._id.toString()}/billing`)
      .set("Cookie", other.ownerCookies);
    expect(billingCross.status).toBe(404);
  });

  it("não concede novo trial depois do cancelamento nem na reentrada", async () => {
    const { company, ownerCookies } = await startTrialCompany("no-retrial");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);

    const token = await verificationTokenFor("owner-no-retrial@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    await TrialStartService.evaluateAndStart(company._id.toString());
    await request(app)
      .post(`/api/platform/registrations/${company._id.toString()}/approve`)
      .set("Cookie", adminSession!.cookies);

    const afterRepeat = await Subscription.find({ companyId: company._id });
    expect(afterRepeat).toHaveLength(1);
    expect(afterRepeat[0].status).toBe(SubscriptionStatus.CANCELLED);

    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    expect(requested.status).toBe(201);

    const pendingAgain = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    expect(pendingAgain.status).toBe(201);
    expect(pendingAgain.body.data.id).toBe(requested.body.data.id);

    const approved = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    const rows = await Subscription.find({ companyId: company._id }).sort({
      createdAt: 1,
    });
    expect(rows).toHaveLength(2);
    expect(rows[0].status).toBe(SubscriptionStatus.CANCELLED);
    expect(rows[1].status).toBe(SubscriptionStatus.PAST_DUE);
    expect(rows[1].trialStartedAt).toBeFalsy();
    expect(rows[1].founder).toBe(false);
    expect(rows[1].founderEligible).toBe(false);
    expect(rows[1].priceKind).toBe("standard");
    expect(rows[1].agreedAmount).toBe(79.99);

    await TrialStartService.evaluateAndStart(company._id.toString());
    const afterReentryTrial = await Subscription.find({
      companyId: company._id,
      status: SubscriptionStatus.TRIALING,
    });
    expect(afterReentryTrial).toHaveLength(0);

    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "REENTRY-1",
        idempotencyKey: "pay-reentry-1",
      });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.amount).toBe(79.99);

    const confirmed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);

    const current = await Subscription.findOne({
      companyId: company._id,
      status: { $ne: SubscriptionStatus.CANCELLED },
    });
    expect(current?.founder).toBe(false);
    expect(current?.agreedAmount).toBe(79.99);
    const counter = await FounderCounter.findOne({ key: "global" });
    expect(counter?.usedSlots ?? 0).toBe(0);
  });

  it("agenda o cancelamento no fim do período pago e recusa pagamento posterior", async () => {
    const { company, ownerCookies } = await startTrialCompany("paid-cancel");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        idempotencyKey: "pay-paid-cancel",
      });
    const confirmed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);

    const before = await Subscription.findOne({ companyId: company._id });
    const cancelled = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).not.toBe("cancelled");
    expect(new Date(cancelled.body.data.cancelEffectiveAt).getTime()).toBe(
      before!.currentPeriodEnd!.getTime(),
    );

    const access = await request(app)
      .get(`/api/companies/${company._id.toString()}/access`)
      .set("Cookie", ownerCookies);
    expect(access.body.data.operationalAllowed).toBe(true);

    const laterPayment = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        idempotencyKey: "pay-after-cancel",
      });
    expect(laterPayment.status).toBe(409);

    await Subscription.updateOne(
      { _id: before!._id },
      { cancelEffectiveAt: new Date(Date.now() - 1000) },
    );
    const blocked = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(blocked.allowed).toBe(false);
    expect(blocked.reasons).toContain("SUBSCRIPTION_CANCELLED");
  });

  it("serializa confirmação e cancelamento nos dois sentidos", async () => {
    const confirmFirst = await startTrialCompany("race-confirm");
    const submittedConfirm = await request(app)
      .post(`/api/companies/${confirmFirst.company._id.toString()}/payments`)
      .set("Cookie", confirmFirst.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "race-confirm-pay" });
    const confirmed = await request(app)
      .post(`/api/platform/payments/${submittedConfirm.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);
    const paid = await Subscription.findOne({
      companyId: confirmFirst.company._id,
    });
    const cancelAfterPay = await request(app)
      .post(
        `/api/companies/${confirmFirst.company._id.toString()}/subscription/cancel`,
      )
      .set("Cookie", confirmFirst.ownerCookies);
    expect(cancelAfterPay.status).toBe(200);
    expect(new Date(cancelAfterPay.body.data.cancelEffectiveAt).getTime()).toBe(
      paid!.currentPeriodEnd!.getTime(),
    );

    const cancelFirst = await startTrialCompany("race-cancel");
    const submittedCancel = await request(app)
      .post(`/api/companies/${cancelFirst.company._id.toString()}/payments`)
      .set("Cookie", cancelFirst.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "race-cancel-pay" });
    const cancelled = await request(app)
      .post(
        `/api/companies/${cancelFirst.company._id.toString()}/subscription/cancel`,
      )
      .set("Cookie", cancelFirst.ownerCookies);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe("cancelled");

    const refused = await request(app)
      .post(`/api/platform/payments/${submittedCancel.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(refused.status).toBe(409);
    const payment = await Payment.findById(submittedCancel.body.data.id);
    expect(payment?.status).toBe("submitted");
    const still = await Subscription.findOne({
      companyId: cancelFirst.company._id,
    });
    expect(still?.currentPeriodEnd).toBeFalsy();
    expect(still?.status).toBe(SubscriptionStatus.CANCELLED);
  });

  it("não duplica cancelamento nem reentrada em pedidos concorrentes", async () => {
    const { company, ownerCookies } = await startTrialCompany("concurrent");
    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
        .set("Cookie", ownerCookies),
      request(app)
        .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
        .set("Cookie", ownerCookies),
    ]);
    expect([first.status, second.status].every((status) => status === 200)).toBe(
      true,
    );
    expect(await Subscription.countDocuments({ companyId: company._id })).toBe(1);

    const [reentryA, reentryB] = await Promise.all([
      request(app)
        .post(`/api/companies/${company._id.toString()}/reentry`)
        .set("Cookie", ownerCookies),
      request(app)
        .post(`/api/companies/${company._id.toString()}/reentry`)
        .set("Cookie", ownerCookies),
    ]);
    expect(
      [reentryA.status, reentryB.status].every(
        (status) => status === 201 || status === 200,
      ),
    ).toBe(true);
    expect(
      await ReentryRequest.countDocuments({
        companyId: company._id,
        status: "pending",
      }),
    ).toBe(1);

    const pending = await ReentryRequest.findOne({
      companyId: company._id,
      status: "pending",
    });
    const [approveA, approveB] = await Promise.all([
      request(app)
        .post(`/api/platform/reentries/${pending!._id.toString()}/approve`)
        .set("Cookie", adminSession!.cookies),
      request(app)
        .post(`/api/platform/reentries/${pending!._id.toString()}/approve`)
        .set("Cookie", adminSession!.cookies),
    ]);
    console.info(
      `F6-A01 aprovações concorrentes HTTP: ${approveA.status} e ${approveB.status}`,
    );
    expect(
      [approveA.status, approveB.status],
      `HTTP concorrente: ${approveA.status} e ${approveB.status}`,
    ).toEqual([200, 200]);
    expect(approveA.body.data.status).toBe("approved");
    expect(approveB.body.data.status).toBe("approved");
    expect(approveA.body.data.id).toBe(pending!._id.toString());
    expect(approveB.body.data.id).toBe(pending!._id.toString());
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(1);
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: SubscriptionStatus.CANCELLED,
      }),
    ).toBe(1);
    expect(await Subscription.countDocuments({ companyId: company._id })).toBe(2);
    expect(
      await PlatformAudit.countDocuments({
        companyId: company._id,
        operation: "PLATFORM_REENTRY_APPROVED",
      }),
    ).toBe(1);
    const decided = await ReentryRequest.findById(pending!._id);
    expect(decided?.status).toBe("approved");
  });

  it("mantém uma só decisão válida quando aprovação e rejeição concorrem", async () => {
    const { company, ownerCookies } = await startTrialCompany("race-decide");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    expect(requested.status).toBe(201);

    const [approveResult, rejectResult] = await Promise.all([
      request(app)
        .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
        .set("Cookie", adminSession!.cookies),
      request(app)
        .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
        .set("Cookie", adminSession!.cookies)
        .send({ reason: "decisão concorrente" }),
    ]);

    console.info(
      `F6-A01 aprovação/rejeição concorrentes HTTP: approve=${approveResult.status} reject=${rejectResult.status}`,
    );
    const decided = await ReentryRequest.findById(requested.body.data.id);
    expect(["approved", "rejected"]).toContain(decided?.status);
    const currentCount = await Subscription.countDocuments({
      companyId: company._id,
      status: { $ne: SubscriptionStatus.CANCELLED },
    });
    const cancelledCount = await Subscription.countDocuments({
      companyId: company._id,
      status: SubscriptionStatus.CANCELLED,
    });
    expect(cancelledCount).toBe(1);

    if (decided?.status === "approved") {
      expect(
        approveResult.status,
        `aprovação HTTP ${approveResult.status}, rejeição HTTP ${rejectResult.status}`,
      ).toBe(200);
      expect(approveResult.body.data.status).toBe("approved");
      expect(rejectResult.status).toBe(409);
      expect(currentCount).toBe(1);
      expect(
        await PlatformAudit.countDocuments({
          companyId: company._id,
          operation: "PLATFORM_REENTRY_APPROVED",
        }),
      ).toBe(1);
      expect(
        await PlatformAudit.countDocuments({
          companyId: company._id,
          operation: "PLATFORM_REENTRY_REJECTED",
        }),
      ).toBe(0);
    } else {
      expect(
        rejectResult.status,
        `aprovação HTTP ${approveResult.status}, rejeição HTTP ${rejectResult.status}`,
      ).toBe(200);
      expect(rejectResult.body.data.status).toBe("rejected");
      expect(approveResult.status).toBe(409);
      expect(currentCount).toBe(0);
      expect(
        await PlatformAudit.countDocuments({
          companyId: company._id,
          operation: "PLATFORM_REENTRY_REJECTED",
        }),
      ).toBe(1);
      expect(
        await PlatformAudit.countDocuments({
          companyId: company._id,
          operation: "PLATFORM_REENTRY_APPROVED",
        }),
      ).toBe(0);
    }

    const incompatible =
      decided?.status === "approved"
        ? await request(app)
            .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
            .set("Cookie", adminSession!.cookies)
            .send({ reason: "não deve alterar" })
        : await request(app)
            .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
            .set("Cookie", adminSession!.cookies);
    expect(incompatible.status).toBe(409);
    const unchanged = await ReentryRequest.findById(requested.body.data.id);
    expect(unchanged?.status).toBe(decided?.status);
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(currentCount);
  });

  it("mantém a suspensão administrativa depois da reentrada aprovada", async () => {
    const { company, ownerCookies } = await startTrialCompany("suspend-reentry");
    const suspended = await request(app)
      .post(`/api/platform/companies/${company._id.toString()}/admin-suspensions`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "bloqueio independente" });
    expect(suspended.status).toBe(201);

    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const approved = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    const active = await AdminSuspension.findOne({
      companyId: company._id,
      endedAt: null,
    });
    expect(active).toBeTruthy();
    const access = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
    });
    expect(access.reasons).toContain("ADMIN_SUSPENSION");
  });

  it("rejeita a reentrada com motivo e não cria assinatura", async () => {
    const { company, ownerCookies } = await startTrialCompany("reject-reentry");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const rejected = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "documentação insuficiente" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("rejected");
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(0);
  });

  it("repete a rejeição de forma idempotente e recusa a aprovação posterior", async () => {
    const { company, ownerCookies } = await startTrialCompany("reject-replay");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    expect(requested.status).toBe(201);

    const rejected = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "documentação insuficiente" });
    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("rejected");

    const replay = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "documentação insuficiente" });
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe("rejected");
    expect(replay.body.data.decisionReason).toBe("documentação insuficiente");

    const incompatible = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(incompatible.status).toBe(409);

    const persisted = await ReentryRequest.findById(requested.body.data.id);
    expect(persisted?.status).toBe("rejected");
    expect(persisted?.decisionReason).toBe("documentação insuficiente");
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(0);
    expect(
      await PlatformAudit.countDocuments({
        companyId: company._id,
        operation: "PLATFORM_REENTRY_REJECTED",
      }),
    ).toBe(1);
  });

  it("repete a aprovação depois de aprovada e recusa a rejeição posterior", async () => {
    const { company, ownerCookies } = await startTrialCompany("approve-replay");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const approved = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    const replay = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe("approved");

    const incompatible = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "não deve alterar" });
    expect(incompatible.status).toBe(409);

    const persisted = await ReentryRequest.findById(requested.body.data.id);
    expect(persisted?.status).toBe("approved");
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(1);
  });

  it("preserva o 409 de preço indisponível enquanto o pedido continua pendente", async () => {
    const { company, ownerCookies } = await startTrialCompany("price-pending");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const pendingRequest = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    await PriceBook.updateMany({}, { active: false });

    const refused = await request(app)
      .post(`/api/platform/reentries/${pendingRequest.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(refused.status).toBe(409);
    const stillPending = await ReentryRequest.findById(
      pendingRequest.body.data.id,
    );
    expect(stillPending?.status).toBe("pending");
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(0);
  });

  it("não reabre a decisão aprovada quando o preço deixa de estar disponível", async () => {
    const { company, ownerCookies } = await startTrialCompany("price-decided");
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const decidedRequest = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const approved = await request(app)
      .post(`/api/platform/reentries/${decidedRequest.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    await PriceBook.updateMany({}, { active: false });
    const replay = await request(app)
      .post(`/api/platform/reentries/${decidedRequest.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(replay.status).toBe(200);
    expect(replay.body.data.status).toBe("approved");
    const persisted = await ReentryRequest.findById(decidedRequest.body.data.id);
    expect(persisted?.status).toBe("approved");
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(1);
  });

  it("quando a aprovação serializa primeiro, a rejeição posterior devolve 409", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "order-approve-first",
    );
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const approveWin = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    const rejectLose = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "tarde demais" });
    expect(approveWin.status).toBe(200);
    expect(rejectLose.status).toBe(409);
    expect((await ReentryRequest.findById(requested.body.data.id))?.status).toBe(
      "approved",
    );
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(1);
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: SubscriptionStatus.CANCELLED,
      }),
    ).toBe(1);
    expect(
      await PlatformAudit.countDocuments({
        companyId: company._id,
        operation: "PLATFORM_REENTRY_APPROVED",
      }),
    ).toBe(1);
  });

  it("quando a rejeição serializa primeiro, a aprovação posterior devolve 409", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "order-reject-first",
    );
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const requested = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const rejectWin = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "rejeição primeiro" });
    const approveLose = await request(app)
      .post(`/api/platform/reentries/${requested.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(rejectWin.status).toBe(200);
    expect(approveLose.status).toBe(409);
    expect((await ReentryRequest.findById(requested.body.data.id))?.status).toBe(
      "rejected",
    );
    expect(
      await Subscription.countDocuments({
        companyId: company._id,
        status: { $ne: SubscriptionStatus.CANCELLED },
      }),
    ).toBe(0);
    expect(
      await PlatformAudit.countDocuments({
        companyId: company._id,
        operation: "PLATFORM_REENTRY_APPROVED",
      }),
    ).toBe(0);
  });

  it("bloqueia no instante cancelEffectiveAt e preserva o cancelamento público", async () => {
    const { company, ownerCookies } = await startTrialCompany("exact-cancel");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-exact-cancel" });
    await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);

    const subscription = await Subscription.findOne({ companyId: company._id });
    const effectiveAt = subscription!.cancelEffectiveAt!;

    const before = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date(effectiveAt.getTime() - 1000),
    });
    expect(before.allowed).toBe(true);

    const atEffective = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: effectiveAt,
    });
    expect(atEffective.allowed).toBe(false);
    expect(atEffective.reasons).toContain("SUBSCRIPTION_CANCELLED");

    const after = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: new Date(effectiveAt.getTime() + 1000),
    });
    expect(after.allowed).toBe(false);

    const publicBook = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "PUBLIC_BOOK",
      evaluatedAt: effectiveAt,
    });
    expect(publicBook.allowed).toBe(false);

    const publicCancel = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "PUBLIC_CANCEL_EXISTING",
      evaluatedAt: effectiveAt,
    });
    expect(publicCancel.allowed).toBe(true);

    const exception = await request(app)
      .post(
        `/api/platform/companies/${company._id.toString()}/financial-exceptions`,
      )
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "não remove cancelamento", days: 1 });
    expect([201, 409]).toContain(exception.status);

    const stillCancelled = await CompanyAccessPolicy.evaluate({
      companyId: company._id.toString(),
      operation: "TENANT_OPERATE",
      evaluatedAt: effectiveAt,
    });
    expect(stillCancelled.reasons).toContain("SUBSCRIPTION_CANCELLED");
  });

  it("aceita a submissão antes do cancelamento e recusa depois do pedido", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "submit-before-cancel",
    );
    const submittedFirst = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-before-cancel" });
    expect(submittedFirst.status).toBe(201);

    const cancelAfterSubmit = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(cancelAfterSubmit.status).toBe(200);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);

    const refused = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-after-cancel-request" });
    expect(refused.status).toBe(409);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);
  });

  it("recusa a submissão depois do cancelamento agendado", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "submit-after-schedule",
    );
    const paid = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-schedule-base" });
    await request(app)
      .post(`/api/platform/payments/${paid.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    const scheduled = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(scheduled.status).toBe(200);
    expect(scheduled.body.data.cancelEffectiveAt).toBeTruthy();
    const refusedScheduled = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-after-schedule" });
    expect(refusedScheduled.status).toBe(409);
    expect(
      await Payment.countDocuments({
        companyId: company._id,
        status: "submitted",
      }),
    ).toBe(0);
  });

  it("recusa a submissão depois da assinatura cancelada", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "submit-after-cancel",
    );
    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const refusedCancelled = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-after-cancelled" });
    expect(refusedCancelled.status).toBe(409);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(0);
  });

  it("serializa submissão e cancelamento concorrentes sem pagamento duplicado", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "submit-race-cancel",
    );
    const [submitRace, cancelRace] = await Promise.all([
      request(app)
        .post(`/api/companies/${company._id.toString()}/payments`)
        .set("Cookie", ownerCookies)
        .send({ method: "mbway", idempotencyKey: "pay-race-submit" }),
      request(app)
        .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
        .set("Cookie", ownerCookies),
    ]);
    console.info(
      `F6-A02 submissão/cancelamento concorrentes HTTP: submit=${submitRace.status} cancel=${cancelRace.status}`,
    );
    expect(cancelRace.status).toBe(200);
    expect(
      [201, 409],
      `submissão HTTP ${submitRace.status}, cancelamento HTTP ${cancelRace.status}`,
    ).toContain(submitRace.status);

    const racedPayments = await Payment.find({ companyId: company._id });
    const racedSubscription = await Subscription.findOne({
      companyId: company._id,
    });
    expect(racedPayments.length).toBeLessThanOrEqual(1);
    expect(racedSubscription?.cancelEffectiveAt).toBeTruthy();

    if (submitRace.status === 201) {
      expect(racedPayments).toHaveLength(1);
      expect(racedPayments[0].status).toBe("submitted");
      const confirmAfterRace = await request(app)
        .post(`/api/platform/payments/${racedPayments[0]._id.toString()}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({});
      expect(confirmAfterRace.status).toBe(409);
      const stillSubmitted = await Payment.findById(racedPayments[0]._id);
      expect(stillSubmitted?.status).toBe("submitted");
      expect(racedSubscription?.currentPeriodEnd).toBeFalsy();
    } else {
      expect(racedPayments).toHaveLength(0);
    }
  });

  it("quando a submissão serializa primeiro, a confirmação posterior não ultrapassa o cancelamento", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "order-submit-first",
    );
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-order-submit-first" });
    expect(submitted.status).toBe(201);
    const cancelAfter = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(cancelAfter.status).toBe(200);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);
    const confirmAfter = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmAfter.status).toBe(409);
    const payment = await Payment.findById(submitted.body.data.id);
    expect(payment?.status).toBe("submitted");
    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.currentPeriodEnd).toBeFalsy();
    expect(subscription?.cancelEffectiveAt).toBeTruthy();
  });

  it("quando o cancelamento serializa primeiro, a submissão devolve 409 e não cria pagamento", async () => {
    const { company, ownerCookies } = await startTrialCompany(
      "order-cancel-first",
    );
    const cancelled = await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    expect(cancelled.status).toBe(200);
    const refused = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-order-cancel-first" });
    expect(refused.status).toBe(409);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(0);
  });

  it("valida a idempotência da chave com a assinatura vigente da tentativa actual", async () => {
    const { company, ownerCookies } = await startTrialCompany("idem-fingerprint");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "REF-1",
        idempotencyKey: "pay-idem-1",
      });
    expect(first.status).toBe(201);

    const replay = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "REF-1",
        idempotencyKey: "pay-idem-1",
      });
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(first.body.data.id);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);

    const different = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "REF-OTHER",
        idempotencyKey: "pay-idem-1",
      });
    expect(different.status).toBe(409);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);

    const [raceA, raceB] = await Promise.all([
      request(app)
        .post(`/api/companies/${company._id.toString()}/payments`)
        .set("Cookie", ownerCookies)
        .send({
          method: "mbway",
          reference: "REF-1",
          idempotencyKey: "pay-idem-1",
        }),
      request(app)
        .post(`/api/companies/${company._id.toString()}/payments`)
        .set("Cookie", ownerCookies)
        .send({
          method: "mbway",
          reference: "REF-1",
          idempotencyKey: "pay-idem-1",
        }),
    ]);
    expect([raceA.status, raceB.status].every((status) => status === 201)).toBe(
      true,
    );
    expect(raceA.body.data.id).toBe(first.body.data.id);
    expect(raceB.body.data.id).toBe(first.body.data.id);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);

    await request(app)
      .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
      .set("Cookie", ownerCookies);
    const reentry = await request(app)
      .post(`/api/companies/${company._id.toString()}/reentry`)
      .set("Cookie", ownerCookies);
    const approved = await request(app)
      .post(`/api/platform/reentries/${reentry.body.data.id}/approve`)
      .set("Cookie", adminSession!.cookies);
    expect(approved.status).toBe(200);

    const reused = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "REF-1",
        idempotencyKey: "pay-idem-1",
      });
    expect(reused.status).toBe(409);
    const payments = await Payment.find({ companyId: company._id });
    expect(payments).toHaveLength(1);
    expect(payments[0]._id.toString()).toBe(first.body.data.id);
    const current = await Subscription.findOne({
      companyId: company._id,
      status: { $ne: SubscriptionStatus.CANCELLED },
    });
    expect(payments[0].subscriptionId.toString()).not.toBe(
      current!._id.toString(),
    );
  });

  it("mantém um único estado coerente quando confirmação e cancelamento correm juntos", async () => {
    const { company, ownerCookies } = await startTrialCompany("race-together");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-race-together" });

    const [confirmResult, cancelResult] = await Promise.all([
      request(app)
        .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
      request(app)
        .post(`/api/companies/${company._id.toString()}/subscription/cancel`)
        .set("Cookie", ownerCookies),
    ]);

    expect(cancelResult.status).toBe(200);
    const payment = await Payment.findById(submitted.body.data.id);
    const subscription = await Subscription.findOne({ companyId: company._id });

    if (payment?.status === "confirmed") {
      expect(confirmResult.status).toBe(200);
      expect(subscription?.currentPeriodEnd).toBeTruthy();
      expect(subscription?.cancelEffectiveAt?.getTime()).toBe(
        subscription?.currentPeriodEnd?.getTime(),
      );
    } else {
      expect(confirmResult.status).toBe(409);
      expect(payment?.status).toBe("submitted");
      expect(subscription?.status).toBe(SubscriptionStatus.CANCELLED);
      expect(subscription?.currentPeriodEnd).toBeFalsy();
    }
  });
});
