import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings/schema";
import { createSettingsRepo } from "./settings";

describe("settings repository", () => {
  let directory = "";
  let filePath = "";

  beforeEach(async () => {
    directory = await mkdtemp(path.join(os.tmpdir(), "aura-settings-"));
    filePath = path.join(directory, "settings.json");
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("returns defaults when no file exists and fills partial legacy settings", async () => {
    const repo = createSettingsRepo(filePath);
    expect(await repo.get()).toEqual(DEFAULT_SETTINGS);

    await writeFile(
      filePath,
      JSON.stringify({
        codMaxOrderValue: 7200,
        returnWindowDays: 0,
        autoApproveRefunds: true,
        updatedAt: "2025-01-02T03:04:05.000Z",
        legacyUnknownField: "ignored",
      }),
      "utf8"
    );

    expect(await repo.get()).toMatchObject({
      ...DEFAULT_SETTINGS,
      codMaxOrderValue: 7200,
      returnWindowDays: 0,
      autoApproveRefunds: true,
      autoApproveRefundsAfter24h: true,
      updatedAt: "2025-01-02T03:04:05.000Z",
    });
    expect(await readFile(filePath, "utf8")).toContain("codMaxOrderValue");
  });

  it("records the actor and ISO audit timestamp while preserving defaults", async () => {
    const repo = createSettingsRepo(filePath);
    const saved = await repo.update({ maintenanceMode: true }, "admin@example.com");

    expect(saved).toMatchObject({
      ...DEFAULT_SETTINGS,
      maintenanceMode: true,
      updatedBy: "admin@example.com",
      updatedAt: saved.updatedAt,
    });
    expect(Number.isNaN(Date.parse(saved.updatedAt))).toBe(false);
    expect(await repo.get()).toEqual(saved);
  });
});
