import { describe, expect, it } from "vitest";
import { welcomeTemplate } from "../../../src/providers/mail/templates/welcome.template";

describe("welcomeTemplate", () => {
  it("não inclui palavra-passe em claro", () => {
    const html = welcomeTemplate({
      name: "Ana",
      companyName: "Studio",
      loginUrl: "http://localhost/login",
      verificationUrl: "http://localhost/verify-email?token=abc",
      setPasswordUrl: "http://localhost/reset-password?token=xyz",
    });

    expect(html).not.toMatch(/palavra-passe temporária/i);
    expect(html).not.toContain("password123");
    expect(html).toContain("Definir palavra-passe");
    expect(html).toContain("http://localhost/reset-password?token=xyz");
  });
});
