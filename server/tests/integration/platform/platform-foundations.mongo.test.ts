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
import PlatformAdministrator from "../../../src/modules/platform/models/PlatformAdministrator.model";
import PlatformActivationToken from "../../../src/modules/platform/models/PlatformActivationToken.model";
import PlatformBootstrap from "../../../src/modules/platform/models/PlatformBootstrap.model";
import PlatformSession from "../../../src/modules/platform/models/PlatformSession.model";
import PlatformSettings from "../../../src/modules/platform/models/PlatformSettings.model";
import PlatformAudit from "../../../src/modules/platform/models/PlatformAudit.model";
import Subscription from "../../../src/modules/platform/models/Subscription.model";
import Company from "../../../src/modules/companies/models/Company.model";
import PlatformBootstrapService from "../../../src/modules/platform/services/PlatformBootstrapService";
import PlatformSettingsService from "../../../src/modules/platform/services/PlatformSettingsService";
import SubscriptionService from "../../../src/modules/platform/services/SubscriptionService";
import TotpProvider from "../../../src/providers/security/TotpProvider";
import JwtProvider from "../../../src/providers/security/JwtProvider";
import ResendProvider from "../../../src/providers/mail/ResendProvider";
import PlatformActivationTokenCrypto from "../../../src/providers/security/PlatformActivationToken";
import { TokenType } from "../../../src/constants/token-type";
import { Role } from "../../../src/constants/roles";
import { SubscriptionStatus } from "../../../src/constants/platform";
import { env } from "../../../src/config/env";

let replSet: MongoMemoryReplSet | undefined;

async function connectTestDatabase(): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    instanceOpts: [{ launchTimeout: 120_000 }],
    replSet: { count: 1, storageEngine: "wiredTiger" },
  });
  await mongoose.connect(replSet.getUri());
  await Promise.all([
    PlatformAdministrator.syncIndexes(),
    PlatformActivationToken.syncIndexes(),
    PlatformBootstrap.syncIndexes(),
    PlatformSession.syncIndexes(),
    PlatformSettings.syncIndexes(),
    PlatformAudit.syncIndexes(),
    Subscription.syncIndexes(),
    Company.syncIndexes(),
  ]);
}

