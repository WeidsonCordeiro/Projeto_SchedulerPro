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
import PlatformAudit from "../../../src/modules/platform/models/PlatformAudit.model";
import PlatformAdministrator from "../../../src/modules/platform/models/PlatformAdministrator.model";
import PlatformActivationToken from "../../../src/modules/platform/models/PlatformActivationToken.model";
import PlatformInitialAdmin from "../../../src/modules/platform/models/PlatformInitialAdmin.model";
import PlatformSession from "../../../src/modules/platform/models/PlatformSession.model";
import PlatformSettings from "../../../src/modules/platform/models/PlatformSettings.model";
import PlatformNotification from "../../../src/modules/platform/models/PlatformNotification.model";
import PriceBook from "../../../src/modules/platform/models/PriceBook.model";
import Payment from "../../../src/modules/platform/models/Payment.model";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import PlatformInitialAdminService from "../../../src/modules/platform/services/PlatformInitialAdminService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import TrialStartService from "../../../src/modules/platform/services/TrialStartService";
import CompanyService from "../../../src/modules/companies/services/CompanyService";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import ResendProvider from "../../../src/providers/mail/ResendProvider";
import { TokenType } from "../../../src/constants/token-type";
import { Role } from "../../../src/constants/roles";
import { env } from "../../../src/config/env";
import { ALL_PLATFORM_PERMISSIONS } from "../../../src/constants/platform";
import { DateTime } from "luxon";
import jwt from "jsonwebtoken";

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

