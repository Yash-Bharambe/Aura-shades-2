import { describe, expect, it } from "vitest";
import { splitTranslationText } from "./translation";

describe("admin Hindi translation helper", () => {
  it("splits text without exceeding the UTF-8 byte limit or dropping whitespace", () => {
    const text = `${"sunglasses ".repeat(80)}${"धूप ".repeat(100)}`;
    const chunks = splitTranslationText(text);

    expect(chunks.join("")).toBe(text);
    expect(chunks.every((chunk) => new TextEncoder().encode(chunk).length <= 450)).toBe(
      true
    );
  });

});