describe("fundações da plataforma", () => {
  beforeAll(async () => {
    await connectTestDatabase();
  }, 180_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet?.stop();
  });

  beforeEach(async () => {
    vi.mocked(ResendProvider.send).mockClear();
    vi.mocked(ResendProvider.send).mockResolvedValue(undefined);
    await Promise.all([
      PlatformAdministrator.deleteMany({}),
      PlatformActivationToken.deleteMany({}),
      PlatformBootstrap.deleteMany({}),
      PlatformSession.deleteMany({}),
      PlatformSettings.deleteMany({}),
      PlatformAudit.deleteMany({}),
      Subscription.deleteMany({}),
      Company.deleteMany({}),
    ]);
  });

  async function bootstrapAdmin() {
    return PlatformBootstrapService.run({
      email: env.platform.BOOTSTRAP_EMAIL,
      secret: env.platform.BOOTSTRAP_SECRET,
      password: env.platform.BOOTSTRAP_PASSWORD,
    });
  }

  async function beginActivation(token: string) {
    return request(app).post("/api/platform/activate").send({ token });
  }

  async function bootstrapAndActivate() {
    const bootstrap = await bootstrapAdmin();

    const setup = await beginActivation(bootstrap.activationToken);

    expect(setup.status).toBe(200);
    const totpCode = TotpProvider.generateCode(setup.body.data.secret);

    const confirm = await request(app)
      .post("/api/platform/activate/confirm")
      .send({ token: bootstrap.activationToken, totpCode });

    expect(confirm.status).toBe(200);
    expect(confirm.headers["set-cookie"]).toBeUndefined();

    return { bootstrap, secret: setup.body.data.secret as string };
  }

  it("cria o administrador sem companyId e recusa o segundo bootstrap", async () => {
    const first = await bootstrapAdmin();

    const admin = await PlatformAdministrator.findById(first.administratorId);
    expect(admin).toBeTruthy();
    expect(admin?.toObject()).not.toHaveProperty("companyId");
    expect(admin?.status).toBe("pending_mfa");

    await expect(bootstrapAdmin()).rejects.toMatchObject({ statusCode: 409 });
  });

  it("falha o bootstrap quando o e-mail de activação não é enviado", async () => {
    vi.mocked(ResendProvider.send).mockRejectedValueOnce(
      new Error("resend unavailable"),
    );

    await expect(bootstrapAdmin()).rejects.toMatchObject({ statusCode: 500 });

    const admin = await PlatformAdministrator.findOne();
    expect(admin?.status).toBe("pending_mfa");
    expect(await PlatformAdministrator.countDocuments()).toBe(1);
    expect(await PlatformBootstrap.countDocuments({ consumedAt: { $ne: null } })).toBe(
      1,
    );
  });

  it("reemite a activação sem criar outro administrador e invalida o token anterior", async () => {
    const first = await bootstrapAdmin();

    const reissued = await PlatformBootstrapService.reissue({
      secret: env.platform.BOOTSTRAP_SECRET,
    });

    expect(reissued.administratorId).toBe(first.administratorId);
    expect(await PlatformAdministrator.countDocuments()).toBe(1);

    const oldToken = await beginActivation(first.activationToken);
    expect(oldToken.status).toBe(400);

    const newToken = await beginActivation(reissued.activationToken);
    expect(newToken.status).toBe(200);

    const previous = await PlatformActivationToken.findOne({
      tokenHash: PlatformActivationTokenCrypto.hash(first.activationToken),
    });
    expect(previous?.usedAt).toBeTruthy();
  });

  it("falha a reemissão quando o e-mail de activação não é enviado", async () => {
    await bootstrapAdmin();
    vi.mocked(ResendProvider.send).mockRejectedValueOnce(
      new Error("resend unavailable"),
    );

    await expect(
      PlatformBootstrapService.reissue({
        secret: env.platform.BOOTSTRAP_SECRET,
      }),
    ).rejects.toMatchObject({ statusCode: 500 });

    expect(await PlatformAdministrator.countDocuments()).toBe(1);
    const admin = await PlatformAdministrator.findOne();
    expect(admin?.status).toBe("pending_mfa");
  });

  it("recusa reemitir a activação depois da conta estar activa", async () => {
    await bootstrapAndActivate();

    await expect(
      PlatformBootstrapService.reissue({
        secret: env.platform.BOOTSTRAP_SECRET,
      }),
    ).rejects.toMatchObject({ statusCode: 409 });

    expect(await PlatformAdministrator.countDocuments()).toBe(1);
  });

  it("permite reemitir a activação depois de o token expirar", async () => {
    const first = await bootstrapAdmin();
    await PlatformActivationToken.updateMany(
      {},
      { expiresAt: new Date(Date.now() - 1000) },
    );

    const expired = await beginActivation(first.activationToken);
    expect(expired.status).toBe(400);

    const reissued = await PlatformBootstrapService.reissue({
      secret: env.platform.BOOTSTRAP_SECRET,
    });
    const setup = await beginActivation(reissued.activationToken);
    expect(setup.status).toBe(200);
  });

  it("recusa token de activação reutilizado e pedido GET com token na query", async () => {
    const { bootstrap } = await bootstrapAndActivate();

    const reused = await beginActivation(bootstrap.activationToken);
    expect(reused.status).toBe(400);

    const queryRequest = await request(app)
      .get("/api/platform/activate")
      .query({ token: bootstrap.activationToken });
    expect(queryRequest.status).not.toBe(200);
  });

  it("recusa login completo antes do MFA e o token de activação nas APIs administrativas", async () => {
    const bootstrap = await bootstrapAdmin();

    const login = await request(app).post("/api/platform/auth/login").send({
      email: env.platform.BOOTSTRAP_EMAIL,
      password: env.platform.BOOTSTRAP_PASSWORD,
      totpCode: "123456",
    });
    expect(login.status).toBe(403);

    const me = await request(app)
      .get("/api/platform/auth/me")
      .set("Cookie", [`platformAccessToken=${bootstrap.activationToken}`]);
    expect(me.status).toBe(401);
  });

  it("conclui só uma confirmação MFA concorrente e activa a conta", async () => {
    const bootstrap = await bootstrapAdmin();
    const setup = await beginActivation(bootstrap.activationToken);
    const totpCode = TotpProvider.generateCode(setup.body.data.secret);

    const [first, second] = await Promise.all([
      request(app)
        .post("/api/platform/activate/confirm")
        .send({ token: bootstrap.activationToken, totpCode }),
      request(app)
        .post("/api/platform/activate/confirm")
        .send({ token: bootstrap.activationToken, totpCode }),
    ]);

    const statuses = [first.status, second.status].sort();
    expect(statuses[0]).toBe(200);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);

    const admin = await PlatformAdministrator.findById(bootstrap.administratorId);
    expect(admin?.status).toBe("active");

    const token = await PlatformActivationToken.findOne({
      tokenHash: PlatformActivationTokenCrypto.hash(bootstrap.activationToken),
    });
    expect(token?.usedAt).toBeTruthy();
  });

  it("isola tokens de tenant e de plataforma e revoga a sessão", async () => {
    const { secret } = await bootstrapAndActivate();
    const totpCode = TotpProvider.generateCode(secret);

    const login = await request(app).post("/api/platform/auth/login").send({
      email: env.platform.BOOTSTRAP_EMAIL,
      password: env.platform.BOOTSTRAP_PASSWORD,
      totpCode,
    });
    expect(login.status).toBe(200);
    const cookies = login.headers["set-cookie"] as string[];
    expect(cookies.join(";")).toContain("platformAccessToken=");
    expect(cookies.join(";")).not.toContain("accessToken=");

    const tenantToken = JwtProvider.generateAccessToken({
      userId: "507f1f77bcf86cd799439011",
      companyId: "507f1f77bcf86cd799439012",
      role: Role.OWNER,
      type: TokenType.ACCESS,
      sessionId: "507f1f77bcf86cd799439013",
    });

    const tenantOnPlatform = await request(app)
      .get("/api/platform/auth/me")
      .set("Cookie", [`platformAccessToken=${tenantToken}`]);
    expect(tenantOnPlatform.status).toBe(401);

    const platformCookie = cookies
      .find((cookie) => cookie.startsWith("platformAccessToken="))
      ?.split(";")[0]
      ?.split("=")[1];

    const platformOnTenant = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`accessToken=${platformCookie}`]);
    expect(platformOnTenant.status).toBe(401);

    const logout = await request(app)
      .post("/api/platform/auth/logout")
      .set("Cookie", cookies);
    expect(logout.status).toBe(200);

    const reused = await request(app)
      .get("/api/platform/auth/me")
      .set("Cookie", cookies);
    expect(reused.status).toBe(401);
  });

  it("inicializa requireCompanyApproval a true e impede duas assinaturas vigentes", async () => {
    const settings = await PlatformSettingsService.getOrCreate();
    expect(settings.requireCompanyApproval).toBe(true);

    const company = await Company.create({
      name: "empresa-teste",
      timezone: "Europe/Lisbon",
    });

    await SubscriptionService.createCurrent({
      companyId: company._id.toString(),
      status: SubscriptionStatus.TRIALING,
      timezone: "Europe/Lisbon",
    });

    await expect(
      SubscriptionService.createCurrent({
        companyId: company._id.toString(),
        status: SubscriptionStatus.ACTIVE,
        timezone: "Europe/Lisbon",
      }),
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
