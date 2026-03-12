import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { OAuthCredentials } from "@mariozechner/pi-ai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, "..");

export const AUTH_FILE = path.resolve(PROJECT_ROOT, "auth.json");

export type AuthStoreEntry = OAuthCredentials & {
  type: "oauth";
};

export type AuthStore = Record<string, AuthStoreEntry>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export async function loadAuthStore(): Promise<AuthStore> {
  try {
    const raw = await fs.readFile(AUTH_FILE, "utf-8");
    const parsed: unknown = JSON.parse(raw);
    if (isRecord(parsed)) {
      return parsed as AuthStore;
    }
    return {};
  } catch {
    return {};
  }
}

export async function saveAuthStore(store: AuthStore): Promise<void> {
  const payload = JSON.stringify(store, null, 2);
  await fs.writeFile(AUTH_FILE, `${payload}\n`, "utf-8");
}
