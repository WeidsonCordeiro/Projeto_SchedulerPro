import { describe, expect, it } from "vitest";
import { platformActivationTemplate } from "../../../src/providers/mail/templates/platform-activation.template";

describe("platformActivationTemplate", () => {
  it("inclui o link e o token de activação sem palavra-passe nem segredo TOTP", () => {
    const html = platformActivationTemplate({
      activationUrl: "http://localhost:5173/platform/activate?token=abc",
      activationToken: "abc",
    });

    expect(html).toContain("http://localhost:5173/platform/activate?token=abc");
    expect(html).toContain("abc");
    expect(html).not.toMatch(/palavra-passe temporária/i);
    expect(html).not.toMatch(/segredo TOTP:/i);
  });
});
