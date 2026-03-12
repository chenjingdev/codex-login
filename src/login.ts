import { createCliPrompter } from "./cli-prompter.js";
import { AUTH_FILE, loadAuthStore, saveAuthStore } from "./auth-store.js";
import { loginOpenAICodexOAuth } from "./login-system/openai-codex-oauth.js";
import { openUrl } from "./open-url.js";

export async function runLogin(): Promise<Awaited<ReturnType<typeof loadAuthStore>>> {
  const prompter = createCliPrompter();

  const creds = await loginOpenAICodexOAuth({
    prompter,
    openUrl,
    localBrowserMessage: "Complete sign-in in browser...",
  });

  if (!creds) {
    throw new Error("No credentials returned from OAuth flow.");
  }

  const store = await loadAuthStore();
  store["openai-codex"] = {
    type: "oauth",
    ...creds,
  };
  await saveAuthStore(store);

  console.log(`Saved OAuth credentials to ${AUTH_FILE}`);
  return store;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runLogin().catch((err) => {
    console.error(`Login failed: ${String(err)}`);
    process.exit(1);
  });
}
