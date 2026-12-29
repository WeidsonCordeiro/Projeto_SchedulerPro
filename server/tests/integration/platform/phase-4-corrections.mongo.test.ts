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
import PlatformSchedulerLock from "../../../src/modules/platform/models/PlatformSchedulerLock.model";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import FounderPricingService from "../../../src/modules/platform/services/FounderPricingService";
import SubscriptionService from "../../../src/modules/platform/services/SubscriptionService";
import SubscriptionStatusScheduler from "../../../src/modules/platform/scheduler/SubscriptionStatusScheduler";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import PasswordProvider from "../../../src/providers/security/PasswordProvider";
import { TokenType } from "../../../src/constants/token-type";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  PaymentStatus,
  SubscriptionStatus,
} from "../../../src/constants/platform";
import { Role } from "../../../src/constants/roles";
import { HttpMessages } from "../../../src/constants/http-messages";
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
    PriceBook.syncIndexes(),
    FounderCounter.syncIndexes(),
    PlatformAdministrator.syncIndexes(),
    PlatformNotification.syncIndexes(),
    PlatformSchedulerLock.syncIndexes(),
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

async function submitAndConfirm(
  companyId: string,
  ownerCookies: string[],
  idempotencyKey: string,
) {
  const submitted = await request(app)
    .post(`/api/companies/${companyId}/payments`)
    .set("Cookie", ownerCookies)
    .send({ method: "mbway", idempotencyKey });
  const confirmed = await request(app)
    .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
    .set("Cookie", adminSession!.cookies)
    .send({});
  return { submitted, confirmed };
}

async function expirePaidPeriod(companyId: string) {
  const subscription = await Subscription.findOne({ companyId });
  const trialStartedAt = DateTime.now().minus({ days: 70 }).toJSDate();
  const trialEndsAt = DateTime.now().minus({ days: 40 }).toJSDate();
  const pastStart = trialEndsAt;
  const pastEnd = DateTime.now().minus({ days: 10 }).toJSDate();
  subscription!.trialStartedAt = trialStartedAt;
  subscription!.trialEndsAt = trialEndsAt;
  subscription!.status = SubscriptionStatus.ACTIVE;
  subscription!.currentPeriodStart = pastStart;
  subscription!.currentPeriodEnd = pastEnd;
  subscription!.graceEndsAt = DateTime.now().minus({ days: 7 }).toJSDate();
  await subscription!.save();
  await Payment.updateMany(
    { companyId, status: PaymentStatus.CONFIRMED },
    { periodStart: pastStart, periodEnd: pastEnd },
  );
  return (await Subscription.findById(subscription!._id))!;
}

