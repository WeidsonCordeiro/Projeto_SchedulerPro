import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../../../src/app";
import Company from "../../../src/modules/companies/models/Company.model";
import User from "../../../src/modules/users/models/User.model";
import Session from "../../../src/modules/auth/models/Session.model";
import PasswordProvider from "../../../src/providers/security/PasswordProvider";
import { Role } from "../../../src/constants/roles";

let replSet: MongoMemoryReplSet | undefined;

describe("sessão tenant", () => {
  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({
      instanceOpts: [{ launchTimeout: 120_000 }],
      replSet: { count: 1, storageEngine: "wiredTiger" },
    });
    await mongoose.connect(replSet.getUri());
  }, 180_000);

  afterAll(async () => {
    await mongoose.disconnect();
    await replSet?.stop();
  });

  it("mantém login, refresh e logout da empresa", async () => {
    const company = await Company.create({
      name: "empresa-tenant",
      timezone: "Europe/Lisbon",
    });
    await User.create({
      name: "Owner",
      email: "owner-tenant@example.com",
      passwordHash: await PasswordProvider.hash("TenantPass123"),
      companyId: company._id,
      role: Role.OWNER,
      emailVerified: true,
    });

    const login = await request(app).post("/api/auth/login").send({
      email: "owner-tenant@example.com",
      password: "TenantPass123",
    });
    expect(login.status).toBe(200);
    const cookies = login.headers["set-cookie"] as string[];
    expect(cookies.join(";")).toContain("accessToken=");
    expect(cookies.join(";")).toContain("refreshToken=");

    const refresh = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", cookies);
    expect(refresh.status).toBe(200);

    const logout = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", cookies);
    expect(logout.status).toBe(200);

    const me = await request(app).get("/api/auth/me").set("Cookie", cookies);
    expect(me.status).toBe(401);

    expect(await Session.countDocuments({ revokedAt: { $ne: null } })).toBeGreaterThan(
      0,
    );
  });
});
