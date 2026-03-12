import type { OAuthCredentials } from "@mariozechner/pi-ai";
import { loginOpenAICodex } from "@mariozechner/pi-ai";
import type { OAuthPrompt } from "@mariozechner/pi-ai";
import type { LoginPrompter } from "./types.js";

const NODE_RUNTIME_INIT_ERROR = "OpenAI Codex OAuth is only available in Node.js environments";
const validateRequiredInput = (value: string) => (value.trim().length > 0 ? undefined : "Required");

async function loginWithNodeRuntimeRetry(options: Parameters<typeof loginOpenAICodex>[0]) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      return await loginOpenAICodex(options);
    } catch (err) {
      if (!String(err).includes(NODE_RUNTIME_INIT_ERROR) || attempt === 4) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }

  throw new Error(NODE_RUNTIME_INIT_ERROR);
}

export async function loginOpenAICodexOAuth(params: {
  prompter: LoginPrompter;
  openUrl: (url: string) => Promise<void>;
  localBrowserMessage?: string;
}): Promise<OAuthCredentials | null> {
  const { prompter, openUrl, localBrowserMessage } = params;

  await prompter.note(
    [
      "Browser will open for OpenAI authentication.",
      "If the callback does not auto-complete, paste the redirect URL.",
      "OpenAI OAuth uses localhost:1455 for the callback.",
    ].join("\n"),
    "OpenAI Codex OAuth",
  );

  const spin = prompter.progress("Starting OAuth flow...");
  try {
    const creds = await loginWithNodeRuntimeRetry({
      onAuth: async ({ url }) => {
        spin.update(localBrowserMessage ?? "Complete sign-in in browser...");
        await openUrl(url);
        console.log(`Open: ${url}`);
      },
      onPrompt: async (prompt: OAuthPrompt) =>
        prompter.text({
          message: prompt.message,
          placeholder: prompt.placeholder,
          validate: validateRequiredInput,
        }),
      onProgress: (message) => spin.update(message),
    });
    spin.stop("OpenAI OAuth complete");
    return creds ?? null;
  } catch (err) {
    spin.stop("OpenAI OAuth failed");
    console.error(String(err));
    await prompter.note("Trouble with OAuth? See https://docs.openclaw.ai/start/faq", "OAuth help");
    throw err;
  }
}