describe("fase 4: correcções comerciais", () => {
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
    vi.restoreAllMocks();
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
      PlatformSchedulerLock.deleteMany({}),
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("não grava past_due a partir de um snapshot anterior à confirmação", async () => {
    const { company, ownerCookies } = await startTrialCompany("stale-eval");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-stale-eval-1",
    );
    await expirePaidPeriod(company._id.toString());
    await SubscriptionService.evaluateCurrentByCompanyId(company._id.toString());

    const stale = await Subscription.findOne({ companyId: company._id });
    expect(stale?.status).toBe(SubscriptionStatus.PAST_DUE);

    const renewal = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-stale-eval-2" });
    const confirmed = await request(app)
      .post(`/api/platform/payments/${renewal.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(confirmed.status).toBe(200);

    const afterPayment = await Subscription.findOne({ companyId: company._id });
    await SubscriptionService.evaluateAndPersistStatus(stale!, new Date());

    const finalState = await Subscription.findOne({ companyId: company._id });
    expect(finalState?.status).toBe(SubscriptionStatus.ACTIVE);
    expect(finalState?.currentPeriodStart?.getTime()).toBe(
      afterPayment?.currentPeriodStart?.getTime(),
    );
    expect(finalState?.currentPeriodEnd?.getTime()).toBe(
      afterPayment?.currentPeriodEnd?.getTime(),
    );
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("mantém o estado pago quando o scheduler corre em paralelo com a confirmação", async () => {
    const { company, ownerCookies } = await startTrialCompany("race-sched");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-race-sched-1",
    );
    await expirePaidPeriod(company._id.toString());
    await SubscriptionService.evaluateCurrentByCompanyId(company._id.toString());

    const renewal = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-race-sched-2" });

    await Promise.all([
      request(app)
        .post(`/api/platform/payments/${renewal.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
      SubscriptionStatusScheduler.run(new Date()),
    ]);

    await SubscriptionService.evaluateCurrentByCompanyId(company._id.toString());
    const finalState = await Subscription.findOne({ companyId: company._id });
    expect(finalState?.status).toBe(SubscriptionStatus.ACTIVE);
    expect(finalState?.currentPeriodEnd?.getTime()).toBeGreaterThan(Date.now());
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("reavalia de forma idempotente depois da regularização", async () => {
    const { company, ownerCookies } = await startTrialCompany("reeval");
    await submitAndConfirm(company._id.toString(), ownerCookies, "pay-reeval-1");
    await expirePaidPeriod(company._id.toString());
    await submitAndConfirm(company._id.toString(), ownerCookies, "pay-reeval-2");

    await SubscriptionService.evaluateCurrentByCompanyId(company._id.toString());
    await SubscriptionService.evaluateCurrentByCompanyId(company._id.toString());
    const finalState = await Subscription.findOne({ companyId: company._id });
    expect(finalState?.status).toBe(SubscriptionStatus.ACTIVE);
  });

  it("altera o preço activo de forma atómica e preserva o acordo anterior", async () => {
    const { company, ownerCookies } = await startTrialCompany("price-atomic");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-price-atomic",
    );

    const updated = await request(app)
      .patch("/api/platform/price-book")
      .set("Cookie", adminSession!.cookies)
      .send({
        country: "PT",
        founderAmount: 59.99,
        standardAmount: 89.99,
        reason: "Actualização atómica",
      });
    expect(updated.status).toBe(200);

    const active = await PriceBook.find({ country: "PT", active: true });
    expect(active).toHaveLength(1);
    expect(active[0].founderAmount).toBe(59.99);
    expect(active[0].updatedBy?.toString()).toBeTruthy();
    expect(await PriceBook.countDocuments({ country: "PT" })).toBe(2);

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.agreedAmount).toBe(49.99);
  });

  it("faz rollback do PriceBook se a criação do novo preço falhar", async () => {
    const createSpy = vi
      .spyOn(PriceBook, "create")
      .mockRejectedValueOnce(new Error("falha injectada no PriceBook"));

    await expect(
      PriceBookService.updateActivePrice({
        country: "PT",
        founderAmount: 59.99,
        standardAmount: 89.99,
        administratorId: "507f1f77bcf86cd799439011",
        reason: "Falha intermédia",
      }),
    ).rejects.toThrow("falha injectada no PriceBook");

    createSpy.mockRestore();

    const active = await PriceBook.find({ country: "PT", active: true });
    expect(active).toHaveLength(1);
    expect(active[0].founderAmount).toBe(49.99);
    expect(active[0].standardAmount).toBe(79.99);
  });

  it("impede dois preços activos concorrentes para o mesmo país", async () => {
    const [first, second] = await Promise.all([
      request(app)
        .patch("/api/platform/price-book")
        .set("Cookie", adminSession!.cookies)
        .send({
          country: "PT",
          founderAmount: 51.99,
          standardAmount: 81.99,
          reason: "Concorrente A",
        }),
      request(app)
        .patch("/api/platform/price-book")
        .set("Cookie", adminSession!.cookies)
        .send({
          country: "PT",
          founderAmount: 52.99,
          standardAmount: 82.99,
          reason: "Concorrente B",
        }),
    ]);

    expect([first.status, second.status].some((status) => status === 200)).toBe(
      true,
    );
    const active = await PriceBook.find({ country: "PT", active: true });
    expect(active).toHaveLength(1);
    expect(["PT"]).toContain(active[0].country);
    expect(active[0].currency).toBe("EUR");
  });

  it("faz rollback da vaga Founder se a confirmação falhar depois da reserva", async () => {
    await FounderCounter.create({
      key: "global",
      usedSlots: 4,
      maxSlots: 5,
      assignments: [],
    });

    const first = await startTrialCompany("founder-rollback");
    const submitted = await request(app)
      .post(`/api/companies/${first.company._id.toString()}/payments`)
      .set("Cookie", first.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-founder-rollback" });

    const original = FounderPricingService.tryAssign.bind(FounderPricingService);
    const spy = vi
      .spyOn(FounderPricingService, "tryAssign")
      .mockImplementation(async (input) => {
        await original(input);
        throw new Error("falha depois da reserva Founder");
      });

    const failed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    expect(failed.status).toBeGreaterThanOrEqual(400);

    spy.mockRestore();

    const counterAfterFailure = await FounderCounter.findOne({ key: "global" });
    expect(counterAfterFailure?.usedSlots).toBe(4);
    expect(counterAfterFailure?.assignments ?? []).toHaveLength(0);
    expect(
      (await Payment.findById(submitted.body.data.id))?.status,
    ).toBe(PaymentStatus.SUBMITTED);
    const subscription = await Subscription.findOne({
      companyId: first.company._id,
    });
    expect(subscription?.currentPeriodStart ?? null).toBeNull();
    expect(subscription?.agreedAmount ?? null).toBeNull();
    expect(subscription?.founder).toBe(false);

    const second = await startTrialCompany("founder-after-rollback");
    const later = await submitAndConfirm(
      second.company._id.toString(),
      second.ownerCookies,
      "pay-founder-after-rollback",
    );
    expect(later.confirmed.status).toBe(200);
    const laterSub = await Subscription.findOne({
      companyId: second.company._id,
    });
    expect(laterSub?.founder).toBe(true);
    expect((await FounderCounter.findOne({ key: "global" }))?.usedSlots).toBe(5);
  });

  it("repete a mesma chave com o mesmo fingerprint e recusa fingerprint diferente", async () => {
    const { company, ownerCookies } = await startTrialCompany("idem-fp");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "MBW-FP",
        idempotencyKey: "pay-idem-fp-1",
      });
    const replay = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "MBW-FP",
        idempotencyKey: "pay-idem-fp-1",
      });
    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(first.body.data.id);

    const conflict = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "bank_transfer",
        reference: "MBW-FP",
        idempotencyKey: "pay-idem-fp-1",
      });
    expect(conflict.status).toBe(409);
    expect(conflict.body.message).toBe(HttpMessages.PAYMENT_IDEMPOTENCY_CONFLICT);
    expect(await Payment.countDocuments({ companyId: company._id })).toBe(1);
  });

  it("repete a confirmação sem criar outro período", async () => {
    const { company, ownerCookies } = await startTrialCompany("confirm-replay");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-confirm-replay" });

    const first = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    const second = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(
      await Payment.countDocuments({
        companyId: company._id,
        status: PaymentStatus.CONFIRMED,
      }),
    ).toBe(1);
  });

  it("não cria dados comerciais para uma empresa antiga", async () => {
    const legacy = await Company.create({
      name: "empresa-legada-fase4",
      timezone: "Europe/Lisbon",
      isActive: false,
    });
    await User.create({
      name: "Owner Legado",
      email: "owner-legado-fase4@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: legacy._id,
      role: Role.OWNER,
      emailVerified: true,
    });
    const ownerCookies = await loginAs("owner-legado-fase4@example.com");

    const billing = await request(app)
      .get(`/api/companies/${legacy._id.toString()}/billing`)
      .set("Cookie", ownerCookies);
    const payment = await request(app)
      .post(`/api/companies/${legacy._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-legacy-fase4" });

    expect(billing.status).toBe(409);
    expect(billing.status).not.toBe(500);
    expect(billing.body.message).toBe(HttpMessages.COMMERCIAL_DATA_MISSING);
    expect(payment.status).toBe(409);
    expect(payment.body.message).toBe(HttpMessages.COMMERCIAL_DATA_MISSING);
    expect(await Subscription.countDocuments({ companyId: legacy._id })).toBe(0);
    expect(await Payment.countDocuments({ companyId: legacy._id })).toBe(0);
    expect((await FounderCounter.findOne({ key: "global" }))?.usedSlots ?? 0).toBe(
      0,
    );
    const unchanged = await Company.findById(legacy._id);
    expect(unchanged?.country ?? null).toBeNull();
    expect(unchanged?.approvalStatus ?? null).toBeFalsy();
    expect(unchanged?.isActive).toBe(false);
  });

  it("executa o scheduler de imediato, transita para past_due e não altera isActive", async () => {
    const { company, ownerCookies } = await startTrialCompany("sched-due");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-sched-due",
    );
    await expirePaidPeriod(company._id.toString());

    await SubscriptionStatusScheduler.run(new Date());
    const afterFirst = await Subscription.findOne({ companyId: company._id });
    expect(afterFirst?.status).toBe(SubscriptionStatus.PAST_DUE);

    await SubscriptionStatusScheduler.run(new Date());
    const afterSecond = await Subscription.findOne({ companyId: company._id });
    expect(afterSecond?.status).toBe(SubscriptionStatus.PAST_DUE);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });

  it("recupera o scheduler depois de uma falha e aceita atraso", async () => {
    const { company, ownerCookies } = await startTrialCompany("sched-fail");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-sched-fail",
    );
    await expirePaidPeriod(company._id.toString());

    const spy = vi
      .spyOn(SubscriptionService, "evaluateAllCurrent")
      .mockRejectedValueOnce(new Error("falha do scheduler"));
    await SubscriptionStatusScheduler.run(new Date());
    spy.mockRestore();

    expect(
      (await Subscription.findOne({ companyId: company._id }))?.status,
    ).toBe(SubscriptionStatus.ACTIVE);

    const delayedNow = DateTime.now().plus({ days: 1 }).toJSDate();
    await SubscriptionStatusScheduler.run(delayedNow);
    expect(
      (await Subscription.findOne({ companyId: company._id }))?.status,
    ).toBe(SubscriptionStatus.PAST_DUE);
  });

  it("avalia em concorrência sem perder o período pago", async () => {
    const { company, ownerCookies } = await startTrialCompany("sched-concurrent");
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-sched-concurrent",
    );
    await expirePaidPeriod(company._id.toString());
    await submitAndConfirm(
      company._id.toString(),
      ownerCookies,
      "pay-sched-concurrent-2",
    );

    await Promise.all([
      SubscriptionService.evaluateAllCurrent(new Date()),
      SubscriptionService.evaluateAllCurrent(new Date()),
    ]);

    const finalState = await Subscription.findOne({ companyId: company._id });
    expect(finalState?.status).toBe(SubscriptionStatus.ACTIVE);
    expect((await Company.findById(company._id))?.isActive).toBe(true);
  });
});
