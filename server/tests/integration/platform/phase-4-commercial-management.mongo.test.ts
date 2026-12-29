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
import PlatformActivationToken from "../../../src/modules/platform/models/PlatformActivationToken.model";
import PlatformInitialAdmin from "../../../src/modules/platform/models/PlatformInitialAdmin.model";
import PlatformSession from "../../../src/modules/platform/models/PlatformSession.model";
import PlatformSettings from "../../../src/modules/platform/models/PlatformSettings.model";
import PlatformNotification from "../../../src/modules/platform/models/PlatformNotification.model";
import Notification from "../../../src/modules/notifications/models/Notification.model";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import { TokenType } from "../../../src/constants/token-type";
import { env } from "../../../src/config/env";
import {
  ALL_PLATFORM_PERMISSIONS,
  PaymentStatus,
  PlatformPermission,
  SubscriptionStatus,
} from "../../../src/constants/platform";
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

function registerPayload(suffix: string, country: "PT" | "BR" = "PT") {
  return {
    name: "Owner Teste",
    email: `owner-${suffix}@example.com`,
    password: "password123",
    confirmPassword: "password123",
    company: {
      name: `empresa-${suffix}`,
      timezone: country === "BR" ? "America/Sao_Paulo" : "Europe/Lisbon",
      country,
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

async function startTrialCompany(suffix: string, country: "PT" | "BR" = "PT") {
  await AuthService.register(registerPayload(suffix, country));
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

describe("fase 4: gestão comercial", () => {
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
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("expõe preços PT e BR com as moedas correctas", async () => {
    const response = await request(app)
      .get("/api/platform/price-book")
      .set("Cookie", adminSession!.cookies);

    expect(response.status).toBe(200);
    const byCountry = Object.fromEntries(
      response.body.data.map((row: { country: string }) => [row.country, row]),
    );
    expect(byCountry.PT.currency).toBe("EUR");
    expect(byCountry.PT.founderAmount).toBe(49.99);
    expect(byCountry.BR.currency).toBe("BRL");
    expect(byCountry.BR.standardAmount).toBe(79.99);
  });

  it("OWNER submete pagamento e o administrador confirma o primeiro período no fim do trial", async () => {
    const { company, ownerCookies } = await startTrialCompany("trial-pay");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "MBW-1",
        idempotencyKey: "pay-trial-pay-1",
      });

    expect(submitted.status).toBe(201);
    expect(submitted.body.data.status).toBe("submitted");
    expect(submitted.body.data.currency).toBe("EUR");

    const confirmed = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.status).toBe("confirmed");

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.status).toBe(SubscriptionStatus.TRIALING);
    expect(subscription?.agreedAmount).toBe(49.99);
    expect(subscription?.founder).toBe(true);
    expect(subscription?.currentPeriodStart?.getTime()).toBe(
      subscription?.trialEndsAt?.getTime(),
    );
    expect(subscription?.trialEndsAt).toBeTruthy();

    const companyAfter = await Company.findById(company._id);
    expect(companyAfter?.isActive).toBe(true);
  });

  it("recusa método, moeda e confirmação pelo OWNER", async () => {
    const { company, ownerCookies } = await startTrialCompany("invalid");

    const pix = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "pix",
        idempotencyKey: "pay-invalid-pix",
      });
    expect(pix.status).toBe(400);

    const currency = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        currency: "BRL",
        idempotencyKey: "pay-invalid-currency",
      });
    expect(currency.status).toBe(400);

    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        idempotencyKey: "pay-invalid-ok",
      });

    const ownerConfirm = await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", ownerCookies)
      .send({});
    expect(ownerConfirm.status).toBe(401);
  });

  it("administrador sem permissão não confirma pagamento", async () => {
    const { company, ownerCookies } = await startTrialCompany("noperm");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "bank_transfer",
        idempotencyKey: "pay-noperm-1",
      });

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
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", login.headers["set-cookie"] as string[])
      .send({});
    expect(refused.status).toBe(403);
  });

  it("a sexta empresa recebe preço standard e duas confirmações da última vaga não duplicam Founder", async () => {
    await FounderCounter.create({
      key: "global",
      usedSlots: 4,
      maxSlots: 5,
      assignments: [],
    });

    const fifth = await startTrialCompany("founder-5");
    const sixth = await startTrialCompany("founder-6");
    const fifthSubmit = await request(app)
      .post(`/api/companies/${fifth.company._id.toString()}/payments`)
      .set("Cookie", fifth.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-founder-5" });
    const sixthSubmit = await request(app)
      .post(`/api/companies/${sixth.company._id.toString()}/payments`)
      .set("Cookie", sixth.ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-founder-6" });

    const [fifthConfirm, sixthConfirm] = await Promise.all([
      request(app)
        .post(`/api/platform/payments/${fifthSubmit.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
      request(app)
        .post(`/api/platform/payments/${sixthSubmit.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
    ]);

    expect([fifthConfirm.status, sixthConfirm.status].sort()).toEqual([200, 200]);

    const fifthSub = await Subscription.findOne({
      companyId: fifth.company._id,
    });
    const sixthSub = await Subscription.findOne({
      companyId: sixth.company._id,
    });
    const founders = [fifthSub?.founder, sixthSub?.founder].filter(Boolean);
    expect(founders).toHaveLength(1);
    expect(
      [fifthSub?.agreedAmount, sixthSub?.agreedAmount].sort(),
    ).toEqual([49.99, 79.99]);

    const counter = await FounderCounter.findOne({ key: "global" });
    expect(counter?.usedSlots).toBe(5);
  });

  it("confirmação concorrente do mesmo pagamento aplica um único período", async () => {
    const { company, ownerCookies } = await startTrialCompany("dup-confirm");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-dup-confirm" });

    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
      request(app)
        .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
        .set("Cookie", adminSession!.cookies)
        .send({}),
    ]);

    expect([first.status, second.status].every((status) => status === 200)).toBe(
      true,
    );
    expect(
      await Payment.countDocuments({
        companyId: company._id,
        status: PaymentStatus.CONFIRMED,
      }),
    ).toBe(1);
    const counter = await FounderCounter.findOne({ key: "global" });
    expect(counter?.usedSlots).toBe(1);
  });

  it("alterar a tabela não muda o preço acordado", async () => {
    const { company, ownerCookies } = await startTrialCompany("price-lock");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-price-lock" });
    await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    const updated = await request(app)
      .patch("/api/platform/price-book")
      .set("Cookie", adminSession!.cookies)
      .send({
        country: "PT",
        founderAmount: 59.99,
        standardAmount: 89.99,
        reason: "Actualização de tabela",
      });
    expect(updated.status).toBe(200);

    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.agreedAmount).toBe(49.99);
  });

  it("pagamento antecipado começa no fim do período já pago", async () => {
    const { company, ownerCookies } = await startTrialCompany("renew");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-renew-1" });
    await request(app)
      .post(`/api/platform/payments/${first.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    const subscription = await Subscription.findOne({ companyId: company._id });
    const firstEnd = subscription!.currentPeriodEnd!;

    const second = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-renew-2" });
    const confirmed = await request(app)
      .post(`/api/platform/payments/${second.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    expect(confirmed.status).toBe(200);
    expect(new Date(confirmed.body.data.periodStart).getTime()).toBe(
      firstEnd.getTime(),
    );
  });

  it("regularização após tolerância usa a data da confirmação", async () => {
    const { company, ownerCookies } = await startTrialCompany("late");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-late-1" });
    await request(app)
      .post(`/api/platform/payments/${first.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});

    const subscription = await Subscription.findOne({ companyId: company._id });
    const pastStart = DateTime.now().minus({ days: 40 }).toJSDate();
    const pastEnd = DateTime.now().minus({ days: 10 }).toJSDate();
    subscription!.currentPeriodStart = pastStart;
    subscription!.currentPeriodEnd = pastEnd;
    subscription!.status = SubscriptionStatus.PAST_DUE;
    await subscription!.save();
    await Payment.updateMany(
      { companyId: company._id, status: PaymentStatus.CONFIRMED },
      { periodStart: pastStart, periodEnd: pastEnd },
    );

    const second = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-late-2" });
    const before = Date.now();
    const confirmed = await request(app)
      .post(`/api/platform/payments/${second.body.data.id}/confirm`)
      .set("Cookie", adminSession!.cookies)
      .send({});
    const after = Date.now();

    expect(confirmed.status).toBe(200);
    const start = new Date(confirmed.body.data.periodStart).getTime();
    expect(start).toBeGreaterThanOrEqual(before - 1000);
    expect(start).toBeLessThanOrEqual(after + 1000);
  });

  it("rejeita pagamento submetido e a mesma chave devolve o mesmo pedido", async () => {
    const { company, ownerCookies } = await startTrialCompany("reject");
    const first = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "MBW-REJECT",
        idempotencyKey: "pay-reject-1",
      });
    const replay = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({
        method: "mbway",
        reference: "MBW-REJECT",
        idempotencyKey: "pay-reject-1",
      });

    expect(first.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(replay.body.data.id).toBe(first.body.data.id);

    const rejected = await request(app)
      .post(`/api/platform/payments/${first.body.data.id}/reject`)
      .set("Cookie", adminSession!.cookies)
      .send({ reason: "Comprovativo ilegível" });

    expect(rejected.status).toBe(200);
    expect(rejected.body.data.status).toBe("rejected");
    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.agreedAmount ?? null).toBeNull();
    const counter = await FounderCounter.findOne({ key: "global" });
    expect(counter?.usedSlots ?? 0).toBe(0);
  });

  it("administrador regista e confirma um pagamento recebido", async () => {
    const { company } = await startTrialCompany("admin-reg");
    const registered = await request(app)
      .post("/api/platform/payments")
      .set("Cookie", adminSession!.cookies)
      .send({
        companyId: company._id.toString(),
        method: "bank_transfer",
        reference: "TRF-1",
        idempotencyKey: "pay-admin-reg-1",
      });

    expect(registered.status).toBe(201);
    expect(registered.body.data.status).toBe("confirmed");
    const subscription = await Subscription.findOne({ companyId: company._id });
    expect(subscription?.agreedAmount).toBe(49.99);
    expect(subscription?.status).toBe(SubscriptionStatus.TRIALING);
  });

  it("empresa brasileira usa Pix e BRL", async () => {
    const { company, ownerCookies } = await startTrialCompany("brasil", "BR");
    const submitted = await request(app)
      .post(`/api/companies/${company._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "pix", idempotencyKey: "pay-brasil-1" });
    expect(submitted.status).toBe(201);
    expect(submitted.body.data.currency).toBe("BRL");
  });

  it("isolamento: OWNER não consulta billing de outra empresa", async () => {
    const first = await startTrialCompany("iso-a");
    const second = await startTrialCompany("iso-b");
    const crossed = await request(app)
      .get(`/api/companies/${second.company._id.toString()}/billing`)
      .set("Cookie", first.ownerCookies);
    expect(crossed.status).toBe(404);
  });
});
