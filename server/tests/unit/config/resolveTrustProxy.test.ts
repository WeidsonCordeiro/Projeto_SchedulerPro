import { describe, expect, it } from "vitest";

import { resolveTrustProxy } from "../../../src/config/resolveTrustProxy";

describe("resolveTrustProxy", () => {
  it.each([
    [undefined, false],
    ["", false],
    ["false", false],
    ["0", false],
    ["true", true],
    ["1", 1],
    ["2", 2],
    ["loopback", "loopback"],
  ] as const)("%s → %s", (raw, expected) => {
    expect(resolveTrustProxy(raw)).toBe(expected);
  });

  it("rejeita valores não suportados", () => {
    expect(resolveTrustProxy("maybe")).toBe(false);
  });
});