import { describe, it, expect } from "vitest";
import languageData from "../src/data/languageData.json";

describe("languageData", () => {
  it("contains exactly 118 entries", () => {
    expect(languageData).toHaveLength(118);
  });

  it("gives every entry a non-empty language name and phrase", () => {
    expect(Array.isArray(languageData)).toBe(true);

    languageData.forEach((entry, index) => {
      expect(entry, `entry ${index + 1} must be an object`).toEqual(
        expect.objectContaining({
          lang: expect.any(String),
          text: expect.any(String),
        }),
      );

      expect(entry.lang.trim()).not.toBe("");
      expect(entry.text.trim()).not.toBe("");

      if ("check" in entry) {
        expect(typeof entry.check).toBe("boolean");
      }
    });
  });

  it("contains no repeated language names", () => {
    const languages = languageData.map((entry) =>
      entry.lang.trim().toLocaleLowerCase()
    );

    expect(new Set(languages).size).toBe(languageData.length);
  });
});