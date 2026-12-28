import { describe, expect, it } from "vitest";
import { parseExperience, experienceLabel } from "./experience";

describe("parseExperience", () => {
  it("reads ranges", () => {
    expect(parseExperience("Experience: 0-2 years")).toEqual({ min: 0, max: 2 });
    expect(parseExperience("1 to 3 yrs of experience")).toEqual({ min: 1, max: 3 });
    expect(parseExperience("Exp 2 – 5 Years")).toEqual({ min: 2, max: 5 });
  });
  it("reads open-ended", () => {
    expect(parseExperience("3+ years in Java")).toEqual({ min: 3, max: null });
    expect(parseExperience("Minimum 2 years experience")).toEqual({ min: 2, max: null });
  });
  it("reads single values", () => {
    expect(parseExperience("2 years of experience in React")).toEqual({ min: 2, max: 2 });
  });
  it("freshers and batches", () => {
    expect(parseExperience("Freshers can apply")).toEqual({ min: 0, max: 0 });
    expect(parseExperience("Software Engineer", ["2026"])).toEqual({ min: 0, max: 0 });
    expect(parseExperience("SDE", ["Experienced"])).toEqual({ min: 1, max: null });
    expect(parseExperience("Data Analyst")).toBeNull();
  });
  it("ignores salary and batch numbers", () => {
    expect(parseExperience("CTC 6-8 LPA, 2025 batch")).toBeNull();
  });
  it("labels", () => {
    expect(experienceLabel(0, 0)).toBe("Fresher");
    expect(experienceLabel(0, 2)).toBe("0–2 yrs");
    expect(experienceLabel(3, null)).toBe("3+ yrs");
  });
});
