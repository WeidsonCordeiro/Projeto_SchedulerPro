import { describe, expect, it } from "vitest";
import PriceBookService from "../../../src/modules/platform/services/PriceBookService";
import { HttpMessages } from "../../../src/constants/http-messages";

describe("PriceBookService", () => {
  it("recusa país, motivo ou montante inválidos antes de persistir", async () => {
    await expect(
      PriceBookService.updateActivePrice({
        country: "ES",
        founderAmount: 49.99,
        standardAmount: 79.99,
        administratorId: "507f1f77bcf86cd799439011",
        reason: "teste",
      }),
    ).rejects.toMatchObject({
      message: HttpMessages.PRICE_BOOK_INVALID,
      statusCode: 400,
    });

    await expect(
      PriceBookService.updateActivePrice({
        country: "PT",
        founderAmount: 49.999,
        standardAmount: 79.99,
        administratorId: "507f1f77bcf86cd799439011",
        reason: "teste",
      }),
    ).rejects.toMatchObject({
      message: HttpMessages.PRICE_BOOK_INVALID,
      statusCode: 400,
    });

    await expect(
      PriceBookService.updateActivePrice({
        country: "PT",
        founderAmount: 49.99,
        standardAmount: 79.99,
        administratorId: "507f1f77bcf86cd799439011",
        reason: "   ",
      }),
    ).rejects.toMatchObject({
      message: HttpMessages.PRICE_BOOK_INVALID,
      statusCode: 400,
    });
  });
});
