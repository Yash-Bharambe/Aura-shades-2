import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  DEFAULT_SETTINGS,
  type AppSettings,
  type AppSettingsPatch,
} from "@/lib/settings/schema";

const SETTINGS_FILE = path.join(process.cwd(), "data", "settings.json");

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSettings(value: unknown): AppSettings {
  const raw = isRecord(value) ? value : {};
  const normalized: AppSettings = { ...DEFAULT_SETTINGS };

  for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof AppSettings>) {
    if (key === "autoApproveRefunds" || key === "autoApproveRefundsAfter24h") {
      continue;
    }

    const stored = raw[key];
    const fallback = DEFAULT_SETTINGS[key];
    if (
      typeof fallback === "string" &&
      typeof stored === "string"
    ) {
      (normalized[key] as string) = stored;
    } else if (
      typeof fallback === "boolean" &&
      typeof stored === "boolean"
    ) {
      (normalized[key] as boolean) = stored;
    } else if (
      typeof fallback === "number" &&
      typeof stored === "number" &&
      Number.isFinite(stored)
    ) {
      (normalized[key] as number) = stored;
    } else if (
      fallback === null &&
      (stored === null ||
        (typeof stored === "number" && Number.isFinite(stored)))
    ) {
      (normalized[key] as number | null) = stored as number | null;
    }
  }

  const autoApprove =
    typeof raw.autoApproveRefundsAfter24h === "boolean"
      ? raw.autoApproveRefundsAfter24h
      : typeof raw.autoApproveRefunds === "boolean"
      ? raw.autoApproveRefunds
      : DEFAULT_SETTINGS.autoApproveRefundsAfter24h;
  normalized.autoApproveRefundsAfter24h = autoApprove;
  normalized.autoApproveRefunds = autoApprove;

  return normalized;
}

export function createSettingsRepo(filePath = SETTINGS_FILE) {
  let writeQueue = Promise.resolve();

  async function get(): Promise<AppSettings> {
    try {
      const contents = await readFile(filePath, "utf8");
      try {
        return normalizeSettings(JSON.parse(contents));
      } catch (error) {
        if (error instanceof SyntaxError) {
          return { ...DEFAULT_SETTINGS };
        }
        throw error;
      }
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return { ...DEFAULT_SETTINGS };
      }
      throw error;
    }
  }

  async function save(settings: AppSettings): Promise<void> {
    const task = writeQueue.then(async () => {
      await mkdir(path.dirname(filePath), { recursive: true });
      const tempPath = `${filePath}.tmp`;
      await writeFile(tempPath, `${JSON.stringify(settings, null, 2)}\n`, "utf8");
      await rename(tempPath, filePath);
    });
    writeQueue = task.catch(() => undefined);
    await task;
  }

  async function update(
    patch: AppSettingsPatch,
    actor: string
  ): Promise<AppSettings> {
    const current = await get();
    const next = normalizeSettings({ ...current, ...patch });
    next.updatedAt = new Date().toISOString();
    next.updatedBy = actor;
    await save(next);
    return next;
  }

  return { get, update };
}

export const settingsRepo = createSettingsRepo();
export type { AppSettings, AppSettingsPatch } from "@/lib/settings/schema";
