import { describe, it, expect } from "vitest";
import { TABLES, DEFAULT_PAGE_SIZE } from "@/lib/constants";

describe("TABLES", () => {
  it("contains no duplicate values", () => {
    const values = Object.values(TABLES);
    const unique = new Set(values);
    expect(unique.size).toBe(values.length);
  });

  it("exports the core entity tables", () => {
    expect(TABLES.CONTACTS).toBe("contacts");
    expect(TABLES.DEALS).toBe("deals");
    expect(TABLES.COMPANIES).toBe("companies");
    expect(TABLES.ACTIVITIES).toBe("activities");
    expect(TABLES.PROFILES).toBe("profiles");
  });

  it("exports pipeline tables", () => {
    expect(TABLES.PIPELINES).toBe("pipelines");
    expect(TABLES.PIPELINE_STAGES).toBe("pipeline_stages");
  });
});

describe("DEFAULT_PAGE_SIZE", () => {
  it("is a positive integer", () => {
    expect(Number.isInteger(DEFAULT_PAGE_SIZE)).toBe(true);
    expect(DEFAULT_PAGE_SIZE).toBeGreaterThan(0);
  });
});
