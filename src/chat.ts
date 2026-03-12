import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import {
  getModel,
  getModels,
  getOAuthApiKey,
  stream,
  type AssistantMessage,
  type Message,
  type Transport,
} from "@mariozechner/pi-ai";
import { AUTH_FILE, loadAuthStore, saveAuthStore } from "./auth-store.js";
import { runLogin } from "./login.js";

const FALLBACK_MODEL_ID = "gpt-5.3-codex";
const DEFAULT_MODEL_ID = process.env.CODEX_MODEL || FALLBACK_MODEL_ID;

const resolveTransport = (value: string | undefined): Transport => {
  if (value === "websocket" || value === "auto") {
    return value;
  }
  return "sse";
};

const DEFAULT_TRANSPORT = resolveTransport(process.env.CODEX_TRANSPORT);
const DEFAULT_SYSTEM_PROMPT =
  process.env.CODEX_SYSTEM_PROMPT ||
  "You are a helpful assistant. Reply in concise plain text.";

function resolveModel() {
  return (
    getModels("openai-codex").find((candidate) => candidate.id === DEFAULT_MODEL_ID) ??
    getModel("openai-codex", FALLBACK_MODEL_ID)
  );
}

function extractText(message: AssistantMessage): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("\n")
    .trim();
}

function formatNonTextResponse(message: AssistantMessage): string {
  const suffix = [
    message.stopReason ? `stopReason=${message.stopReason}` : "",
    message.errorMessage ? `error=${message.errorMessage}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  const toolCalls = message.content.filter((block) => block.type === "toolCall");
  if (toolCalls.length > 0) {
    const names = toolCalls.map((call) => call.name).join(", ");
    return `(non-text response: tool call requested -> ${names}${suffix ? `, ${suffix}` : ""})`;
  }

  const thinking = message.content
    .filter((block) => block.type === "thinking")
    .map((block) => block.thinking)
    .join("\n")
    .trim();
  if (thinking) {
    return `(non-text response: thinking only${suffix ? `, ${suffix}` : ""})\n${thinking}`;
  }

  const types = message.content.map((block) => block.type).join(", ") || "none";
  return `(non-text response: block types = ${types}${suffix ? `, ${suffix}` : ""})`;
}

function formatUsage(message: AssistantMessage): string {
  const { input, output, totalTokens, cost } = message.usage;
  return `[usage] in=${input} out=${output} total=${totalTokens} cost=$${cost.total.toFixed(6)}`;
}

function countMessageTextChars(messages: Message[]): number {
  return messages.reduce((total, message) => {
    if (message.role === "user") {
      if (typeof message.content === "string") {
        return total + message.content.length;
      }
      return (
        total +
        message.content.reduce((sum, block) => sum + (block.type === "text" ? block.text.length : 0), 0)
      );
    }

    if (message.role === "assistant") {
      return (
        total +
        message.content.reduce((sum, block) => {
          if (block.type === "text") {
            return sum + block.text.length;
          }
          if (block.type === "thinking") {
            return sum + block.thinking.length;
          }
          return sum;
        }, 0)
      );
    }

    return (
      total + message.content.reduce((sum, block) => sum + (block.type === "text" ? block.text.length : 0), 0)
    );
  }, 0);
}

function formatUsageDebug(params: {
  userInput: string;
  systemPrompt: string;
  requestMessages: Message[];
}): string {
  const { userInput, systemPrompt, requestMessages } = params;
  return [
    "[usage-debug]",
    `userChars=${userInput.length}`,
    `systemChars=${systemPrompt.length}`,
    `requestMessages=${requestMessages.length}`,
    `requestTextChars=${countMessageTextChars(requestMessages)}`,
  ].join(" ");
}

function formatUsageRaw(message: AssistantMessage): string {
  return `[usage-raw] ${JSON.stringify(message.usage)}`;
}

function isReadlineClosedError(err: unknown): err is Error & { code?: string } {
  if (!err || typeof err !== "object") {
    return false;
  }
  const maybeError = err as Error & { code?: string };
  const message = String(maybeError.message ?? "");
  return maybeError.code === "ERR_USE_AFTER_CLOSE" || message.includes("readline was closed");
}

async function ensureAuth(autoLogin: boolean) {
  let store = await loadAuthStore();

  if (!store["openai-codex"]) {
    if (!autoLogin) {
      throw new Error(
        `No openai-codex credentials in ${AUTH_FILE}. Run \`npm run login\` first, or use \`npm run bot\`.`,
      );
    }
    store = await runLogin();
  }

  return store;
}

export async function runChatbot({ autoLogin = false }: { autoLogin?: boolean } = {}): Promise<void> {
  let authStore = await ensureAuth(autoLogin);
  const model = resolveModel();
  const messages: Message[] = [];

  console.log(`Model: openai-codex/${model.id}`);
  console.log(`Transport: ${DEFAULT_TRANSPORT}`);
  console.log("Type /exit to quit, /clear to reset conversation.");

  const rl = readline.createInterface({ input, output });

  try {
    while (true) {
      let userInputRaw = "";
      try {
        userInputRaw = await rl.question("you> ");
      } catch (err) {
        if (isReadlineClosedError(err)) {
          break;
        }
        throw err;
      }
      const userInput = userInputRaw.trim();

      if (!userInput) {
        continue;
      }
      if (userInput === "/exit" || userInput === "/quit") {
        break;
      }
      if (userInput === "/clear") {
        messages.length = 0;
        console.log("Conversation cleared.");
        continue;
      }

      messages.push({
        role: "user",
        content: userInput,
        timestamp: Date.now(),
      });
      const requestMessages = [...messages];

      const keyResult = await getOAuthApiKey("openai-codex", authStore);
      if (!keyResult) {
        throw new Error("No OAuth token available. Run login again.");
      }

      authStore["openai-codex"] = {
        type: "oauth",
        ...keyResult.newCredentials,
      };
      await saveAuthStore(authStore);

      const assistantStream = stream(
        model,
        { systemPrompt: DEFAULT_SYSTEM_PROMPT, messages },
        {
          apiKey: keyResult.apiKey,
          transport: DEFAULT_TRANSPORT,
          sessionId: "stable-conversation-id", // Reuse the same value across turns to enable Codex prompt caching.
        },
      );

      let streamedText = false;
      for await (const event of assistantStream) {
        if (event.type === "text_start" && !streamedText) {
          process.stdout.write("bot> ");
        } else if (event.type === "text_delta") {
          streamedText = true;
          process.stdout.write(event.delta);
        }
      }

      const assistant = await assistantStream.result();

      messages.push(assistant);

      if (streamedText) {
        process.stdout.write("\n");
      } else {
        const text = extractText(assistant);
        console.log(`bot> ${text || formatNonTextResponse(assistant)}`);
      }
      console.log(formatUsage(assistant));
      console.log(
        formatUsageDebug({
          userInput,
          systemPrompt: DEFAULT_SYSTEM_PROMPT,
          requestMessages,
        }),
      );
      console.log(formatUsageRaw(assistant));
    }
  } finally {
    rl.close();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const autoLogin = process.argv.includes("--auto-login");
  runChatbot({ autoLogin }).catch((err) => {
    console.error(`Chatbot failed: ${String(err)}`);
    process.exit(1);
  });
}