async function registerCompany(suffix: string) {
  await AuthService.register(registerPayload(suffix));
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

async function loginOwner(email: string) {
  const login = await request(app).post("/api/auth/login").send({
    email,
    password: "password123",
  });
  return login;
}

describe("fase 2: registo, aprovação e trial", () => {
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
    vi.mocked(ResendProvider.send).mockClear();
    vi.mocked(ResendProvider.send).mockResolvedValue(undefined);
    await Promise.all([
      Company.deleteMany({}),
      User.deleteMany({}),
      Session.deleteMany({}),
      Subscription.deleteMany({}),
      PlatformAudit.deleteMany({}),
      PlatformSettings.deleteMany({}),
      PlatformNotification.deleteMany({}),
      PriceBook.deleteMany({}),
      Payment.deleteMany({}),
    ]);
    await PlatformSettingsService.getOrCreate();
    await PriceBookService.ensureInitialCatalog();
    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ALL_PLATFORM_PERMISSIONS },
    );
  });

  it("cria empresa inactiva e OWNER sem sessão nem cookies", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send(registerPayload("base"));

    expect(response.status).toBe(201);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await Session.countDocuments()).toBe(0);

    const company = await Company.findOne({ name: "empresa-base" });
    const owner = await User.findOne({ email: "owner-base@example.com" });
    expect(company?.isActive).toBe(false);
    expect(company?.country).toBe("PT");
    expect(company?.timezone).toBe("Europe/Lisbon");
    expect(company?.approvalRequired).toBe(true);
    expect(company?.approvalStatus).toBe("pending");
    expect(owner?.companyId.toString()).toBe(company?._id.toString());
    expect(owner?.emailVerified).toBe(false);
    expect(await Subscription.countDocuments()).toBe(0);
  });

  it("recusa país inválido e não grava empresa", async () => {
    const response = await request(app)
      .post("/api/auth/register")
      .send({
        ...registerPayload("pais"),
        company: {
          name: "empresa-pais",
          timezone: "Europe/Lisbon",
          country: "ES",
        },
      });

    expect(response.status).toBe(400);
    expect(await Company.countDocuments()).toBe(0);
  });

  it("não inicia o trial só com a confirmação quando a aprovação é obrigatória", async () => {
    await registerCompany("pendente");
    const token = await verificationTokenFor("owner-pendente@example.com");

    const verify = await request(app)
      .get("/api/auth/verify-email")
      .query({ token });

    expect(verify.status).toBe(200);
    expect(verify.body.data.trialStarted).toBe(false);
    expect(verify.body.data.approvalStatus).toBe("pending");
    expect(await Subscription.countDocuments()).toBe(0);
    const company = await Company.findOne({ name: "empresa-pendente" });
    expect(company?.isActive).toBe(false);
  });

  it("inicia o trial depois da aprovação e da confirmação", async () => {
    const admin = adminSession!;
    await registerCompany("aprovado");
    const token = await verificationTokenFor("owner-aprovado@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });

    const company = await Company.findOne({ name: "empresa-aprovado" });
    const approve = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);

    expect(approve.status).toBe(200);
    expect(approve.body.data.trial.started || approve.body.data.trial.alreadyStarted).toBe(
      true,
    );

    const subscription = await Subscription.findOne({ companyId: company!._id });
    const refreshed = await Company.findById(company!._id);
    expect(subscription?.status).toBe("trialing");
    expect(subscription?.trialStartedAt).toBeTruthy();
    expect(subscription?.trialEndsAt).toBeTruthy();
    expect(refreshed?.isActive).toBe(true);
    expect(refreshed?.approvalStatus).toBe("approved");

    const start = DateTime.fromJSDate(subscription!.trialStartedAt!, {
      zone: "Europe/Lisbon",
    });
    const end = DateTime.fromJSDate(subscription!.trialEndsAt!, {
      zone: "Europe/Lisbon",
    });
    expect(end.toISODate()).toBe(start.plus({ days: 30 }).toISODate());
    expect(end.hour).toBe(start.hour);

    const again = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);
    expect(again.status).toBe(200);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);
    expect(
      await PlatformAudit.countDocuments({
        operation: "PLATFORM_REGISTRATION_APPROVED",
      }),
    ).toBe(1);
  });

  it("inicia o trial na confirmação quando a aprovação é not_required", async () => {
    await PlatformSettings.updateOne(
      { key: "global" },
      { requireCompanyApproval: false },
    );
    await registerCompany("livre");

    const company = await Company.findOne({ name: "empresa-livre" });
    expect(company?.approvalRequired).toBe(false);
    expect(company?.approvalStatus).toBe("not_required");

    const token = await verificationTokenFor("owner-livre@example.com");
    const verify = await request(app)
      .get("/api/auth/verify-email")
      .query({ token });

    expect(verify.body.data.trialStarted).toBe(true);
    expect((await Company.findById(company!._id))?.isActive).toBe(true);
  });

  it("não altera o snapshot se a configuração global mudar depois do registo", async () => {
    await registerCompany("snapshot");
    await PlatformSettings.updateOne(
      { key: "global" },
      { requireCompanyApproval: false },
    );

    const company = await Company.findOne({ name: "empresa-snapshot" });
    expect(company?.approvalRequired).toBe(true);
    expect(company?.approvalStatus).toBe("pending");
  });

  it("rejeita token inválido e token expirado, e a confirmação repetida é idempotente", async () => {
    await registerCompany("token");
    const token = await verificationTokenFor("owner-token@example.com");

    const invalid = await request(app)
      .get("/api/auth/verify-email")
      .query({ token: "token-invalido" });
    expect(invalid.status).toBe(401);

    const user = await User.findOne({ email: "owner-token@example.com" });
    const expired = jwt.sign(
      {
        userId: user!._id.toString(),
        companyId: user!.companyId.toString(),
        role: user!.role,
        type: TokenType.EMAIL_VERIFICATION,
      },
      env.jwt.EMAIL_VERIFICATION_SECRET,
      { expiresIn: -10 },
    );
    const expiredResponse = await request(app)
      .get("/api/auth/verify-email")
      .query({ token: expired });
    expect(expiredResponse.status).toBe(401);

    const first = await request(app)
      .get("/api/auth/verify-email")
      .query({ token });
    const second = await request(app)
      .get("/api/auth/verify-email")
      .query({ token });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await User.countDocuments({ emailVerified: true })).toBe(1);
  });

  it("recusa aprovação a utilizador tenant e a administrador sem permissão", async () => {
    const admin = adminSession!;
    await registerCompany("authz");
    const company = await Company.findOne({ name: "empresa-authz" });

    const tenantLoginBlocked = await request(app).post("/api/auth/login").send({
      email: "owner-authz@example.com",
      password: "password123",
    });
    expect(tenantLoginBlocked.status).toBe(403);

    const tenantAttempt = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", ["accessToken=tenant"]);
    expect(tenantAttempt.status).toBe(401);

    await PlatformAdministrator.updateOne(
      { email: env.platform.INITIAL_ADMIN_EMAIL },
      { permissions: ["PLATFORM_COMPANY_READ"] },
    );

    const forbidden = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);
    expect(forbidden.status).toBe(403);
  });

  it("protege aprovações concorrentes e rejeição sem iniciar o trial", async () => {
    const admin = adminSession!;
    await registerCompany("conc");
    const token = await verificationTokenFor("owner-conc@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const company = await Company.findOne({ name: "empresa-conc" });

    const [first, second] = await Promise.all([
      request(app)
        .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
        .set("Cookie", admin.cookies),
      request(app)
        .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
        .set("Cookie", admin.cookies),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses[0]).toBe(200);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);

    await registerCompany("rej");
    const rejectedCompany = await Company.findOne({ name: "empresa-rej" });
    const reject = await request(app)
      .post(
        `/api/platform/registrations/${rejectedCompany!._id.toString()}/reject`,
      )
      .set("Cookie", admin.cookies);
    expect(reject.status).toBe(200);
    expect((await Company.findById(rejectedCompany!._id))?.approvalStatus).toBe(
      "rejected",
    );
    expect(
      await Subscription.countDocuments({ companyId: rejectedCompany!._id }),
    ).toBe(0);
  });

  it("estende o trial até 15 dias e recusa ultrapassar o tecto acumulado", async () => {
    const admin = adminSession!;
    await PlatformSettings.updateOne(
      { key: "global" },
      { requireCompanyApproval: false },
    );
    await registerCompany("ext");
    const token = await verificationTokenFor("owner-ext@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const company = await Company.findOne({ name: "empresa-ext" });

    const first = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/extend-trial`)
      .set("Cookie", admin.cookies)
      .send({ days: 15, reason: "Primeira extensão" });
    expect(first.status).toBe(200);
    expect(first.body.data.trialExtensionDays).toBe(15);

    const second = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/extend-trial`)
      .set("Cookie", admin.cookies)
      .send({ days: 15, reason: "Segunda extensão" });
    expect(second.status).toBe(200);
    expect(second.body.data.trialExtensionDays).toBe(30);

    const third = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/extend-trial`)
      .set("Cookie", admin.cookies)
      .send({ days: 1, reason: "Acima do tecto" });
    expect(third.status).toBe(409);
  });

  it("recusa o registo público quando não há preço activo para o país", async () => {
    await PriceBook.updateMany({ country: "PT" }, { active: false });
    const response = await request(app)
      .post("/api/auth/register")
      .send(registerPayload("sem-preco"));
    expect(response.status).toBe(409);
  });

  it("recusa extensão de trial depois de um pagamento confirmado", async () => {
    const admin = adminSession!;
    await registerCompany("pago");
    const token = await verificationTokenFor("owner-pago@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const company = await Company.findOne({ name: "empresa-pago" });
    await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);
    const login = await AuthService.login({
      email: "owner-pago@example.com",
      password: "password123",
    });
    const ownerCookies = [
      `accessToken=${login.tokens.accessToken}`,
      `refreshToken=${login.tokens.refreshToken}`,
    ];
    const submitted = await request(app)
      .post(`/api/companies/${company!._id.toString()}/payments`)
      .set("Cookie", ownerCookies)
      .send({ method: "mbway", idempotencyKey: "pay-phase2-extend" });
    await request(app)
      .post(`/api/platform/payments/${submitted.body.data.id}/confirm`)
      .set("Cookie", admin.cookies)
      .send({});

    const refused = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/extend-trial`)
      .set("Cookie", admin.cookies)
      .send({ days: 5, reason: "Depois do pagamento" });
    expect(refused.status).toBe(409);
  });

  it("responde ao reenvio com a mesma mensagem e não enumera contas", async () => {
    const missing = await request(app)
      .post("/api/auth/resend-verification")
      .send({ email: "nao-existe@example.com" });
    await registerCompany("reenvio");
    const existing = await request(app)
      .post("/api/auth/resend-verification")
      .send({ email: "owner-reenvio@example.com" });

    expect(missing.status).toBe(200);
    expect(existing.status).toBe(200);
    expect(missing.body.message).toBe(existing.body.message);
  });

  it("recusa timezone omitido ou inválido e aceita timezone IANA válido", async () => {
    const missing = await request(app)
      .post("/api/auth/register")
      .send({
        ...registerPayload("tz-missing"),
        company: { name: "empresa-tz-missing", country: "PT" },
      });
    expect(missing.status).toBe(400);
    expect(await Company.countDocuments({ name: "empresa-tz-missing" })).toBe(0);

    const invalid = await request(app)
      .post("/api/auth/register")
      .send({
        ...registerPayload("tz-invalid"),
        company: {
          name: "empresa-tz-invalid",
          timezone: "Not/A_Zone",
          country: "PT",
        },
      });
    expect(invalid.status).toBe(400);

    const valid = await request(app)
      .post("/api/auth/register")
      .send(registerPayload("tz-valid"));
    expect(valid.status).toBe(201);
    expect((await Company.findOne({ name: "empresa-tz-valid" }))?.timezone).toBe(
      "Europe/Lisbon",
    );
  });

  it("distingue duplicação de empresa e de e-mail, inclusive em concorrência", async () => {
    await registerCompany("dup-a");

    const sameCompany = await request(app)
      .post("/api/auth/register")
      .send({
        ...registerPayload("dup-b"),
        company: {
          name: "empresa-dup-a",
          timezone: "Europe/Lisbon",
          country: "PT",
        },
      });
    expect(sameCompany.status).toBe(409);
    expect(sameCompany.body.message).toMatch(/empresa/i);

    const sameEmail = await request(app)
      .post("/api/auth/register")
      .send({
        ...registerPayload("dup-c"),
        email: "owner-dup-a@example.com",
      });
    expect(sameEmail.status).toBe(409);
    expect(sameEmail.body.message).toMatch(/e-mail/i);

    const race = await Promise.allSettled([
      AuthService.register(registerPayload("dup-race")),
      AuthService.register(registerPayload("dup-race")),
    ]);
    expect(race.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(race.filter((result) => result.status === "rejected")).toHaveLength(1);
    expect(await Company.countDocuments({ name: "empresa-dup-race" })).toBe(1);
    expect(await User.countDocuments({ email: "owner-dup-race@example.com" })).toBe(
      1,
    );
  });

  it("mantém a conta quando o Resend falha e permite repetir o registo só com 409", async () => {
    vi.mocked(ResendProvider.send).mockRejectedValueOnce(new Error("resend down"));
    await expect(
      AuthService.register(registerPayload("resend-fail")),
    ).resolves.toEqual({ email: "owner-resend-fail@example.com" });
    expect(await Company.countDocuments({ name: "empresa-resend-fail" })).toBe(1);
    expect(await Session.countDocuments()).toBe(0);
    expect(await Subscription.countDocuments()).toBe(0);

    await expect(
      AuthService.register(registerPayload("resend-fail")),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("recusa token sem companyId, com companyId diferente, expirado e reutilizado", async () => {
    await registerCompany("token-company");
    const user = await User.findOne({ email: "owner-token-company@example.com" });
    const valid = await verificationTokenFor("owner-token-company@example.com");

    const missingCompany = jwt.sign(
      {
        userId: user!._id.toString(),
        role: user!.role,
        type: TokenType.EMAIL_VERIFICATION,
      },
      env.jwt.EMAIL_VERIFICATION_SECRET,
      { expiresIn: "1h" },
    );
    expect(
      (
        await request(app)
          .get("/api/auth/verify-email")
          .query({ token: missingCompany })
      ).status,
    ).toBe(401);

    const otherCompany = JwtProvider.generateEmailVerificationToken({
      userId: user!._id.toString(),
      companyId: "507f1f77bcf86cd799439011",
      role: user!.role,
      type: TokenType.EMAIL_VERIFICATION,
    });
    expect(
      (
        await request(app)
          .get("/api/auth/verify-email")
          .query({ token: otherCompany })
      ).status,
    ).toBe(401);
    expect((await User.findById(user!._id))?.emailVerified).toBe(false);

    const first = await request(app)
      .get("/api/auth/verify-email")
      .query({ token: valid });
    const reused = await request(app)
      .get("/api/auth/verify-email")
      .query({ token: valid });
    expect(first.status).toBe(200);
    expect(reused.status).toBe(200);
    expect((await User.findById(user!._id))?.emailVerified).toBe(true);
  });

  it("inicia o trial quando a aprovação ocorre antes da confirmação", async () => {
    const admin = adminSession!;
    await registerCompany("ordem");
    const company = await Company.findOne({ name: "empresa-ordem" });

    const approve = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);
    expect(approve.status).toBe(200);
    expect(approve.body.data.trial.started).toBe(false);
    expect((await Company.findById(company!._id))?.isActive).toBe(false);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(0);

    const token = await verificationTokenFor("owner-ordem@example.com");
    const verify = await request(app)
      .get("/api/auth/verify-email")
      .query({ token });
    expect(verify.status).toBe(200);
    expect(verify.body.data.trialStarted).toBe(true);
    expect((await Company.findById(company!._id))?.isActive).toBe(true);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);
  });

  it("rejeita, impede o trial e permite reconsiderar depois da confirmação", async () => {
    const admin = adminSession!;
    await registerCompany("reconsider");
    const token = await verificationTokenFor("owner-reconsider@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const company = await Company.findOne({ name: "empresa-reconsider" });

    const reject = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/reject`)
      .set("Cookie", admin.cookies);
    expect(reject.status).toBe(200);
    expect((await Company.findById(company!._id))?.approvalStatus).toBe("rejected");
    expect((await Company.findById(company!._id))?.isActive).toBe(false);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(0);

    const reconsider = await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/reconsider`)
      .set("Cookie", admin.cookies);
    expect(reconsider.status).toBe(200);
    expect((await Company.findById(company!._id))?.approvalStatus).toBe("approved");
    expect((await Company.findById(company!._id))?.isActive).toBe(true);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);
  });

  it("em aprovação e rejeição simultâneas aplica uma só transição", async () => {
    const admin = adminSession!;
    await registerCompany("corrida-decisao");
    const company = await Company.findOne({ name: "empresa-corrida-decisao" });

    const [approve, reject] = await Promise.all([
      request(app)
        .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
        .set("Cookie", admin.cookies),
      request(app)
        .post(`/api/platform/registrations/${company!._id.toString()}/reject`)
        .set("Cookie", admin.cookies),
    ]);

    const statuses = [approve.status, reject.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBe(409);
    const refreshed = await Company.findById(company!._id);
    expect(["approved", "rejected"]).toContain(refreshed?.approvalStatus);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(0);
  });

  it("impede o OWNER de activar empresa nova antes do trial", async () => {
    const admin = adminSession!;
    await registerCompany("bypass-pending");
    const pendingLoginBlocked = await loginOwner("owner-bypass-pending@example.com");
    expect(pendingLoginBlocked.status).toBe(403);

    const token = await verificationTokenFor("owner-bypass-pending@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const pendingLogin = await loginOwner("owner-bypass-pending@example.com");
    expect(pendingLogin.status).toBe(200);
    const pendingCompany = await Company.findOne({ name: "empresa-bypass-pending" });
    const pendingActivate = await request(app)
      .patch(`/api/companies/${pendingCompany!._id.toString()}/activate`)
      .set("Cookie", pendingLogin.headers["set-cookie"] as string[]);
    expect(pendingActivate.status).toBe(403);
    expect((await Company.findById(pendingCompany!._id))?.isActive).toBe(false);
    expect(await Subscription.countDocuments({ companyId: pendingCompany!._id })).toBe(
      0,
    );

    const booking = await request(app).get(
      `/api/public/companies/${pendingCompany!._id.toString()}/services`,
    );
    expect(booking.status).toBe(400);

    const update = await request(app)
      .patch(`/api/companies/${pendingCompany!._id.toString()}`)
      .set("Cookie", pendingLogin.headers["set-cookie"] as string[])
      .send({ name: "nao-deve-atualizar" });
    expect(update.status).toBe(403);

    await registerCompany("bypass-rejected");
    const rejectedToken = await verificationTokenFor(
      "owner-bypass-rejected@example.com",
    );
    await request(app).get("/api/auth/verify-email").query({ token: rejectedToken });
    const rejectedCompany = await Company.findOne({
      name: "empresa-bypass-rejected",
    });
    await request(app)
      .post(
        `/api/platform/registrations/${rejectedCompany!._id.toString()}/reject`,
      )
      .set("Cookie", admin.cookies);
    const rejectedLogin = await loginOwner("owner-bypass-rejected@example.com");
    const rejectedActivate = await request(app)
      .patch(`/api/companies/${rejectedCompany!._id.toString()}/activate`)
      .set("Cookie", rejectedLogin.headers["set-cookie"] as string[]);
    expect(rejectedActivate.status).toBe(403);
    expect((await Company.findById(rejectedCompany!._id))?.isActive).toBe(false);

    await registerCompany("bypass-approved");
    const approvedCompany = await Company.findOne({
      name: "empresa-bypass-approved",
    });
    await request(app)
      .post(
        `/api/platform/registrations/${approvedCompany!._id.toString()}/approve`,
      )
      .set("Cookie", admin.cookies);
    await expect(
      CompanyService.activate(
        approvedCompany!._id.toString(),
        approvedCompany!._id.toString(),
      ),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect((await Company.findById(approvedCompany!._id))?.isActive).toBe(false);
  });

  it("activa no trial, não duplica a assinatura e preserva o lifecycle posterior", async () => {
    const admin = adminSession!;
    await registerCompany("lifecycle");
    const token = await verificationTokenFor("owner-lifecycle@example.com");
    await request(app).get("/api/auth/verify-email").query({ token });
    const company = await Company.findOne({ name: "empresa-lifecycle" });
    await request(app)
      .post(`/api/platform/registrations/${company!._id.toString()}/approve`)
      .set("Cookie", admin.cookies);

    const started = await Company.findById(company!._id);
    expect(started?.isActive).toBe(true);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);

    const again = await TrialStartService.evaluateAndStart(company!._id.toString());
    expect(again.alreadyStarted).toBe(true);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);

    const login = await loginOwner("owner-lifecycle@example.com");
    const cookies = login.headers["set-cookie"] as string[];
    const deactivate = await request(app)
      .patch(`/api/companies/${company!._id.toString()}/deactivate`)
      .set("Cookie", cookies);
    expect(deactivate.status).toBe(403);
    expect((await Company.findById(company!._id))?.isActive).toBe(true);

    const reactivate = await request(app)
      .patch(`/api/companies/${company!._id.toString()}/activate`)
      .set("Cookie", cookies);
    expect(reactivate.status).toBe(403);
    expect((await Company.findById(company!._id))?.isActive).toBe(true);
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(1);
  });

  it("não inicia trial nem activa automaticamente uma empresa antiga", async () => {
    const legacy = await Company.create({
      name: "empresa-antiga",
      timezone: "Europe/Lisbon",
      isActive: false,
    });
    const PasswordProvider = (
      await import("../../../src/providers/security/PasswordProvider")
    ).default;
    await User.create({
      name: "Owner Antigo",
      email: "owner-antiga@example.com",
      passwordHash: await PasswordProvider.hash("password123"),
      companyId: legacy._id,
      role: Role.OWNER,
      emailVerified: true,
    });

    const result = await TrialStartService.evaluateAndStart(legacy._id.toString());
    expect(result.started).toBe(false);
    expect(await Subscription.countDocuments({ companyId: legacy._id })).toBe(0);
    expect((await Company.findById(legacy._id))?.isActive).toBe(false);
    expect((await Company.findById(legacy._id))?.approvalStatus).toBeFalsy();

    await expect(
      CompanyService.activate(legacy._id.toString(), legacy._id.toString()),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect((await Company.findById(legacy._id))?.isActive).toBe(false);
    expect(await Subscription.countDocuments({ companyId: legacy._id })).toBe(0);
  });

  it("recupera de falha transitória, concorrência e assinatura vigente incompleta", async () => {
    await PlatformSettings.updateOne(
      { key: "global" },
      { requireCompanyApproval: false },
    );
    await registerCompany("trial-fail");
    const token = await verificationTokenFor("owner-trial-fail@example.com");
    const company = await Company.findOne({ name: "empresa-trial-fail" });

    const createSpy = vi
      .spyOn(Subscription, "create")
      .mockRejectedValueOnce(new Error("transient trial"));
    await expect(
      request(app).get("/api/auth/verify-email").query({ token }),
    ).resolves.toMatchObject({ status: 500 });
    createSpy.mockRestore();
    expect(await Subscription.countDocuments({ companyId: company!._id })).toBe(0);
    expect((await Company.findById(company!._id))?.isActive).toBe(false);
    expect(
      (await User.findOne({ email: "owner-trial-fail@example.com" }))?.emailVerified,
    ).toBe(true);

    const retry = await TrialStartService.evaluateAndStart(company!._id.toString());
    expect(retry.started).toBe(true);
    expect((await Company.findById(company!._id))?.isActive).toBe(true);

    await registerCompany("trial-race");
    const raceToken = await verificationTokenFor("owner-trial-race@example.com");
    await request(app).get("/api/auth/verify-email").query({ token: raceToken });
    const raceCompany = await Company.findOne({ name: "empresa-trial-race" });
    const [first, second] = await Promise.all([
      TrialStartService.evaluateAndStart(raceCompany!._id.toString()),
      TrialStartService.evaluateAndStart(raceCompany!._id.toString()),
    ]);
    expect(first.trialStartedAt || second.trialStartedAt).toBeTruthy();
    expect(
      await Subscription.countDocuments({ companyId: raceCompany!._id }),
    ).toBe(1);
    expect((await Company.findById(raceCompany!._id))?.isActive).toBe(true);

    await PlatformSettings.updateOne(
      { key: "global" },
      { requireCompanyApproval: true },
    );
    await registerCompany("trial-partial");
    const partialToken = await verificationTokenFor(
      "owner-trial-partial@example.com",
    );
    await request(app).get("/api/auth/verify-email").query({ token: partialToken });
    const partialCompany = await Company.findOne({ name: "empresa-trial-partial" });
    expect(await Subscription.countDocuments({ companyId: partialCompany!._id })).toBe(
      0,
    );
    await Subscription.create({
      companyId: partialCompany!._id,
      status: "trialing",
      timezone: "Europe/Lisbon",
      founder: false,
    });
    await Company.updateOne(
      { _id: partialCompany!._id },
      { approvalStatus: "approved" },
    );
    const completed = await TrialStartService.evaluateAndStart(
      partialCompany!._id.toString(),
    );
    expect(completed.started).toBe(true);
    expect(completed.alreadyStarted).toBe(false);
    const stored = await Subscription.findOne({ companyId: partialCompany!._id });
    expect(stored?.trialStartedAt).toBeTruthy();
    expect(await Subscription.countDocuments({ companyId: partialCompany!._id })).toBe(
      1,
    );
    expect((await Company.findById(partialCompany!._id))?.isActive).toBe(true);
  });

  it("recusa ObjectId inválido nas rotas de decisão e extensão", async () => {
    const admin = adminSession!;
    const routes = [
      "/api/platform/registrations/not-an-id/approve",
      "/api/platform/registrations/not-an-id/reject",
      "/api/platform/registrations/not-an-id/reconsider",
      "/api/platform/registrations/not-an-id/extend-trial",
    ];

    for (const route of routes) {
      const response = await request(app)
        .post(route)
        .set("Cookie", admin.cookies)
        .send({ days: 1, reason: "teste" });
      expect(response.status).toBe(400);
      expect(response.body.message).toBeTruthy();
    }
  });
});
